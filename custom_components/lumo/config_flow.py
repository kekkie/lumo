"""Config flow for Lumo."""

from __future__ import annotations

import asyncio
from typing import Any

import voluptuous as vol

from homeassistant.components import mqtt
from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.core import callback

from .const import CONF_BASE_TOPIC, DEFAULT_BASE_TOPIC, DOMAIN


class LumoConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ask where Zigbee2MQTT lives and check that it answers."""

    VERSION = 1

    async def _bridge_found(self, base_topic: str) -> bool:
        """Zigbee2MQTT keeps a retained bridge/info message; wait for it."""
        found = asyncio.Event()

        @callback
        def _received(_msg: mqtt.ReceiveMessage) -> None:
            found.set()

        unsub = await mqtt.async_subscribe(
            self.hass, f"{base_topic}/bridge/info", _received
        )
        try:
            async with asyncio.timeout(5):
                await found.wait()
        except TimeoutError:
            return False
        finally:
            unsub()
        return True

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Handle the first and only step."""
        errors: dict[str, str] = {}
        if user_input is not None:
            base_topic = user_input[CONF_BASE_TOPIC].strip().strip("/")
            if not base_topic:
                errors["base"] = "no_bridge"
            elif not await mqtt.async_wait_for_mqtt_client(self.hass):
                errors["base"] = "mqtt_unavailable"
            elif not await self._bridge_found(base_topic):
                errors["base"] = "no_bridge"
            else:
                return self.async_create_entry(
                    title="Lumo", data={CONF_BASE_TOPIC: base_topic}
                )
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_BASE_TOPIC,
                        default=(user_input or {}).get(
                            CONF_BASE_TOPIC, DEFAULT_BASE_TOPIC
                        ),
                    ): str
                }
            ),
            errors=errors,
        )
