"""Connection to Zigbee2MQTT over Home Assistant's MQTT integration."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
import json
import logging
from typing import Any
import uuid

from homeassistant.components import mqtt
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr, entity_registry as er

_LOGGER = logging.getLogger(__name__)

Listener = Callable[[str, dict[str, Any]], None]

EVENT_CHANGED = "changed"
EVENT_PAIRING = "pairing"
EVENT_ACTION = "action"


class BridgeError(HomeAssistantError):
    """Zigbee2MQTT refused or did not answer a request."""


def _flatten_exposes(exposes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Return all exposes including nested features."""
    out: list[dict[str, Any]] = []
    for expose in exposes or []:
        out.append(expose)
        out.extend(_flatten_exposes(expose.get("features") or []))
    return out


def describe_exposes(device: dict[str, Any]) -> dict[str, Any]:
    """Work out what a Zigbee2MQTT device can do from its exposes."""
    definition = device.get("definition") or {}
    exposes = definition.get("exposes") or []
    flat = _flatten_exposes(exposes)
    actions: list[str] = []
    for expose in flat:
        if expose.get("name") == "action" and expose.get("values"):
            actions = [str(value) for value in expose["values"]]
            break
    return {
        "has_light": any(expose.get("type") == "light" for expose in exposes),
        "has_occupancy": any(
            expose.get("name") in ("occupancy", "presence") for expose in flat
        ),
        "actions": actions,
    }


class Z2MBridge:
    """Keeps track of Zigbee2MQTT and talks to its bridge API."""

    def __init__(self, hass: HomeAssistant, base_topic: str) -> None:
        self.hass = hass
        self.base_topic = base_topic.strip("/")
        self.online = False
        self.info: dict[str, Any] = {}
        self.devices: dict[str, dict[str, Any]] = {}
        self._unsubs: list[Callable[[], None]] = []
        self._action_unsubs: dict[str, Callable[[], None]] = {}
        self._action_lock = asyncio.Lock()
        self._pending: dict[str, asyncio.Future[dict[str, Any]]] = {}
        self._listeners: list[Listener] = []
        self._stopped = False

    # ------------------------------------------------------------------ setup

    async def async_start(self) -> None:
        """Subscribe to the bridge topics."""
        base = f"{self.base_topic}/bridge"
        for topic, handler in (
            (f"{base}/state", self._on_state),
            (f"{base}/info", self._on_info),
            (f"{base}/devices", self._on_devices),
            (f"{base}/event", self._on_event),
            (f"{base}/response/#", self._on_response),
        ):
            self._unsubs.append(await mqtt.async_subscribe(self.hass, topic, handler))

    async def async_stop(self) -> None:
        """Drop all subscriptions."""
        self._stopped = True
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        async with self._action_lock:
            for unsub in self._action_unsubs.values():
                unsub()
            self._action_unsubs.clear()
        for future in self._pending.values():
            if not future.done():
                future.cancel()
        self._pending.clear()

    @callback
    def async_listen(self, listener: Listener) -> Callable[[], None]:
        """Listen for bridge events. Returns a function to stop listening."""
        self._listeners.append(listener)

        @callback
        def _remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return _remove

    @callback
    def _notify(self, kind: str, data: dict[str, Any] | None = None) -> None:
        for listener in list(self._listeners):
            try:
                listener(kind, data or {})
            except Exception:
                _LOGGER.exception("Lumo listener failed")

    # --------------------------------------------------------------- handlers

    @staticmethod
    def _json(msg: mqtt.ReceiveMessage) -> Any:
        try:
            return json.loads(msg.payload)
        except (ValueError, TypeError):
            return None

    @callback
    def _on_state(self, msg: mqtt.ReceiveMessage) -> None:
        data = self._json(msg)
        state = data.get("state") if isinstance(data, dict) else msg.payload
        online = state == "online"
        if online != self.online:
            self.online = online
            self._notify(EVENT_CHANGED)

    @callback
    def _on_info(self, msg: mqtt.ReceiveMessage) -> None:
        data = self._json(msg)
        if isinstance(data, dict):
            self.info = data
            self._notify(EVENT_CHANGED)

    @callback
    def _on_devices(self, msg: mqtt.ReceiveMessage) -> None:
        data = self._json(msg)
        if not isinstance(data, list):
            return
        self.devices = {
            device["ieee_address"]: device
            for device in data
            if isinstance(device, dict)
            and device.get("ieee_address")
            and device.get("type") != "Coordinator"
        }
        self.hass.async_create_task(self._async_sync_action_subscriptions())
        self._notify(EVENT_CHANGED)

    @callback
    def _on_event(self, msg: mqtt.ReceiveMessage) -> None:
        data = self._json(msg)
        if not isinstance(data, dict):
            return
        event_type = data.get("type")
        payload = data.get("data") or {}
        if event_type not in (
            "device_joined",
            "device_interview",
            "device_announce",
            "device_leave",
        ):
            return
        definition = payload.get("definition") or {}
        self._notify(
            EVENT_PAIRING,
            {
                "event": event_type,
                "ieee": payload.get("ieee_address"),
                "name": payload.get("friendly_name"),
                "status": payload.get("status"),
                "supported": payload.get("supported"),
                "model": definition.get("model"),
                "vendor": definition.get("vendor"),
                "description": definition.get("description"),
            },
        )

    @callback
    def _on_response(self, msg: mqtt.ReceiveMessage) -> None:
        data = self._json(msg)
        if not isinstance(data, dict):
            return
        future = self._pending.pop(str(data.get("transaction")), None)
        if future and not future.done():
            future.set_result(data)

    # ---------------------------------------------------------------- actions

    async def _async_sync_action_subscriptions(self) -> None:
        """Listen to every device that reports button presses."""
        async with self._action_lock:
            if self._stopped:
                return
            wanted: dict[str, str] = {}
            for ieee, device in self.devices.items():
                if describe_exposes(device)["actions"] and device.get("friendly_name"):
                    wanted[f"{self.base_topic}/{device['friendly_name']}"] = ieee
            for topic in list(self._action_unsubs):
                if topic not in wanted:
                    self._action_unsubs.pop(topic)()
            for topic, ieee in wanted.items():
                if topic in self._action_unsubs:
                    continue
                self._action_unsubs[topic] = await mqtt.async_subscribe(
                    self.hass, topic, self._make_action_handler(ieee)
                )

    def _make_action_handler(self, ieee: str) -> Callable[[mqtt.ReceiveMessage], None]:
        @callback
        def _handle(msg: mqtt.ReceiveMessage) -> None:
            if msg.retain or '"action"' not in str(msg.payload):
                return
            data = self._json(msg)
            if not isinstance(data, dict):
                return
            action = data.get("action")
            if action:
                self._notify(EVENT_ACTION, {"ieee": ieee, "action": str(action)})

        return _handle

    # --------------------------------------------------------------- requests

    async def async_request(
        self, path: str, payload: dict[str, Any], timeout: float = 15
    ) -> dict[str, Any]:
        """Send a request to the bridge and wait for its answer."""
        transaction = uuid.uuid4().hex
        future: asyncio.Future[dict[str, Any]] = self.hass.loop.create_future()
        self._pending[transaction] = future
        await mqtt.async_publish(
            self.hass,
            f"{self.base_topic}/bridge/request/{path}",
            json.dumps({**payload, "transaction": transaction}),
        )
        try:
            async with asyncio.timeout(timeout):
                response = await future
        except TimeoutError as err:
            raise BridgeError("Zigbee2MQTT did not answer in time") from err
        finally:
            self._pending.pop(transaction, None)
        if response.get("status") != "ok":
            raise BridgeError(str(response.get("error") or "Zigbee2MQTT reported an error"))
        return response.get("data") or {}

    async def async_permit_join(self, seconds: int) -> None:
        """Open (or with 0 close) the network for new devices."""
        await self.async_request("permit_join", {"time": max(0, min(254, seconds))})

    async def async_rename(self, ieee: str, name: str) -> None:
        """Rename a device in Zigbee2MQTT and its Home Assistant entities."""
        await self.async_request(
            "device/rename",
            {"from": ieee, "to": name, "homeassistant_rename": True},
        )

    async def async_remove(self, ieee: str, force: bool = False) -> None:
        """Remove a device from the Zigbee network."""
        await self.async_request("device/remove", {"id": ieee, "force": force})

    # ------------------------------------------------------------ description

    @callback
    def ha_device(self, ieee: str) -> dr.DeviceEntry | None:
        """Find the Home Assistant device that belongs to a Zigbee device."""
        return dr.async_get(self.hass).async_get_device(
            identifiers={("mqtt", f"zigbee2mqtt_{ieee}")}
        )

    @callback
    def describe_device(self, ieee: str) -> dict[str, Any] | None:
        """Describe a Zigbee device together with its Home Assistant side."""
        device = self.devices.get(ieee)
        if device is None:
            return None
        definition = device.get("definition") or {}
        result: dict[str, Any] = {
            "ieee": ieee,
            "name": device.get("friendly_name"),
            "model": definition.get("model"),
            "vendor": definition.get("vendor"),
            "description": definition.get("description"),
            "supported": bool(device.get("supported", True)),
            "interviewing": bool(device.get("interviewing")),
            "interview_completed": bool(device.get("interview_completed", True)),
            "battery_powered": device.get("power_source") == "Battery",
            "ha_device_id": None,
            "area_id": None,
            "lights": [],
            "occupancy_entity": None,
            "illuminance_entity": None,
            "battery_entity": None,
            **describe_exposes(device),
        }
        ha_device = self.ha_device(ieee)
        if ha_device is None:
            return result
        result["ha_device_id"] = ha_device.id
        result["area_id"] = ha_device.area_id
        for entry in er.async_entries_for_device(
            er.async_get(self.hass), ha_device.id
        ):
            device_class = entry.device_class or entry.original_device_class
            if entry.domain == "light":
                result["lights"].append(entry.entity_id)
            elif entry.domain == "binary_sensor" and device_class in (
                "occupancy",
                "motion",
                "presence",
            ):
                result["occupancy_entity"] = entry.entity_id
            elif entry.domain == "sensor" and device_class == "illuminance":
                result["illuminance_entity"] = entry.entity_id
            elif entry.domain == "sensor" and device_class == "battery":
                result["battery_entity"] = entry.entity_id
        return result

    @callback
    def describe(self) -> dict[str, Any]:
        """Describe the bridge."""
        return {
            "online": self.online,
            "base_topic": self.base_topic,
            "version": self.info.get("version"),
            "permit_join": bool(self.info.get("permit_join")),
            "permit_join_end": self.info.get("permit_join_end"),
        }
