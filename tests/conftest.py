"""Fixtures for the Lumo tests."""

import pytest


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Let Home Assistant load the integration from custom_components."""
    return


@pytest.fixture
def expected_lingering_timers() -> bool:
    """The MQTT test client keeps a periodic timer of its own."""
    return True
