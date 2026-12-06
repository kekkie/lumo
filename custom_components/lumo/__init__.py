"""Lumo: a friendly lighting app for Zigbee2MQTT lights and accessories."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from homeassistant.components import frontend, mqtt, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady

from .bridge import Z2MBridge
from .const import (
    CONF_BASE_TOPIC,
    DEFAULT_BASE_TOPIC,
    DOMAIN,
    PANEL_COMPONENT,
    PANEL_URL_PATH,
    STATIC_URL,
    VERSION,
)
from .engine import AccessoryEngine
from .websocket_api import async_register_websocket_api


@dataclass
class LumoData:
    """Runtime objects of the config entry."""

    bridge: Z2MBridge
    engine: AccessoryEngine


type LumoConfigEntry = ConfigEntry[LumoData]


async def async_setup_entry(hass: HomeAssistant, entry: LumoConfigEntry) -> bool:
    """Set up Lumo."""
    if not await mqtt.async_wait_for_mqtt_client(hass):
        raise ConfigEntryNotReady("MQTT is not available")

    bridge = Z2MBridge(hass, entry.data.get(CONF_BASE_TOPIC, DEFAULT_BASE_TOPIC))
    engine = AccessoryEngine(hass, bridge)
    await bridge.async_start()
    await engine.async_start()
    entry.runtime_data = LumoData(bridge, engine)

    if not hass.data.get(DOMAIN):
        hass.data[DOMAIN] = True
        async_register_websocket_api(hass)
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    STATIC_URL, str(Path(__file__).parent / "frontend"), cache_headers=False
                )
            ]
        )

    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_COMPONENT,
        frontend_url_path=PANEL_URL_PATH,
        module_url=f"{STATIC_URL}/lumo-panel.js?v={VERSION}",
        sidebar_title="Lumo",
        sidebar_icon="mdi:lightbulb-group",
        require_admin=False,
        embed_iframe=False,
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: LumoConfigEntry) -> bool:
    """Unload Lumo."""
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    await entry.runtime_data.engine.async_stop()
    await entry.runtime_data.bridge.async_stop()
    return True
