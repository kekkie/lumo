// A pretend Home Assistant, so the panel can be tried without a real installation.
import "../custom_components/lumo/frontend/lumo-panel.js";

const params = new URLSearchParams(location.search);
if (params.get("theme") === "light") document.body.classList.add("light");

// Icons: Home Assistant ships <ha-icon>; here we borrow the SVGs from a public icon CDN.
customElements.define("ha-icon", class extends HTMLElement {
  static observedAttributes = ["icon"];
  attributeChangedCallback() { this.draw(); }
  connectedCallback() { this.draw(); }
  draw() {
    const name = (this.getAttribute("icon") || "").replace("mdi:", "");
    const url = `https://api.iconify.design/mdi/${name}.svg`;
    this.style.cssText = `display:inline-block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);background:currentColor;-webkit-mask:url(${url}) center/contain no-repeat;mask:url(${url}) center/contain no-repeat;`;
  }
});
customElements.define("ha-menu-button", class extends HTMLElement {
  connectedCallback() { this.innerHTML = `<ha-icon icon="mdi:menu" style="margin:10px"></ha-icon>`; }
});

const light = (name, area, state, attrs = {}) => ({ name, area, state, attrs });
const LIGHTS = {
  "light.woonkamer_ledstrip": light("Woonkamer Ledstrip", "woonkamer", "on", { brightness: 200, rgb_color: [255, 90, 60], color_mode: "xy", xy_color: [0.6, 0.33], supported_color_modes: ["xy", "color_temp"] }),
  "light.woonkamer_groene_lamp": light("Woonkamer Groene lamp", "woonkamer", "on", { brightness: 150, rgb_color: [150, 80, 255], color_mode: "xy", xy_color: [0.25, 0.1], supported_color_modes: ["xy", "color_temp"] }),
  "light.woonkamer_keukenlamp": light("Woonkamer Keukenlamp", "woonkamer", "on", { brightness: 255, color_temp_kelvin: 2700, color_mode: "color_temp", supported_color_modes: ["color_temp"] }),
  "light.woonkamer_tafellamp": light("Woonkamer Tafellamp", "woonkamer", "off", { supported_color_modes: ["brightness"] }),
  "light.woonkamer": light("Woonkamer", "woonkamer", "on", { brightness: 200, entity_id: ["light.woonkamer_ledstrip"], supported_color_modes: ["xy"] }),
  "light.kantoor_plafond": light("Kantoor Plafond", "kantoor", "on", { brightness: 255, color_temp_kelvin: 4500, color_mode: "color_temp", supported_color_modes: ["color_temp"] }),
  "light.kantoor_octopuslamp": light("Kantoor Octopuslamp", "kantoor", "off", { supported_color_modes: ["xy"] }),
  "light.slaapkamer_plafond": light("Slaapkamer Plafond", "slaapkamer", "off", { supported_color_modes: ["color_temp"] }),
  "light.slaapkamer_kurklamp": light("Slaapkamer Kurklamp", "slaapkamer", "unavailable", {}),
  "light.hal_lamp": light("Hal Lamp", "hal", "off", { supported_color_modes: ["onoff"] }),
};
const AREAS = { woonkamer: ["Woonkamer", "mdi:sofa", "beneden"], hal: ["Hal", "mdi:coat-rack", "beneden"], kantoor: ["Kantoor", "mdi:desk", "boven"], slaapkamer: ["Slaapkamer", "mdi:bed", "boven"], berging: ["Berging", null, null] };

const hass = {
  language: params.get("lang") || "nl",
  locale: { language: params.get("lang") || "nl" },
  user: { is_admin: params.get("admin") !== "0" },
  states: {}, entities: {}, devices: {}, areas: {},
  floors: { beneden: { floor_id: "beneden", name: "Beneden", level: 0 }, boven: { floor_id: "boven", name: "Boven", level: 1 } },
};
for (const [id, [name, icon, floor]] of Object.entries(AREAS)) hass.areas[id] = { area_id: id, name, icon, floor_id: floor };
for (const [id, l] of Object.entries(LIGHTS)) {
  hass.states[id] = { entity_id: id, state: l.state, attributes: { friendly_name: l.name, ...l.attrs } };
  hass.entities[id] = { entity_id: id, area_id: l.area };
}
const addScene = (id, name, area, sid) => {
  hass.states[id] = { entity_id: id, state: "unknown", attributes: { friendly_name: name, id: sid } };
  hass.entities[id] = { entity_id: id, area_id: area };
};
addScene("scene.woonkamer_avond", "Avond", "woonkamer", "1");
addScene("scene.woonkamer_film", "Film", "woonkamer", "2");
hass.states["script.goedenacht"] = { entity_id: "script.goedenacht", state: "off", attributes: { friendly_name: "Goedenacht" } };
hass.states["sensor.dimmer_battery"] = { entity_id: "sensor.dimmer_battery", state: "74", attributes: {} };

const dev = (ieee, name, extra) => ({ ieee, name, model: "", vendor: "Philips", description: "", supported: true, interviewing: false, interview_completed: true,
  battery_powered: false, ha_device_id: "dev" + ieee, area_id: null, lights: [], occupancy_entity: null, illuminance_entity: null, battery_entity: null,
  has_light: false, has_occupancy: false, actions: [], ...extra });
const DIMMER_ACTIONS = ["on_press", "on_press_release", "on_hold", "on_hold_release", "up_press", "up_press_release", "up_hold", "up_hold_release", "down_press", "down_press_release", "down_hold", "down_hold_release", "off_press", "off_press_release", "off_hold", "off_hold_release"];
const backend = {
  version: "0.1.0",
  bridge: { online: true, base_topic: "zigbee2mqtt", version: "2.14.4", permit_join: false, permit_join_end: null },
  devices: [
    dev("0x01", "Woonkamer Ledstrip", { has_light: true, lights: ["light.woonkamer_ledstrip"], area_id: "woonkamer", model: "LCL001", description: "Hue lightstrip plus" }),
    dev("0x02", "Woonkamer Dimmer", { actions: DIMMER_ACTIONS, area_id: "woonkamer", model: "324131092621", description: "Hue dimmer switch", battery_entity: "sensor.dimmer_battery" }),
    dev("0x03", "Woonkamer Tap Dial", { actions: ["button_1_press", "button_1_press_release", "button_1_hold", "button_2_press_release", "button_3_press_release", "button_4_press_release", "dial_rotate_left_step", "dial_rotate_right_step", "dial_rotate_left_slow", "dial_rotate_right_slow"], model: "8719514440937", description: "Hue Tap dial switch" }),
    dev("0x04", "Dimmer STYRBAR", { vendor: "IKEA", actions: ["on", "off", "brightness_move_up", "brightness_move_down", "brightness_stop", "arrow_left_click", "arrow_right_click", "arrow_left_hold", "arrow_right_hold"], model: "E2001", description: "STYRBAR remote control" }),
    dev("0x05", "Hal Bewegingssensor", { has_occupancy: true, occupancy_entity: "binary_sensor.hal_occ", illuminance_entity: "sensor.hal_lux", area_id: "hal", model: "9290012607", description: "Hue motion sensor" }),
  ],
  accessories: {
    "0x02": { type: "remote", enabled: true, target: { area_id: "woonkamer" }, mappings: { on_press_release: { do: "on" }, off_press_release: { do: "off" }, up_press_release: { do: "dim_up" }, down_press_release: { do: "dim_down" } } },
  },
};

let panel;
let push = () => {};
const log = [];
window.lumoMock = { hass, backend, log, push: (ev) => push(ev), update };
function update() { panel.hass = { ...hass }; }

hass.callService = async (domain, service, data, target) => {
  log.push({ domain, service, data, target });
  for (const id of [].concat(target.entity_id)) {
    const state = hass.states[id];
    if (domain !== "light" || !state || state.state === "unavailable") continue;
    const attrs = { ...state.attributes };
    if (service === "turn_off") hass.states[id] = { ...state, state: "off" };
    else {
      if (data.brightness_pct) attrs.brightness = Math.round(data.brightness_pct * 2.55);
      else if (attrs.brightness == null && !(attrs.supported_color_modes || []).includes("onoff")) attrs.brightness = 255;
      if (data.rgb_color) { attrs.rgb_color = data.rgb_color; attrs.color_mode = "rgb"; delete attrs.color_temp_kelvin; }
      if (data.color_temp_kelvin) { attrs.color_temp_kelvin = data.color_temp_kelvin; attrs.color_mode = "color_temp"; delete attrs.rgb_color; }
      hass.states[id] = { ...state, state: "on", attributes: attrs };
    }
  }
  update();
};
hass.callApi = async (method, path, body) => {
  log.push({ method, path, body });
  const sid = path.split("/").pop();
  const existing = Object.values(hass.states).find((s) => s.attributes.id === sid);
  if (method === "DELETE" && existing) { delete hass.states[existing.entity_id]; delete hass.entities[existing.entity_id]; }
  if (method === "POST" && !existing) addScene("scene." + body.name.toLowerCase().replace(/\W+/g, "_"), body.name, null, sid);
  setTimeout(update, 50);
  return { result: "ok" };
};
hass.callWS = async (msg) => {
  log.push(msg);
  switch (msg.type) {
    case "lumo/state": return JSON.parse(JSON.stringify(backend));
    case "lumo/permit_join": backend.bridge.permit_join = msg.seconds > 0; return null;
    case "lumo/accessory/save": backend.accessories[msg.ieee] = msg.config; return null;
    case "lumo/accessory/delete": delete backend.accessories[msg.ieee]; return null;
    case "lumo/device/setup": {
      const device = backend.devices.find((d) => d.ieee === msg.ieee);
      if (msg.name) device.name = msg.name;
      if ("area_id" in msg) device.area_id = msg.area_id;
      for (const id of device.lights) { hass.entities[id].area_id = device.area_id; hass.states[id].attributes.friendly_name = device.name; }
      setTimeout(update, 20);
      return device;
    }
    case "lumo/device/remove": backend.devices = backend.devices.filter((d) => d.ieee !== msg.ieee); return null;
    case "config/area_registry/create": {
      const id = msg.name.toLowerCase().replace(/\W+/g, "_");
      hass.areas[id] = { area_id: id, name: msg.name, icon: null, floor_id: null };
      setTimeout(update, 20);
      return hass.areas[id];
    }
    case "config/entity_registry/update": hass.entities[msg.entity_id].area_id = msg.area_id; setTimeout(update, 20); return {};
  }
  throw new Error("unknown command " + msg.type);
};
hass.connection = { subscribeMessage: async (callback) => { push = callback; return () => {}; } };

// Pretend a new bulb joins the network shortly after a search starts.
window.lumoMock.joinBulb = () => {
  const ieee = "0x99";
  push({ kind: "pairing", event: "device_joined", ieee, name: ieee });
  setTimeout(() => push({ kind: "pairing", event: "device_interview", ieee, status: "started" }), 600);
  setTimeout(() => {
    hass.states["light.0x99"] = { entity_id: "light.0x99", state: "on", attributes: { friendly_name: "0x99", brightness: 255, supported_color_modes: ["xy"] } };
    hass.entities["light.0x99"] = { entity_id: "light.0x99", area_id: null };
    backend.devices.push(dev(ieee, ieee, { has_light: true, lights: ["light.0x99"], vendor: "Philips", model: "LCA001", description: "Hue white and color ambiance E27" }));
    push({ kind: "pairing", event: "device_interview", ieee, status: "successful", supported: true, vendor: "Philips", model: "LCA001", description: "Hue white and color ambiance E27" });
    push({ kind: "changed" });
  }, 1500);
};

panel = document.createElement("lumo-panel");
panel.narrow = window.innerWidth < 700;
panel.hass = hass;
document.body.appendChild(panel);
window.addEventListener("resize", () => { panel.narrow = window.innerWidth < 700; });
panel.addEventListener("hass-more-info", (ev) => log.push({ moreInfo: ev.detail.entityId }));
