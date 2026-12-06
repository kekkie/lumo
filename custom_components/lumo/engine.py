"""Runs the behaviour of accessories: remotes and motion sensors."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import datetime, time
import logging
from typing import Any

from homeassistant.core import Context, Event, HomeAssistant, State, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .bridge import EVENT_ACTION, EVENT_CHANGED, Z2MBridge
from .const import (
    DIM_STEP,
    DO_DIM_DOWN,
    DO_DIM_UP,
    DO_HOLD_DOWN,
    DO_HOLD_UP,
    DO_OFF,
    DO_ON,
    DO_RUN,
    DO_SCENE,
    DO_SCENE_NEXT,
    DO_SCENE_PREV,
    DO_STOP,
    DO_TOGGLE,
    HOLD_INTERVAL,
    HOLD_MAX_STEPS,
    HOLD_STEP,
    MIN_BRIGHTNESS,
    STORAGE_KEY,
    STORAGE_VERSION,
)

_LOGGER = logging.getLogger(__name__)


@callback
def entities_in_area(hass: HomeAssistant, area_id: str, domain: str) -> list[str]:
    """Return the visible entities of a domain that live in an area."""
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    found: list[str] = []
    for entry in ent_reg.entities.values():
        if entry.domain != domain or entry.disabled_by or entry.hidden_by:
            continue
        if entry.entity_category is not None:
            continue
        entry_area = entry.area_id
        if entry_area is None and entry.device_id:
            device = dev_reg.async_get(entry.device_id)
            entry_area = device.area_id if device else None
        if entry_area == area_id:
            found.append(entry.entity_id)
    return sorted(found)


@callback
def resolve_lights(hass: HomeAssistant, target: dict[str, Any] | None) -> list[str]:
    """Turn an accessory target into a list of light entities."""
    if not target:
        return []
    if target.get("entity_ids"):
        return [eid for eid in target["entity_ids"] if eid.startswith("light.")]
    if target.get("area_id"):
        return entities_in_area(hass, target["area_id"], "light")
    return []


def in_time_window(now: time, start: str, end: str) -> bool:
    """Whether now is between start and end, also across midnight."""
    try:
        begin = time.fromisoformat(start)
        finish = time.fromisoformat(end)
    except (TypeError, ValueError):
        return False
    if begin <= finish:
        return begin <= now < finish
    return now >= begin or now < finish


class AccessoryEngine:
    """Stores accessory settings and acts on button presses and motion."""

    def __init__(self, hass: HomeAssistant, bridge: Z2MBridge) -> None:
        self.hass = hass
        self.bridge = bridge
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.accessories: dict[str, dict[str, Any]] = {}
        self._unsubs: list[Callable[[], None]] = []
        self._motion_unsub: Callable[[], None] | None = None
        self._motion_entities: dict[str, str] = {}
        self._off_timers: dict[str, Callable[[], None]] = {}
        self._armed: set[str] = set()
        self._hold_tasks: dict[str, asyncio.Task[None]] = {}
        self._scene_index: dict[str, int] = {}

    async def async_start(self) -> None:
        """Load settings and start listening."""
        data = await self._store.async_load() or {}
        self.accessories = data.get("accessories", {})
        self._unsubs.append(self.bridge.async_listen(self._on_bridge_event))
        self._track_motion()

    async def async_stop(self) -> None:
        """Stop everything that is running."""
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        if self._motion_unsub:
            self._motion_unsub()
            self._motion_unsub = None
        for cancel in self._off_timers.values():
            cancel()
        self._off_timers.clear()
        for task in self._hold_tasks.values():
            task.cancel()
        self._hold_tasks.clear()

    # --------------------------------------------------------------- settings

    async def async_save_accessory(self, ieee: str, config: dict[str, Any]) -> None:
        """Store the settings of one accessory."""
        self.accessories[ieee] = config
        self._armed.discard(ieee)
        await self._store.async_save({"accessories": self.accessories})
        self._track_motion()

    async def async_delete_accessory(self, ieee: str) -> None:
        """Forget the settings of one accessory."""
        if self.accessories.pop(ieee, None) is None:
            return
        self._cancel_off_timer(ieee)
        self._armed.discard(ieee)
        await self._store.async_save({"accessories": self.accessories})
        self._track_motion()

    # ----------------------------------------------------------------- events

    @callback
    def _on_bridge_event(self, kind: str, data: dict[str, Any]) -> None:
        if kind == EVENT_ACTION:
            self.hass.async_create_task(
                self.async_handle_action(data["ieee"], data["action"])
            )
        elif kind == EVENT_CHANGED:
            self._track_motion()

    @callback
    def _track_motion(self) -> None:
        """(Re)subscribe to the occupancy entities of configured sensors."""
        entities: dict[str, str] = {}
        for ieee, config in self.accessories.items():
            if config.get("type") != "motion" or not config.get("enabled", True):
                continue
            described = self.bridge.describe_device(ieee)
            if described and described["occupancy_entity"]:
                entities[described["occupancy_entity"]] = ieee
        if entities == self._motion_entities and self._motion_unsub:
            return
        if self._motion_unsub:
            self._motion_unsub()
            self._motion_unsub = None
        self._motion_entities = entities
        if entities:
            self._motion_unsub = async_track_state_change_event(
                self.hass, list(entities), self._on_motion_state
            )

    # ---------------------------------------------------------------- helpers

    def _on_lights(self, lights: list[str]) -> list[State]:
        states = [self.hass.states.get(entity_id) for entity_id in lights]
        return [state for state in states if state and state.state == "on"]

    async def _call(self, domain: str, service: str, data: dict[str, Any]) -> None:
        if not data.get("entity_id"):
            return
        await self.hass.services.async_call(
            domain, service, data, blocking=False, context=Context()
        )

    async def _step_brightness(
        self, lights: list[str], step: int, transition: float
    ) -> bool:
        """Change brightness without ever switching a light off."""
        on_states = self._on_lights(lights)
        if not on_states:
            if step > 0:
                await self._call(
                    "light", "turn_on", {"entity_id": lights, "brightness": max(step, MIN_BRIGHTNESS)}
                )
                return True
            return False
        changed = False
        for state in on_states:
            current = state.attributes.get("brightness")
            if current is None:
                continue
            new = max(MIN_BRIGHTNESS, min(255, int(current) + step))
            if new == current:
                continue
            changed = True
            await self._call(
                "light",
                "turn_on",
                {"entity_id": state.entity_id, "brightness": new, "transition": transition},
            )
        return changed

    def _stop_hold(self, ieee: str) -> None:
        task = self._hold_tasks.pop(ieee, None)
        if task:
            task.cancel()

    async def _hold(self, ieee: str, lights: list[str], step: int) -> None:
        try:
            for _ in range(HOLD_MAX_STEPS):
                if not await self._step_brightness(lights, step, HOLD_INTERVAL):
                    break
                await asyncio.sleep(HOLD_INTERVAL)
        finally:
            if self._hold_tasks.get(ieee) is asyncio.current_task():
                self._hold_tasks.pop(ieee, None)

    def _scenes_for(self, target: dict[str, Any] | None) -> list[str]:
        if not target or not target.get("area_id"):
            return []
        scenes = entities_in_area(self.hass, target["area_id"], "scene")

        def _name(entity_id: str) -> str:
            state = self.hass.states.get(entity_id)
            return (state.name if state else entity_id).lower()

        return sorted(scenes, key=_name)

    # ---------------------------------------------------------------- remotes

    async def async_handle_action(self, ieee: str, action: str) -> None:
        """Run what is configured for a button press."""
        config = self.accessories.get(ieee)
        if not config or config.get("type") != "remote" or not config.get("enabled", True):
            return
        mapping = (config.get("mappings") or {}).get(action)
        if not mapping:
            return
        do = mapping.get("do")
        target = config.get("target")
        lights = resolve_lights(self.hass, target)
        self._stop_hold(ieee)

        if do == DO_TOGGLE:
            service = "turn_off" if self._on_lights(lights) else "turn_on"
            await self._call("light", service, {"entity_id": lights})
        elif do == DO_ON:
            await self._call("light", "turn_on", {"entity_id": lights})
        elif do == DO_OFF:
            await self._call("light", "turn_off", {"entity_id": lights})
        elif do == DO_DIM_UP:
            await self._step_brightness(lights, DIM_STEP, 0.3)
        elif do == DO_DIM_DOWN:
            await self._step_brightness(lights, -DIM_STEP, 0.3)
        elif do in (DO_HOLD_UP, DO_HOLD_DOWN):
            step = HOLD_STEP if do == DO_HOLD_UP else -HOLD_STEP
            self._hold_tasks[ieee] = self.hass.async_create_background_task(
                self._hold(ieee, lights, step), f"lumo hold {ieee}"
            )
        elif do == DO_STOP:
            pass  # the hold was already stopped above
        elif do in (DO_SCENE_NEXT, DO_SCENE_PREV):
            scenes = self._scenes_for(target)
            if scenes:
                step = 1 if do == DO_SCENE_NEXT else -1
                index = (self._scene_index.get(ieee, -1 if step > 0 else 0) + step) % len(scenes)
                self._scene_index[ieee] = index
                await self._call("scene", "turn_on", {"entity_id": scenes[index]})
        elif do == DO_SCENE:
            await self._call("scene", "turn_on", {"entity_id": mapping.get("scene")})
        elif do == DO_RUN:
            await self._run_entity(mapping.get("entity_id"))

    async def _run_entity(self, entity_id: str | None) -> None:
        if not entity_id:
            return
        domain = entity_id.split(".", 1)[0]
        service = {
            "script": ("script", "turn_on"),
            "scene": ("scene", "turn_on"),
            "automation": ("automation", "trigger"),
            "button": ("button", "press"),
            "input_button": ("input_button", "press"),
        }.get(domain, ("homeassistant", "toggle"))
        await self._call(service[0], service[1], {"entity_id": entity_id})

    # ----------------------------------------------------------------- motion

    def _cancel_off_timer(self, ieee: str) -> None:
        cancel = self._off_timers.pop(ieee, None)
        if cancel:
            cancel()

    def _is_dark(self, ieee: str, config: dict[str, Any]) -> bool:
        lux_below = config.get("lux_below")
        described = self.bridge.describe_device(ieee)
        lux_entity = described["illuminance_entity"] if described else None
        if lux_below is not None and lux_entity:
            state = self.hass.states.get(lux_entity)
            try:
                return float(state.state) < float(lux_below)  # type: ignore[union-attr]
            except (AttributeError, TypeError, ValueError):
                pass
        sun = self.hass.states.get("sun.sun")
        return sun is None or sun.state == "below_horizon"

    @callback
    def _on_motion_state(self, event: Event) -> None:
        entity_id = event.data["entity_id"]
        new_state: State | None = event.data.get("new_state")
        old_state: State | None = event.data.get("old_state")
        ieee = self._motion_entities.get(entity_id)
        if not ieee or new_state is None:
            return
        if old_state is not None and old_state.state == new_state.state:
            return
        if new_state.state == "on":
            self.hass.async_create_task(self._async_motion_detected(ieee))
        elif new_state.state == "off" and old_state is not None and old_state.state == "on":
            self._motion_cleared(ieee)

    async def _async_motion_detected(self, ieee: str) -> None:
        config = self.accessories.get(ieee)
        if not config:
            return
        self._cancel_off_timer(ieee)
        lights = resolve_lights(self.hass, config.get("target"))
        if not lights:
            return
        if self._on_lights(lights):
            return  # somebody is already using the lights
        if config.get("only_dark") and not self._is_dark(ieee, config):
            return
        night = config.get("night") or {}
        slot = config.get("day") or {}
        if night.get("enabled") and in_time_window(
            dt_util.now().time(), night.get("start", "23:00"), night.get("end", "06:30")
        ):
            slot = night
        self._armed.add(ieee)
        if slot.get("scene"):
            await self._call("scene", "turn_on", {"entity_id": slot["scene"]})
        else:
            await self._call(
                "light",
                "turn_on",
                {"entity_id": lights, "brightness_pct": int(slot.get("brightness", 100))},
            )

    @callback
    def _motion_cleared(self, ieee: str) -> None:
        config = self.accessories.get(ieee)
        if not config:
            return
        minutes = float(config.get("off_after") or 0)
        if minutes <= 0:
            return
        if ieee not in self._armed and not config.get("always_off"):
            return
        self._cancel_off_timer(ieee)

        async def _turn_off(_now: datetime) -> None:
            self._off_timers.pop(ieee, None)
            self._armed.discard(ieee)
            current = self.accessories.get(ieee)
            if not current or not current.get("enabled", True):
                return
            await self._call(
                "light",
                "turn_off",
                {"entity_id": resolve_lights(self.hass, current.get("target")), "transition": 2},
            )

        self._off_timers[ieee] = async_call_later(self.hass, minutes * 60, _turn_off)
