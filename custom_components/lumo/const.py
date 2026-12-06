"""Constants for Lumo."""

DOMAIN = "lumo"
VERSION = "0.1.0"

CONF_BASE_TOPIC = "base_topic"
DEFAULT_BASE_TOPIC = "zigbee2mqtt"

PANEL_URL_PATH = "lumo"
PANEL_COMPONENT = "lumo-panel"
STATIC_URL = "/lumo_static"

STORAGE_KEY = "lumo.accessories"
STORAGE_VERSION = 1

# What a remote button can do.
DO_NONE = "none"
DO_TOGGLE = "toggle"
DO_ON = "on"
DO_OFF = "off"
DO_DIM_UP = "dim_up"
DO_DIM_DOWN = "dim_down"
DO_HOLD_UP = "hold_up"
DO_HOLD_DOWN = "hold_down"
DO_STOP = "stop"
DO_SCENE_NEXT = "scene_next"
DO_SCENE_PREV = "scene_prev"
DO_SCENE = "scene"
DO_RUN = "run"

REMOTE_BEHAVIOURS = [
    DO_NONE,
    DO_TOGGLE,
    DO_ON,
    DO_OFF,
    DO_DIM_UP,
    DO_DIM_DOWN,
    DO_HOLD_UP,
    DO_HOLD_DOWN,
    DO_STOP,
    DO_SCENE_NEXT,
    DO_SCENE_PREV,
    DO_SCENE,
    DO_RUN,
]

DIM_STEP = 26  # ~10 % of 255
HOLD_STEP = 20
HOLD_INTERVAL = 0.35
HOLD_MAX_STEPS = 30
MIN_BRIGHTNESS = 3
