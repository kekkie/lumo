"""WebSocket commands used by the Lumo panel."""

from __future__ import annotations

import asyncio
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv, device_registry as dr

from .bridge import BridgeError
from .const import DOMAIN, REMOTE_BEHAVIOURS, VERSION

TARGET_SCHEMA = vol.Schema(
    {
        vol.Optional("area_id"): vol.Any(None, str),
        vol.Optional("entity_ids"): [cv.entity_id],
    }
)

MAPPING_SCHEMA = vol.Schema(
    {
        vol.Required("do"): vol.In(REMOTE_BEHAVIOURS),
        vol.Optional("scene"): vol.Any(None, cv.entity_id),
        vol.Optional("entity_id"): vol.Any(None, cv.entity_id),
    }
)

SLOT_SCHEMA = {
    vol.Optional("scene"): vol.Any(None, cv.entity_id),
    vol.Optional("brightness", default=100): vol.All(
        vol.Coerce(int), vol.Range(min=1, max=100)
    ),
}

REMOTE_SCHEMA = vol.Schema(
    {
        vol.Required("type"): "remote",
        vol.Optional("enabled", default=True): bool,
        vol.Required("target"): TARGET_SCHEMA,
        vol.Required("mappings"): {str: MAPPING_SCHEMA},
    }
)

MOTION_SCHEMA = vol.Schema(
    {
        vol.Required("type"): "motion",
        vol.Optional("enabled", default=True): bool,
        vol.Required("target"): TARGET_SCHEMA,
        vol.Optional("day", default=dict): vol.Schema(SLOT_SCHEMA),
        vol.Optional("night", default=dict): vol.Schema(
            {
                **SLOT_SCHEMA,
                vol.Optional("enabled", default=False): bool,
                vol.Optional("start", default="23:00"): str,
                vol.Optional("end", default="06:30"): str,
            }
        ),
        vol.Optional("off_after", default=5): vol.All(
            vol.Coerce(float), vol.Range(min=0, max=240)
        ),
        vol.Optional("only_dark", default=False): bool,
        vol.Optional("lux_below", default=None): vol.Any(None, vol.Coerce(float)),
        vol.Optional("always_off", default=False): bool,
    }
)

ACCESSORY_SCHEMA = vol.Any(REMOTE_SCHEMA, MOTION_SCHEMA)


@callback
def async_register_websocket_api(hass: HomeAssistant) -> None:
    """Register all commands."""
    websocket_api.async_register_command(hass, ws_state)
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_permit_join)
    websocket_api.async_register_command(hass, ws_device_setup)
    websocket_api.async_register_command(hass, ws_device_remove)
    websocket_api.async_register_command(hass, ws_accessory_save)
    websocket_api.async_register_command(hass, ws_accessory_delete)


def _data(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int):
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    if not entries:
        connection.send_error(msg_id, "not_loaded", "Lumo is not loaded")
        return None
    return entries[0].runtime_data


@websocket_api.websocket_command({vol.Required("type"): "lumo/state"})
@callback
def ws_state(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return the bridge, all Zigbee devices and the accessory settings."""
    if (data := _data(hass, connection, msg["id"])) is None:
        return
    devices = [
        described
        for ieee in data.bridge.devices
        if (described := data.bridge.describe_device(ieee)) is not None
    ]
    connection.send_result(
        msg["id"],
        {
            "version": VERSION,
            "bridge": data.bridge.describe(),
            "devices": devices,
            "accessories": data.engine.accessories,
        },
    )


@websocket_api.websocket_command({vol.Required("type"): "lumo/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Push bridge changes, pairing progress and button presses."""
    if (data := _data(hass, connection, msg["id"])) is None:
        return

    @callback
    def _forward(kind: str, payload: dict[str, Any]) -> None:
        connection.send_message(
            websocket_api.event_message(msg["id"], {"kind": kind, **payload})
        )

    connection.subscriptions[msg["id"]] = data.bridge.async_listen(_forward)
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "lumo/permit_join",
        vol.Required("seconds"): vol.All(int, vol.Range(min=0, max=254)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_permit_join(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Start or stop searching for new devices."""
    if (data := _data(hass, connection, msg["id"])) is None:
        return
    try:
        await data.bridge.async_permit_join(msg["seconds"])
    except BridgeError as err:
        connection.send_error(msg["id"], "bridge_error", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "lumo/device/setup",
        vol.Required("ieee"): str,
        vol.Optional("name"): vol.All(str, vol.Length(min=1, max=80)),
        vol.Optional("area_id"): vol.Any(None, str),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_device_setup(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Give a device a name and a room."""
    if (data := _data(hass, connection, msg["id"])) is None:
        return
    bridge = data.bridge
    ieee = msg["ieee"]
    device = bridge.devices.get(ieee)
    if device is None:
        connection.send_error(msg["id"], "not_found", "Unknown device")
        return
    name = msg.get("name", "").strip()
    if any(char in name for char in "+#/"):
        connection.send_error(
            msg["id"], "invalid_name", "A name cannot contain + # or /"
        )
        return
    try:
        if name and name != device.get("friendly_name"):
            await bridge.async_rename(ieee, name)
    except BridgeError as err:
        connection.send_error(msg["id"], "bridge_error", str(err))
        return

    if "area_id" in msg:
        # A freshly joined device can take a moment to show up in Home Assistant.
        ha_device = None
        for _ in range(40):
            if (ha_device := bridge.ha_device(ieee)) is not None:
                break
            await asyncio.sleep(0.5)
        if ha_device is None:
            connection.send_error(
                msg["id"],
                "no_ha_device",
                "The device is not in Home Assistant yet. Is the Home Assistant "
                "integration switched on in Zigbee2MQTT?",
            )
            return
        dr.async_get(hass).async_update_device(ha_device.id, area_id=msg["area_id"])
    connection.send_result(msg["id"], bridge.describe_device(ieee))


@websocket_api.websocket_command(
    {
        vol.Required("type"): "lumo/device/remove",
        vol.Required("ieee"): str,
        vol.Optional("force", default=False): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_device_remove(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Remove a device from the Zigbee network."""
    if (data := _data(hass, connection, msg["id"])) is None:
        return
    try:
        await data.bridge.async_remove(msg["ieee"], msg["force"])
    except BridgeError as err:
        connection.send_error(msg["id"], "bridge_error", str(err))
        return
    await data.engine.async_delete_accessory(msg["ieee"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "lumo/accessory/save",
        vol.Required("ieee"): str,
        vol.Required("config"): ACCESSORY_SCHEMA,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_accessory_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Save what an accessory does."""
    if (data := _data(hass, connection, msg["id"])) is None:
        return
    await data.engine.async_save_accessory(msg["ieee"], msg["config"])
    data.bridge._notify("changed")  # noqa: SLF001 - tell other open panels
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {vol.Required("type"): "lumo/accessory/delete", vol.Required("ieee"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_accessory_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Forget what an accessory does."""
    if (data := _data(hass, connection, msg["id"])) is None:
        return
    await data.engine.async_delete_accessory(msg["ieee"])
    data.bridge._notify("changed")  # noqa: SLF001
    connection.send_result(msg["id"])
