"""Tests for Lumo against a real Home Assistant core with a fake MQTT broker."""

import json
from datetime import timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_mqtt_message,
    async_fire_time_changed,
    async_mock_service,
)

from custom_components.lumo.const import DOMAIN
from custom_components.lumo.engine import in_time_window

REMOTE = "0x0000000000000001"
BULB = "0x0000000000000002"
SENSOR = "0x0000000000000003"

DEVICES = [
    {"ieee_address": "0x00", "type": "Coordinator", "friendly_name": "Coordinator"},
    {
        "ieee_address": REMOTE,
        "type": "EndDevice",
        "friendly_name": "Woonkamer Dimmer",
        "power_source": "Battery",
        "interview_completed": True,
        "definition": {
            "model": "324131092621",
            "vendor": "Philips",
            "description": "Hue dimmer switch",
            "exposes": [
                {"type": "numeric", "name": "battery"},
                {
                    "type": "enum",
                    "name": "action",
                    "values": ["on_press_release", "off_press_release", "up_hold", "up_hold_release", "up_press_release", "down_press_release"],
                },
            ],
        },
    },
    {
        "ieee_address": BULB,
        "type": "Router",
        "friendly_name": "Woonkamer Lamp",
        "interview_completed": True,
        "definition": {
            "model": "LCT015",
            "vendor": "Philips",
            "description": "Hue white and color",
            "exposes": [{"type": "light", "features": [{"name": "state"}, {"name": "brightness"}]}],
        },
    },
    {
        "ieee_address": SENSOR,
        "type": "EndDevice",
        "friendly_name": "Hal Sensor",
        "interview_completed": True,
        "definition": {
            "model": "9290012607",
            "vendor": "Philips",
            "description": "Hue motion sensor",
            "exposes": [{"type": "binary", "name": "occupancy"}, {"type": "numeric", "name": "illuminance"}],
        },
    },
]


@pytest.fixture
async def lumo(hass: HomeAssistant, mqtt_mock):
    """Set up Lumo with a room, a light, a remote and a motion sensor."""
    entry = MockConfigEntry(domain=DOMAIN, data={"base_topic": "zigbee2mqtt"})
    entry.add_to_hass(hass)

    area = ar.async_get(hass).async_create("Woonkamer")
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    mqtt_entry = hass.config_entries.async_entries("mqtt")[0]
    bulb = dev_reg.async_get_or_create(
        config_entry_id=mqtt_entry.entry_id, identifiers={("mqtt", f"zigbee2mqtt_{BULB}")}
    )
    dev_reg.async_update_device(bulb.id, area_id=area.id)
    ent_reg.async_get_or_create("light", "mqtt", "bulb", device_id=bulb.id, suggested_object_id="woonkamer_lamp")
    sensor = dev_reg.async_get_or_create(
        config_entry_id=mqtt_entry.entry_id, identifiers={("mqtt", f"zigbee2mqtt_{SENSOR}")}
    )
    ent_reg.async_get_or_create(
        "binary_sensor", "mqtt", "occ", device_id=sensor.id,
        suggested_object_id="hal_sensor_occupancy", original_device_class="occupancy",
    )
    hass.states.async_set("light.woonkamer_lamp", "off")
    hass.states.async_set("binary_sensor.hal_sensor_occupancy", "off")

    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", '{"state":"online"}')
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/info", '{"version":"2.14.4","permit_join":false}')
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(DEVICES))
    await hass.async_block_till_done()
    return {"entry": entry, "area_id": area.id, "mqtt": mqtt_mock}


async def published(lumo):
    """Wait until the integration has published to MQTT and return the call."""
    import asyncio

    for _ in range(200):
        if lumo["mqtt"].async_publish.call_args is not None:
            return lumo["mqtt"].async_publish.call_args[0][:2]
        await asyncio.sleep(0.01)
    raise AssertionError("nothing was published")


def test_time_window():
    from datetime import time

    assert in_time_window(time(23, 30), "23:00", "06:30")
    assert in_time_window(time(3, 0), "23:00", "06:30")
    assert not in_time_window(time(12, 0), "23:00", "06:30")
    assert in_time_window(time(12, 0), "08:00", "18:00")
    assert not in_time_window(time(12, 0), "bad", "18:00")


async def test_state(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "lumo/state"})
    result = (await client.receive_json())["result"]
    assert result["bridge"]["online"] is True
    assert result["bridge"]["version"] == "2.14.4"
    devices = {device["ieee"]: device for device in result["devices"]}
    assert set(devices) == {REMOTE, BULB, SENSOR}
    assert devices[BULB]["has_light"] and devices[BULB]["lights"] == ["light.woonkamer_lamp"]
    assert devices[BULB]["area_id"] == lumo["area_id"]
    assert "up_hold" in devices[REMOTE]["actions"] and not devices[REMOTE]["has_light"]
    assert devices[SENSOR]["has_occupancy"]
    assert devices[SENSOR]["occupancy_entity"] == "binary_sensor.hal_sensor_occupancy"


async def test_permit_join_and_pairing_events(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "lumo/subscribe"})
    assert (await client.receive_json())["success"]

    await client.send_json_auto_id({"type": "lumo/permit_join", "seconds": 180})
    topic, payload = await published(lumo)
    assert topic == "zigbee2mqtt/bridge/request/permit_join"
    request = json.loads(payload)
    assert request["time"] == 180
    async_fire_mqtt_message(
        hass, "zigbee2mqtt/bridge/response/permit_join",
        json.dumps({"status": "ok", "data": {"time": 180}, "transaction": request["transaction"]}),
    )
    async_fire_mqtt_message(
        hass, "zigbee2mqtt/bridge/event",
        json.dumps({"type": "device_interview", "data": {"ieee_address": "0x09", "friendly_name": "0x09", "status": "successful", "supported": True, "definition": {"model": "LED1545G12", "vendor": "IKEA", "description": "TRADFRI bulb"}}}),
    )
    messages = [await client.receive_json() for _ in range(2)]
    result = next(m for m in messages if m["type"] == "result")
    event = next(m for m in messages if m["type"] == "event")["event"]
    assert result["success"]
    assert event["kind"] == "pairing" and event["status"] == "successful" and event["vendor"] == "IKEA"


async def test_bridge_error_is_reported(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "lumo/device/setup", "ieee": BULB, "name": "Nieuwe naam"})
    request = json.loads((await published(lumo))[1])
    assert request["from"] == BULB and request["to"] == "Nieuwe naam" and request["homeassistant_rename"]
    async_fire_mqtt_message(
        hass, "zigbee2mqtt/bridge/response/device/rename",
        json.dumps({"status": "error", "error": "name already in use", "transaction": request["transaction"]}),
    )
    response = await client.receive_json()
    assert not response["success"] and "already in use" in response["error"]["message"]


async def test_setup_sets_area(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    new_area = ar.async_get(hass).async_create("Keuken")
    await client.send_json_auto_id({"type": "lumo/device/setup", "ieee": BULB, "area_id": new_area.id})
    response = await client.receive_json()
    assert response["success"] and response["result"]["area_id"] == new_area.id


async def test_remote(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    turn_on = async_mock_service(hass, "light", "turn_on")
    turn_off = async_mock_service(hass, "light", "turn_off")
    config = {
        "type": "remote",
        "target": {"area_id": lumo["area_id"]},
        "mappings": {
            "on_press_release": {"do": "toggle"},
            "off_press_release": {"do": "off"},
            "up_press_release": {"do": "dim_up"},
            "down_press_release": {"do": "dim_down"},
            "up_hold": {"do": "hold_up"},
            "up_hold_release": {"do": "stop"},
        },
    }
    await client.send_json_auto_id({"type": "lumo/accessory/save", "ieee": REMOTE, "config": config})
    assert (await client.receive_json())["success"]

    async def press(action):
        async_fire_mqtt_message(hass, "zigbee2mqtt/Woonkamer Dimmer", json.dumps({"action": action, "battery": 90}))
        await hass.async_block_till_done()

    await press("on_press_release")
    assert len(turn_on) == 1 and turn_on[0].data["entity_id"] == ["light.woonkamer_lamp"]

    hass.states.async_set("light.woonkamer_lamp", "on", {"brightness": 100})
    await press("on_press_release")
    assert len(turn_off) == 1

    await press("up_press_release")
    assert turn_on[-1].data["brightness"] == 126
    hass.states.async_set("light.woonkamer_lamp", "on", {"brightness": 10})
    await press("down_press_release")
    assert turn_on[-1].data["brightness"] == 3  # never dims to off

    # a message without an action (battery report) does nothing
    count = len(turn_on)
    async_fire_mqtt_message(hass, "zigbee2mqtt/Woonkamer Dimmer", '{"battery": 90}')
    await hass.async_block_till_done()
    assert len(turn_on) == count

    # holding keeps dimming until release
    hass.states.async_set("light.woonkamer_lamp", "on", {"brightness": 100})
    await press("up_hold")
    engine = lumo["entry"].runtime_data.engine
    assert REMOTE in engine._hold_tasks
    assert turn_on[-1].data["brightness"] == 120
    await press("up_hold_release")
    assert REMOTE not in engine._hold_tasks

    # disabled accessories stay quiet
    await client.send_json_auto_id({"type": "lumo/accessory/save", "ieee": REMOTE, "config": {**config, "enabled": False}})
    assert (await client.receive_json())["success"]
    count = len(turn_off)
    await press("off_press_release")
    assert len(turn_off) == count


async def test_scene_cycle(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    scene_on = async_mock_service(hass, "scene", "turn_on")
    ent_reg = er.async_get(hass)
    for key, name in (("a", "Avond"), ("b", "Lezen")):
        entry = ent_reg.async_get_or_create("scene", "homeassistant", key, suggested_object_id=name.lower())
        ent_reg.async_update_entity(entry.entity_id, area_id=lumo["area_id"])
        hass.states.async_set(entry.entity_id, "unknown", {"friendly_name": name})
    await client.send_json_auto_id({
        "type": "lumo/accessory/save", "ieee": REMOTE,
        "config": {"type": "remote", "target": {"area_id": lumo["area_id"]}, "mappings": {"on_press_release": {"do": "scene_next"}}},
    })
    assert (await client.receive_json())["success"]
    for _ in range(3):
        async_fire_mqtt_message(hass, "zigbee2mqtt/Woonkamer Dimmer", '{"action":"on_press_release"}')
        await hass.async_block_till_done()
    assert [call.data["entity_id"] for call in scene_on] == ["scene.avond", "scene.lezen", "scene.avond"]


async def test_motion(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    turn_on = async_mock_service(hass, "light", "turn_on")
    turn_off = async_mock_service(hass, "light", "turn_off")
    await client.send_json_auto_id({
        "type": "lumo/accessory/save", "ieee": SENSOR,
        "config": {"type": "motion", "target": {"entity_ids": ["light.woonkamer_lamp"]}, "day": {"brightness": 80}, "off_after": 2},
    })
    assert (await client.receive_json())["success"]

    hass.states.async_set("binary_sensor.hal_sensor_occupancy", "on")
    await hass.async_block_till_done()
    assert len(turn_on) == 1 and turn_on[0].data["brightness_pct"] == 80

    hass.states.async_set("light.woonkamer_lamp", "on")
    hass.states.async_set("binary_sensor.hal_sensor_occupancy", "off")
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=60))
    await hass.async_block_till_done()
    assert len(turn_off) == 0
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=121))
    await hass.async_block_till_done()
    assert len(turn_off) == 1

    # lights that somebody switched on by hand are left alone
    hass.states.async_set("binary_sensor.hal_sensor_occupancy", "on")
    await hass.async_block_till_done()
    assert len(turn_on) == 1
    hass.states.async_set("binary_sensor.hal_sensor_occupancy", "off")
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=600))
    await hass.async_block_till_done()
    assert len(turn_off) == 1


async def test_invalid_config_rejected(hass, lumo, hass_ws_client):
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({
        "type": "lumo/accessory/save", "ieee": REMOTE,
        "config": {"type": "remote", "target": {}, "mappings": {"x": {"do": "explode"}}},
    })
    assert not (await client.receive_json())["success"]


async def test_config_flow(hass, mqtt_mock):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "form"

    async def answer():
        await hass.async_block_till_done()
        async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/info", '{"version":"2"}')

    hass.async_create_task(answer())
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"base_topic": "zigbee2mqtt"})
    assert result["type"] == "create_entry" and result["data"] == {"base_topic": "zigbee2mqtt"}
    await hass.async_block_till_done()


async def test_unload(hass, lumo):
    assert await hass.config_entries.async_unload(lumo["entry"].entry_id)
    await hass.async_block_till_done()
