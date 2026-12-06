// Lumo panel: rooms, scenes, pairing and accessories for Zigbee2MQTT lights.
import { TEXTS, PRESETS, BEHAVIOURS, actionLabel, suggestMappings } from "./lumo-i18n.js";
import { STYLE } from "./lumo-style.js";

const SEARCH_SECONDS = 240;
const COLOR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww"];

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function kelvinToRgb(kelvin) {
  const t = Math.max(1000, Math.min(12000, kelvin)) / 100;
  const clamp = (v) => Math.round(Math.max(0, Math.min(255, v)));
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [clamp(r), clamp(g), clamp(b)];
}

/** The colour a light shows right now, softened by its brightness. */
function lightRgb(state) {
  const a = state.attributes;
  let rgb = a.rgb_color || (a.color_temp_kelvin ? kelvinToRgb(a.color_temp_kelvin) : [255, 197, 120]);
  const level = 0.5 + 0.5 * ((a.brightness ?? 255) / 255);
  return rgb.map((c) => Math.round(c * level));
}

const css = (rgb) => `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
const luminance = (rgb) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;

/** Update an existing DOM tree so it matches a freshly rendered one, keeping focus and sliders alive. */
function morph(from, to, active) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName || (from.dataset && from.dataset.key !== to.dataset.key)) {
    from.replaceWith(to);
    return;
  }
  if (from.nodeType === Node.TEXT_NODE) {
    if (from.data !== to.data) from.data = to.data;
    return;
  }
  if (from.nodeType !== Node.ELEMENT_NODE) return;
  for (const attr of [...from.attributes]) if (!to.hasAttribute(attr.name)) from.removeAttribute(attr.name);
  for (const attr of [...to.attributes]) if (from.getAttribute(attr.name) !== attr.value) from.setAttribute(attr.name, attr.value);
  if (from.hasAttribute("data-static")) return;
  const fromKids = [...from.childNodes];
  const toKids = [...to.childNodes];
  for (let i = 0; i < toKids.length; i++) {
    if (i < fromKids.length) morph(fromKids[i], toKids[i], active);
    else from.appendChild(toKids[i]);
  }
  for (let i = toKids.length; i < fromKids.length; i++) fromKids[i].remove();
  const busy = from === active || (from._holdUntil && from._holdUntil > Date.now());
  if (from.nodeName === "INPUT") {
    if (from.type === "checkbox") from.checked = to.hasAttribute("checked");
    else if (!busy && from.value !== (to.getAttribute("value") ?? "")) from.value = to.getAttribute("value") ?? "";
  } else if (from.nodeName === "SELECT" && !busy) {
    const selected = to.querySelector("option[selected]");
    if (selected && from.value !== selected.value) from.value = selected.value;
  }
}

class LumoPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._view = "home";
    this._roomId = null;
    this._data = null;
    this._modal = null;
    this._edit = null;
    this._toast = null;
    this._renderQueued = false;
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="app"><div class="menu" data-static></div><div id="root"></div></div>`;
    this._root = this.shadowRoot.getElementById("root");
    this.shadowRoot.addEventListener("click", (ev) => this._onClick(ev));
    this.shadowRoot.addEventListener("change", (ev) => this._onInput(ev, true));
    this.shadowRoot.addEventListener("input", (ev) => this._onInput(ev, false));
  }

  // ------------------------------------------------------------ Home Assistant

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._menuButton) this._menuButton.hass = hass;
    if (first) this._connect();
    this._queueRender();
  }

  set narrow(narrow) {
    this._narrow = narrow;
    if (this._menuButton) this._menuButton.narrow = narrow;
    this.toggleAttribute("narrow", !!narrow);
  }

  connectedCallback() {
    if (!this._menuButton) {
      this._menuButton = document.createElement("ha-menu-button");
      this._menuButton.hass = this._hass;
      this._menuButton.narrow = this._narrow;
      this.shadowRoot.querySelector(".menu").appendChild(this._menuButton);
    }
    this._ticker = setInterval(() => {
      if (this._modal?.type === "add" && this._modal.step === "search") this._queueRender();
    }, 1000);
  }

  disconnectedCallback() {
    clearInterval(this._ticker);
    if (this._modal?.type === "add" && this._modal.until > Date.now()) this._ws({ type: "lumo/permit_join", seconds: 0 }).catch(() => {});
    if (this._unsub) this._unsub.then((unsub) => unsub()).catch(() => {});
    this._unsub = null;
    this._hass = null;
  }

  async _connect() {
    try {
      this._unsub = this._hass.connection.subscribeMessage((ev) => this._onPush(ev), { type: "lumo/subscribe" });
      await this._unsub;
      await this._refresh();
    } catch (err) {
      this._loadError = true;
      this._queueRender();
    }
  }

  async _refresh() {
    try {
      this._data = await this._hass.callWS({ type: "lumo/state" });
      this._loadError = false;
    } catch (err) {
      this._loadError = true;
    }
    this._queueRender();
  }

  _ws(msg) {
    return this._hass.callWS(msg);
  }

  _onPush(ev) {
    if (ev.kind === "changed") {
      clearTimeout(this._refreshTimer);
      this._refreshTimer = setTimeout(() => this._refresh(), 150);
    } else if (ev.kind === "action") {
      if (this._edit && this._edit.ieee === ev.ieee) {
        this._edit.pressed = ev.action;
        clearTimeout(this._pressTimer);
        this._pressTimer = setTimeout(() => { if (this._edit) { this._edit.pressed = null; this._queueRender(); } }, 2500);
        this._queueRender();
      }
    } else if (ev.kind === "pairing" && this._modal?.type === "add" && ev.ieee) {
      const found = this._modal.found;
      const item = found[ev.ieee] || (found[ev.ieee] = { ieee: ev.ieee, status: "joined" });
      if (ev.event === "device_leave") delete found[ev.ieee];
      else if (item.status !== "done") {
        if (ev.event === "device_joined") item.status = "joined";
        if (ev.event === "device_interview") {
          item.status = { started: "interviewing", successful: ev.supported === false ? "unsupported" : "ready", failed: "failed" }[ev.status] || item.status;
          item.model = ev.model || item.model;
          item.vendor = ev.vendor || item.vendor;
          item.description = ev.description || item.description;
        }
      }
      this._queueRender();
    }
  }

  // ------------------------------------------------------------------- helpers

  get _lang() {
    const lang = (this._hass?.locale?.language || this._hass?.language || "en").split("-")[0];
    return TEXTS[lang] ? lang : "en";
  }

  _t(key, vars) {
    let text = TEXTS[this._lang][key] ?? TEXTS.en[key] ?? key;
    for (const [name, value] of Object.entries(vars || {})) text = text.replace(`{${name}}`, value);
    return text;
  }

  get _admin() {
    return !!this._hass?.user?.is_admin;
  }

  _areaOf(entry) {
    return entry.area_id || this._hass.devices?.[entry.device_id]?.area_id || null;
  }

  _entitiesIn(areaId, domain) {
    const hass = this._hass;
    return Object.values(hass.entities || {})
      .filter((e) => e.entity_id.startsWith(domain + ".") && !e.hidden && !e.entity_category && hass.states[e.entity_id] && this._areaOf(e) === areaId)
      .map((e) => e.entity_id)
      .sort((a, b) => this._name(a).localeCompare(this._name(b)));
  }

  _name(entityId) {
    return this._hass.states[entityId]?.attributes.friendly_name || entityId;
  }

  _isGroup(entityId) {
    return Array.isArray(this._hass.states[entityId]?.attributes.entity_id);
  }

  _areas() {
    return Object.values(this._hass.areas || {}).sort((a, b) => a.name.localeCompare(b.name));
  }

  _room(areaId) {
    const area = this._hass.areas?.[areaId];
    if (!area) return null;
    const all = this._entitiesIn(areaId, "light");
    const lights = all.filter((id) => !this._isGroup(id));
    const groups = all.filter((id) => this._isGroup(id));
    const onStates = lights.map((id) => this._hass.states[id]).filter((s) => s.state === "on");
    const withBri = onStates.filter((s) => s.attributes.brightness != null);
    return {
      id: areaId, area, all, lights, groups, onStates,
      scenes: this._entitiesIn(areaId, "scene"),
      brightness: withBri.length ? Math.round(withBri.reduce((sum, s) => sum + s.attributes.brightness, 0) / withBri.length / 2.55) : null,
    };
  }

  _rooms() {
    return this._areas().map((a) => this._room(a.area_id)).filter((r) => r.all.length);
  }

  _gradient(onStates) {
    if (!onStates.length) return null;
    const colors = onStates.slice(0, 5).map(lightRgb);
    const avg = [0, 1, 2].map((i) => colors.reduce((s, c) => s + c[i], 0) / colors.length);
    const stops = colors.length === 1 ? [colors[0], colors[0].map((c) => Math.round(c * 0.78))] : colors;
    return { bg: `linear-gradient(120deg, ${stops.map(css).join(", ")})`, fg: luminance(avg) > 0.62 ? "#1c1c1e" : "#ffffff" };
  }

  _dev(ieee) {
    return this._data?.devices.find((d) => d.ieee === ieee);
  }

  _kind(dev) {
    if (!dev) return "other";
    if (dev.has_light) return "light";
    if (dev.actions.length) return "remote";
    if (dev.has_occupancy) return "motion";
    return "other";
  }

  _accessories() {
    return (this._data?.devices || [])
      .filter((d) => d.actions.length || d.has_occupancy)
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }

  _accIcon(dev) {
    if (!dev.actions.length) return "mdi:motion-sensor";
    if (dev.has_light) return "mdi:light-switch";
    if (dev.actions.some((a) => a.startsWith("dial_"))) return "mdi:knob";
    return "mdi:remote";
  }

  _notify(message) {
    this._toast = message;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { this._toast = null; this._queueRender(); }, 3500);
    this._queueRender();
  }

  _fail(err) {
    this._notify(this._t("error", { e: err?.message || err?.body?.message || String(err) }));
  }

  _navigate(path) {
    history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true }));
  }

  _moreInfo(entityId) {
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  _light(service, entityIds, data = {}) {
    if (!entityIds.length) return Promise.resolve();
    return this._hass.callService("light", service, data, { entity_id: entityIds }).catch((err) => this._fail(err));
  }

  // -------------------------------------------------------------------- render

  _queueRender() {
    if (this._renderQueued) return;
    this._renderQueued = true;
    const run = () => {
      if (!this._renderQueued) return;
      this._renderQueued = false;
      if (this._hass) this._render();
    };
    requestAnimationFrame(run);
    setTimeout(run, 60); // animation frames pause while the tab is in the background
  }

  _render() {
    const next = document.createElement("div");
    next.id = "root";
    next.innerHTML = this._html();
    morph(this._root, next, this.shadowRoot.activeElement);
  }

  _html() {
    if (this._loadError) return `<div class="empty"><ha-icon icon="mdi:lan-disconnect"></ha-icon><p>${esc(this._t("not_loaded"))}</p></div>`;
    if (!this._data) return `<div class="empty"><p>${esc(this._t("loading"))}</p></div>`;
    const body = { home: () => this._homeHtml(), room: () => this._roomHtml(), accessories: () => this._accessoriesHtml(),
      accessory: () => this._accessoryHtml(), settings: () => this._settingsHtml() }[this._view]();
    const tab = (id, icon) => `<button class="tab ${this._view === id || (id === "home" && this._view === "room") || (id === "accessories" && this._view === "accessory") ? "active" : ""}" data-act="tab" data-id="${id}"><ha-icon icon="${icon}"></ha-icon><span>${esc(this._t(id))}</span></button>`;
    return `<div class="view" data-key="${this._view}">${body}</div>
      <nav class="tabs">${tab("home", "mdi:home-variant")}${tab("accessories", "mdi:remote")}${tab("settings", "mdi:cog")}</nav>
      ${this._modal ? this._modalHtml() : ""}
      ${this._toast ? `<div class="toast">${esc(this._toast)}</div>` : ""}`;
  }

  _header(title, { back, action, sub } = {}) {
    return `<header class="${back ? "has-back" : ""}">
      ${back ? `<button class="icon" data-act="${back}" aria-label="${esc(this._t("back"))}"><ha-icon icon="mdi:arrow-left"></ha-icon></button>` : ""}
      <div class="title"><h1>${esc(title)}</h1>${sub ? `<small>${esc(sub)}</small>` : ""}</div>
      ${action || ""}</header>`;
  }

  _switch(name, checked, attrs = "") {
    return `<label class="switch" data-stop><input type="checkbox" data-in="${name}" ${attrs} ${checked ? "checked" : ""}><span></span></label>`;
  }

  _slider(name, value, attrs = "") {
    return `<input type="range" class="slider" data-stop min="1" max="100" value="${value}" style="--v:${value}%" data-in="${name}" ${attrs}>`;
  }

  _select(name, options, current, attrs = "") {
    return `<select data-in="${name}" ${attrs}>${options.map(([value, label]) => `<option value="${esc(value)}" ${String(value) === String(current ?? "") ? "selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
  }

  // ---------------------------------------------------------------------- home

  _homeHtml() {
    const rooms = this._rooms();
    const add = this._admin ? `<button class="icon accent" data-act="add-menu" aria-label="${esc(this._t("add"))}"><ha-icon icon="mdi:plus"></ha-icon></button>` : "";
    if (!rooms.length) {
      return `${this._header(this._t("home"), { action: add })}<div class="empty"><ha-icon icon="mdi:lightbulb-on-outline"></ha-icon><h2>${esc(this._t("rooms_empty_title"))}</h2><p>${esc(this._t("rooms_empty"))}</p>
        ${this._admin ? `<button class="btn primary" data-act="add-start" data-kind="light">${esc(this._t("add_light"))}</button>` : ""}</div>`;
    }
    const floors = Object.values(this._hass.floors || {}).sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name));
    const sections = [];
    for (const floor of floors) {
      const list = rooms.filter((r) => r.area.floor_id === floor.floor_id);
      if (list.length) sections.push([floor.name, list]);
    }
    const rest = rooms.filter((r) => !r.area.floor_id || !this._hass.floors?.[r.area.floor_id]);
    if (rest.length) sections.push([sections.length ? this._t("other_floor") : "", rest]);
    return `${this._header(this._t("home"), { action: add })}${sections
      .map(([name, list]) => `${name ? `<h3 class="section">${esc(name)}</h3>` : ""}<div class="grid">${list.map((r) => this._roomCard(r)).join("")}</div>`)
      .join("")}`;
  }

  _roomCard(room) {
    const g = this._gradient(room.onStates);
    const on = room.onStates.length > 0;
    const anyAvailable = room.all.some((id) => this._hass.states[id].state !== "unavailable");
    const status = !anyAvailable ? this._t("unavailable") : on ? this._t("lights_on", { n: room.onStates.length }) : this._t("all_off");
    return `<div class="card room ${on ? "on" : ""}" data-key="${esc(room.id)}" data-act="open-room" data-id="${esc(room.id)}" ${g ? `style="--bg:${g.bg};--fg:${g.fg}"` : ""}>
      <div class="row"><div class="bubble"><ha-icon icon="${esc(room.area.icon || "mdi:sofa-outline")}"></ha-icon></div>
        <div class="grow"><b>${esc(room.area.name)}</b><small>${esc(status)}</small></div>
        ${this._switch("room-toggle", on, `data-id="${esc(room.id)}" aria-label="${esc(room.area.name)}"`)}</div>
      ${on && room.brightness != null ? this._slider("room-bri", room.brightness, `data-id="${esc(room.id)}" aria-label="${esc(this._t("brightness"))}"`) : ""}
    </div>`;
  }

  // ---------------------------------------------------------------------- room

  _roomHtml() {
    const room = this._room(this._roomId);
    if (!room) { this._view = "home"; return this._homeHtml(); }
    const g = this._gradient(room.onStates);
    const on = room.onStates.length > 0;
    const accessories = this._accessories().filter((d) => this._data.accessories[d.ieee]?.target?.area_id === room.id || d.area_id === room.id);
    const sceneChip = (id) => `<button class="chip" data-key="${esc(id)}" data-act="scene-on" data-id="${esc(id)}"><ha-icon icon="${esc(this._hass.states[id].attributes.icon || "mdi:palette")}"></ha-icon><span>${esc(this._name(id))}</span>${this._admin ? `<span class="chip-more" data-act="scene-menu" data-id="${esc(id)}"><ha-icon icon="mdi:dots-vertical"></ha-icon></span>` : ""}</button>`;
    return `${this._header(room.area.name, { back: "go-home", sub: on ? this._t("lights_on", { n: room.onStates.length }) : this._t("all_off") })}
      <div class="card room hero ${on ? "on" : ""}" ${g ? `style="--bg:${g.bg};--fg:${g.fg}"` : ""}>
        <div class="row"><div class="bubble"><ha-icon icon="${esc(room.area.icon || "mdi:sofa-outline")}"></ha-icon></div>
          <div class="grow"><b>${esc(room.area.name)}</b><small>${esc(this._t("acc_lights_n", { n: room.lights.length || room.all.length }))}</small></div>
          ${this._switch("room-toggle", on, `data-id="${esc(room.id)}"`)}</div>
        ${on && room.brightness != null ? this._slider("room-bri", room.brightness, `data-id="${esc(room.id)}"`) : ""}
      </div>
      <h3 class="section">${esc(this._t("scenes"))}</h3>
      <div class="chips">${room.scenes.map(sceneChip).join("")}
        ${this._admin ? `<button class="chip ghost" data-act="scene-new"><ha-icon icon="mdi:plus"></ha-icon><span>${esc(this._t("new_scene"))}</span></button>` : ""}</div>
      ${room.lights.length ? `<h3 class="section">${esc(this._t("lights"))}</h3><div class="grid">${room.lights.map((id) => this._lightCard(id)).join("")}</div>` : ""}
      ${room.groups.length ? `<h3 class="section">${esc(this._t("groups"))}</h3><div class="grid">${room.groups.map((id) => this._lightCard(id)).join("")}</div>` : ""}
      ${accessories.length ? `<h3 class="section">${esc(this._t("room_accessories"))}</h3><div class="list">${accessories.map((d) => this._accRow(d)).join("")}</div>` : ""}`;
  }

  _lightCard(id) {
    const state = this._hass.states[id];
    const on = state.state === "on";
    const off = state.state === "unavailable";
    const rgb = on ? lightRgb(state) : null;
    const style = rgb ? `style="--bg:${css(rgb)};--fg:${luminance(rgb) > 0.62 ? "#1c1c1e" : "#ffffff"}"` : "";
    const bri = state.attributes.brightness != null ? Math.max(1, Math.round(state.attributes.brightness / 2.55)) : null;
    const icon = state.attributes.icon || (this._isGroup(id) ? "mdi:lightbulb-group" : "mdi:lightbulb");
    return `<div class="card light ${on ? "on" : ""} ${off ? "dead" : ""}" data-key="${esc(id)}" data-act="more-info" data-id="${esc(id)}" ${style}>
      <div class="row"><div class="bubble"><ha-icon icon="${esc(icon)}"></ha-icon></div>
        <div class="grow"><b>${esc(this._name(id))}</b><small>${esc(off ? this._t("unavailable") : on ? (bri != null ? bri + "%" : "") : this._t("all_off"))}</small></div>
        ${off ? "" : this._switch("light-toggle", on, `data-id="${esc(id)}" aria-label="${esc(this._name(id))}"`)}</div>
      ${on && bri != null ? this._slider("light-bri", bri, `data-id="${esc(id)}"`) : ""}
    </div>`;
  }

  // --------------------------------------------------------------- accessories

  _accRow(dev) {
    const cfg = this._data.accessories[dev.ieee];
    let status = this._t("acc_not_set");
    if (cfg) {
      const target = cfg.target || {};
      const where = target.entity_ids?.length ? this._t("acc_lights_n", { n: target.entity_ids.length }) : this._hass.areas?.[target.area_id]?.name || "…";
      status = cfg.enabled === false ? this._t("acc_off") : this._t("acc_controls", { room: where });
    }
    const battery = dev.battery_entity && this._hass.states[dev.battery_entity];
    const level = battery && !isNaN(parseFloat(battery.state)) ? Math.round(parseFloat(battery.state)) : null;
    return `<button class="item" data-key="${esc(dev.ieee)}" data-act="open-acc" data-id="${esc(dev.ieee)}">
      <div class="bubble ${cfg && cfg.enabled !== false ? "accent" : ""}"><ha-icon icon="${this._accIcon(dev)}"></ha-icon></div>
      <div class="grow"><b>${esc(dev.name)}</b><small>${esc(status)}${level != null ? ` · ${esc(this._t("battery", { n: level }))}` : ""}</small></div>
      <ha-icon class="chev" icon="mdi:chevron-right"></ha-icon></button>`;
  }

  _accessoriesHtml() {
    const list = this._accessories();
    const add = this._admin ? `<button class="icon accent" data-act="add-start" data-kind="accessory" aria-label="${esc(this._t("add_accessory"))}"><ha-icon icon="mdi:plus"></ha-icon></button>` : "";
    if (!list.length) {
      return `${this._header(this._t("accessories"), { action: add })}<div class="empty"><ha-icon icon="mdi:remote"></ha-icon><h2>${esc(this._t("acc_empty_title"))}</h2><p>${esc(this._t("acc_empty"))}</p>
        ${this._admin ? `<button class="btn primary" data-act="add-start" data-kind="accessory">${esc(this._t("add_accessory"))}</button>` : ""}</div>`;
    }
    return `${this._header(this._t("accessories"), { action: add })}<div class="list">${list.map((d) => this._accRow(d)).join("")}</div>`;
  }

  _openAccessory(ieee) {
    const dev = this._dev(ieee);
    if (!dev) return;
    const stored = this._data.accessories[ieee];
    const kind = dev.actions.length ? "remote" : "motion";
    const areaId = dev.area_id && this._entitiesIn(dev.area_id, "light").length ? dev.area_id : this._rooms()[0]?.id || null;
    let cfg;
    if (stored) cfg = JSON.parse(JSON.stringify(stored));
    else if (kind === "remote") cfg = { type: "remote", enabled: true, target: { area_id: areaId }, mappings: suggestMappings(dev.actions) };
    else cfg = { type: "motion", enabled: true, target: { area_id: areaId }, day: { scene: null, brightness: 100 }, night: { enabled: false, start: "23:00", end: "06:30", scene: null, brightness: 15 }, off_after: 5, only_dark: false, lux_below: null, always_off: false };
    if (cfg.type === "motion") {
      cfg.day = { scene: null, brightness: 100, ...(cfg.day || {}) };
      cfg.night = { enabled: false, start: "23:00", end: "06:30", scene: null, brightness: 15, ...(cfg.night || {}) };
    }
    this._edit = { ieee, cfg, isNew: !stored, dirty: !stored, showAll: false, pressed: null, pick: !!cfg.target?.entity_ids?.length };
    this._view = "accessory";
  }

  _accessoryHtml() {
    const edit = this._edit;
    const dev = edit && this._dev(edit.ieee);
    if (!dev) { this._view = "accessories"; return this._accessoriesHtml(); }
    const cfg = edit.cfg;
    const dis = this._admin ? "" : "disabled";
    const rooms = this._rooms();
    const areaId = cfg.target.area_id || null;
    const roomLights = areaId ? this._entitiesIn(areaId, "light") : [];
    const scenes = areaId ? this._entitiesIn(areaId, "scene") : [];
    const sceneOptions = (empty) => [["", empty], ...scenes.map((id) => [id, this._name(id)])];
    const targetCard = `<h3 class="section">${esc(this._t("controls"))}</h3><div class="card form">
        <label class="field"><span>${esc(this._t("room"))}</span>${this._select("acc-area", [["", this._t("choose")], ...rooms.map((r) => [r.id, r.area.name])], areaId, dis)}</label>
        ${areaId ? `<label class="field inline"><span>${esc(this._t("pick_lights"))}</span>${this._switch("acc-pick", edit.pick, dis)}</label>` : ""}
        ${edit.pick ? `<div class="checks">${roomLights.map((id) => `<label><input type="checkbox" data-in="acc-light" data-id="${esc(id)}" ${dis} ${(cfg.target.entity_ids || []).includes(id) ? "checked" : ""}><span>${esc(this._name(id))}</span></label>`).join("")}</div>` : ""}
      </div>`;
    let body;
    if (cfg.type === "remote") {
      const mapped = dev.actions.filter((a) => cfg.mappings[a] && cfg.mappings[a].do !== "none");
      const suggested = Object.keys(suggestMappings(dev.actions));
      const shortList = dev.actions.filter((a) => mapped.includes(a) || suggested.includes(a) || a === edit.pressed);
      const shown = edit.showAll || !shortList.length ? dev.actions : shortList;
      const runOptions = [["", this._t("choose")], ...Object.keys(this._hass.states).filter((id) => /^(script|automation|scene)\./.test(id)).sort().map((id) => [id, this._name(id)])];
      const rowFor = (action) => {
        const map = cfg.mappings[action] || { do: "none" };
        return `<div class="map ${edit.pressed === action ? "pressed" : ""}" data-key="${esc(action)}">
          <div class="grow"><b>${esc(actionLabel(action, this._lang))}</b><small><code>${esc(action)}</code></small></div>
          <div class="map-sel">${this._select("map-do", BEHAVIOURS.map((b) => [b, this._t("b_" + b)]), map.do, `data-id="${esc(action)}" ${dis}`)}
          ${map.do === "scene" ? this._select("map-scene", sceneOptions(this._t("choose")), map.scene, `data-id="${esc(action)}" ${dis}`) : ""}
          ${map.do === "run" ? this._select("map-run", runOptions, map.entity_id, `data-id="${esc(action)}" ${dis}`) : ""}</div></div>`;
      };
      body = `${targetCard}<h3 class="section">${esc(this._t("buttons"))}</h3><p class="hint"><ha-icon icon="mdi:gesture-tap"></ha-icon>${esc(this._t("buttons_hint"))}</p>
        <div class="card maps">${shown.map(rowFor).join("")}</div>
        <div class="actions left">${dev.actions.length > shortList.length && shortList.length ? `<button class="btn" data-act="acc-show-all">${esc(edit.showAll ? this._t("show_less") : this._t("show_all", { n: dev.actions.length }))}</button>` : ""}
        ${this._admin ? `<button class="btn" data-act="acc-defaults">${esc(this._t("smart_defaults"))}</button>` : ""}</div>`;
    } else {
      const slot = (key, slotCfg) => `<label class="field"><span>${esc(this._t("use_scene"))}</span>${this._select(`mo-${key}-scene`, sceneOptions(this._t("no_scene")), slotCfg.scene, dis)}</label>
        ${slotCfg.scene ? "" : `<label class="field"><span>${esc(this._t("brightness"))} · ${slotCfg.brightness}%</span>${this._slider(`mo-${key}-bri`, slotCfg.brightness, dis)}</label>`}`;
      const offOptions = [[0, this._t("never")], ...[1, 2, 3, 5, 10, 15, 30, 60].map((n) => [n, this._t("minutes", { n })])];
      body = `${targetCard}<h3 class="section">${esc(this._t("on_motion"))}</h3><div class="card form">${slot("day", cfg.day)}
          <label class="field inline"><span>${esc(this._t("only_dark"))}</span>${this._switch("mo-dark", cfg.only_dark, dis)}</label>
          ${cfg.only_dark && dev.illuminance_entity ? `<label class="field"><span>${esc(this._t("lux_below"))}</span><input type="number" min="0" placeholder="${esc(this._t("lux_auto"))}" data-in="mo-lux" value="${cfg.lux_below ?? ""}" ${dis}></label>` : ""}
        </div>
        <h3 class="section">${esc(this._t("night"))}</h3><div class="card form">
          <label class="field inline"><span>${esc(this._t("night"))}</span>${this._switch("mo-night", cfg.night.enabled, dis)}</label>
          ${cfg.night.enabled ? `<div class="two"><label class="field"><span>${esc(this._t("night_from"))}</span><input type="time" data-in="mo-night-start" value="${esc(cfg.night.start)}" ${dis}></label>
            <label class="field"><span>${esc(this._t("night_to"))}</span><input type="time" data-in="mo-night-end" value="${esc(cfg.night.end)}" ${dis}></label></div>${slot("night", cfg.night)}` : ""}
        </div>
        <h3 class="section">${esc(this._t("after_motion"))}</h3><div class="card form">
          <label class="field"><span>${esc(this._t("off_after"))}</span>${this._select("mo-off", offOptions, cfg.off_after, dis)}</label>
          ${Number(cfg.off_after) > 0 ? `<label class="field inline"><span>${esc(this._t("always_off"))}</span>${this._switch("mo-always", cfg.always_off, dis)}</label>` : ""}
        </div>`;
    }
    const model = [dev.vendor, dev.description || dev.model].filter(Boolean).join(" · ");
    const save = this._admin ? `<button class="btn primary" data-act="acc-save" ${edit.dirty && cfg.target.area_id ? "" : "disabled"}>${esc(this._t("save"))}</button>` : "";
    return `${this._header(dev.name, { back: "go-accessories", sub: model, action: save })}
      <div class="card form"><label class="field inline"><span>${esc(this._t("acc_enabled"))}</span>${this._switch("acc-enabled", cfg.enabled !== false, dis)}</label></div>
      ${body}
      ${edit.isNew ? `<p class="hint"><ha-icon icon="mdi:information-outline"></ha-icon>${esc(this._t("existing_automation_hint"))}</p>` : ""}
      ${this._admin ? (edit.isNew ? "" : `<div class="actions left"><button class="btn danger" data-act="acc-reset">${esc(this._t("reset_acc"))}</button></div>`) : `<p class="hint">${esc(this._t("admin_only"))}</p>`}`;
  }

  // ------------------------------------------------------------------ settings

  _settingsHtml() {
    const bridge = this._data.bridge;
    const devices = [...this._data.devices].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    const icon = (d) => ({ light: "mdi:lightbulb", remote: this._accIcon(d), motion: "mdi:motion-sensor", other: "mdi:zigbee" }[this._kind(d)]);
    return `${this._header(this._t("settings"))}
      <div class="card"><div class="row"><div class="bubble ${bridge.online ? "ok" : "bad"}"><ha-icon icon="mdi:zigbee"></ha-icon></div>
        <div class="grow"><b>${esc(this._t("bridge"))}</b><small>${esc(bridge.online ? this._t("bridge_online") : this._t("bridge_offline"))}${bridge.version ? ` · ${esc(this._t("bridge_version", { v: bridge.version }))}` : ""} · ${esc(this._t("base_topic"))}: ${esc(bridge.base_topic)}</small></div></div></div>
      <div class="list"><button class="item" data-act="nav" data-path="/config/areas"><div class="bubble"><ha-icon icon="mdi:floor-plan"></ha-icon></div><div class="grow"><b>${esc(this._t("manage_areas"))}</b></div><ha-icon class="chev" icon="mdi:open-in-new"></ha-icon></button></div>
      <h3 class="section">${esc(this._t("all_devices"))} (${devices.length})</h3>
      <div class="list">${devices.map((d) => `<button class="item" data-key="${esc(d.ieee)}" data-act="device-edit" data-id="${esc(d.ieee)}"><div class="bubble"><ha-icon icon="${icon(d)}"></ha-icon></div>
        <div class="grow"><b>${esc(d.name)}</b><small>${esc([this._hass.areas?.[d.area_id]?.name || this._t("no_room"), d.vendor, d.model].filter(Boolean).join(" · "))}</small></div><ha-icon class="chev" icon="mdi:chevron-right"></ha-icon></button>`).join("")}</div>
      <p class="hint center">Lumo ${esc(this._data.version)}</p>`;
  }

  // -------------------------------------------------------------------- modals

  _modalHtml() {
    const m = this._modal;
    const inner = { "add-menu": () => this._addMenuHtml(), add: () => this._addHtml(), scene: () => this._sceneHtml(), "scene-menu": () => this._sceneMenuHtml(),
      device: () => this._deviceHtml(), room: () => this._newRoomHtml() }[m.type]();
    return `<div class="backdrop" data-act="modal-bg"><div class="sheet" data-key="${m.type}-${m.step || ""}" role="dialog" aria-modal="true">${inner}</div></div>`;
  }

  _sheetHead(title, sub) {
    return `<div class="sheet-head"><div class="grow"><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</div><button class="icon" data-act="modal-close" aria-label="${esc(this._t("close"))}"><ha-icon icon="mdi:close"></ha-icon></button></div>`;
  }

  _addMenuHtml() {
    const item = (act, kind, icon, title, sub) => `<button class="item" data-act="${act}" data-kind="${kind}"><div class="bubble accent"><ha-icon icon="${icon}"></ha-icon></div><div class="grow"><b>${esc(this._t(title))}</b><small>${esc(this._t(sub))}</small></div><ha-icon class="chev" icon="mdi:chevron-right"></ha-icon></button>`;
    return `${this._sheetHead(this._t("add"))}<div class="list flat">${item("add-start", "light", "mdi:lightbulb-on", "add_light", "add_light_sub")}${item("add-start", "accessory", "mdi:remote", "add_accessory", "add_accessory_sub")}${item("room-new", "", "mdi:floor-plan", "add_room", "add_room_sub")}</div>`;
  }

  _areaField(name, current) {
    return `<label class="field"><span>${esc(this._t("room"))}</span>${this._select(name, [["", this._t("no_room")], ...this._areas().map((a) => [a.area_id, a.name]), ["__new", this._t("new_room")]], current)}</label>
      ${current === "__new" ? `<label class="field"><span>${esc(this._t("new_room_name"))}</span><input type="text" data-in="${name}-new" value="${esc(this._modal.newArea || "")}" maxlength="60"></label>` : ""}`;
  }

  _addHtml() {
    const m = this._modal;
    const title = this._t(m.kind === "light" ? "search_title_light" : "search_title_accessory");
    if (m.step === "intro") {
      return `${this._sheetHead(title)}<div class="tip"><ha-icon icon="${m.kind === "light" ? "mdi:lightbulb-on-outline" : "mdi:gesture-tap-hold"}"></ha-icon><p>${esc(this._t(m.kind === "light" ? "tip_light" : "tip_accessory"))}</p></div>
        <div class="actions"><button class="btn primary" data-act="add-search">${esc(this._t("start_search"))}</button></div>`;
    }
    if (m.step === "setup") {
      const dev = this._dev(m.current);
      const kind = this._kind(dev);
      return `${this._sheetHead(this._t("setup_title"), [m.found[m.current]?.vendor, m.found[m.current]?.description].filter(Boolean).join(" · "))}
        <div class="form"><label class="field"><span>${esc(this._t("name"))}</span><input type="text" data-in="setup-name" value="${esc(m.name)}" maxlength="80"></label>
        ${this._areaField("setup-area", m.area)}
        ${kind === "light" && dev?.lights.length ? `<button class="btn" data-act="setup-flash"><ha-icon icon="mdi:lightbulb-flash"></ha-icon>${esc(this._t("flash"))}</button>` : ""}</div>
        <div class="actions"><button class="btn" data-act="setup-back">${esc(this._t("back"))}</button><button class="btn primary" data-act="setup-save" ${m.busy || !m.name.trim() ? "disabled" : ""}>${esc(this._t("save"))}</button></div>`;
    }
    const left = Math.max(0, Math.round((m.until - Date.now()) / 1000));
    const found = Object.values(m.found);
    const row = (f) => {
      const dev = this._dev(f.ieee);
      const kind = this._kind(dev);
      const icon = { light: "mdi:lightbulb", remote: "mdi:remote", motion: "mdi:motion-sensor", other: "mdi:zigbee" }[kind];
      const canConfigure = f.status === "done" && dev && (dev.actions.length || dev.has_occupancy);
      return `<div class="item static" data-key="${esc(f.ieee)}"><div class="bubble ${f.status === "done" ? "ok" : f.status === "failed" || f.status === "unsupported" ? "bad" : "accent"}"><ha-icon icon="${f.status === "done" ? "mdi:check" : icon}"></ha-icon></div>
        <div class="grow"><b>${esc(f.status === "done" ? dev?.name || f.name : f.description || f.model || dev?.description || this._t("kind_" + kind))}</b><small>${esc(this._t("st_" + f.status))}</small></div>
        ${f.status === "ready" ? `<button class="btn primary small" data-act="setup-open" data-id="${esc(f.ieee)}">${esc(this._t("set_up"))}</button>` : ""}
        ${canConfigure ? `<button class="btn small" data-act="setup-configure" data-id="${esc(f.ieee)}">${esc(this._t("configure_now"))}</button>` : ""}
        ${f.status === "joined" || f.status === "interviewing" ? `<span class="spinner"></span>` : ""}</div>`;
    };
    return `${this._sheetHead(title, left > 0 ? this._t("searching", { s: left }) : this._t("search_done"))}
      <div class="radar ${left > 0 ? "live" : ""}"><span></span><span></span><span></span><ha-icon icon="${m.kind === "light" ? "mdi:lightbulb-on" : "mdi:remote"}"></ha-icon></div>
      ${found.length ? `<div class="list flat">${found.map(row).join("")}</div>` : `<p class="hint center">${esc(this._t(left > 0 ? (m.kind === "light" ? "tip_light" : "tip_accessory") : "found_none"))}</p>`}
      <div class="actions">${left > 0 ? "" : `<button class="btn" data-act="add-search">${esc(this._t("search_again"))}</button>`}<button class="btn primary" data-act="modal-close">${esc(this._t("done"))}</button></div>`;
  }

  _sceneHtml() {
    const m = this._modal;
    const tile = (key, label, style, icon) => `<button class="mood ${m.preset === key ? "active" : ""}" data-act="scene-preset" data-id="${key}"><span class="swatch" style="${style}">${icon ? `<ha-icon icon="${icon}"></ha-icon>` : ""}</span><span>${esc(label)}</span></button>`;
    const presetStyle = (p) => `background:${p.colors ? `linear-gradient(135deg, ${p.colors.map(css).join(", ")})` : css(kelvinToRgb(p.kelvin))};opacity:${0.55 + 0.45 * (p.bri / 100)}`;
    return `${this._sheetHead(this._t("scene_gallery"), this._t("scene_gallery_sub"))}
      <div class="moods">${tile("current", this._t("scene_current"), "background:var(--lumo-soft)", "mdi:camera-iris")}${PRESETS.map((p) => tile(p.key, p[this._lang] || p.en, presetStyle(p))).join("")}</div>
      <div class="form"><label class="field"><span>${esc(this._t("scene_name"))}</span><input type="text" data-in="scene-name" value="${esc(m.name)}" maxlength="60"></label></div>
      <div class="actions"><button class="btn" data-act="modal-close">${esc(this._t("close"))}</button><button class="btn primary" data-act="scene-save" ${m.busy || !m.name.trim() ? "disabled" : ""}>${esc(this._t("save_scene"))}</button></div>`;
  }

  _sceneMenuHtml() {
    const id = this._modal.id;
    const editable = !!this._hass.states[id]?.attributes.id;
    return `${this._sheetHead(this._name(id))}${editable ? `<div class="list flat">
        <button class="item" data-act="scene-update"><div class="bubble accent"><ha-icon icon="mdi:content-save-outline"></ha-icon></div><div class="grow"><b>${esc(this._t("scene_update"))}</b></div></button>
        <button class="item" data-act="scene-delete"><div class="bubble bad"><ha-icon icon="mdi:trash-can-outline"></ha-icon></div><div class="grow"><b>${esc(this._t("scene_delete"))}</b></div></button></div>` : `<p class="hint">${esc(this._t("scene_not_editable"))}</p>`}
      <div class="list flat"><button class="item" data-act="more-info" data-id="${esc(id)}"><div class="bubble"><ha-icon icon="mdi:home-assistant"></ha-icon></div><div class="grow"><b>${esc(this._t("open_ha_device"))}</b></div></button></div>`;
  }

  _deviceHtml() {
    const m = this._modal;
    const dev = this._dev(m.ieee);
    if (!dev) return this._sheetHead(this._t("removed"));
    if (m.confirm) {
      return `${this._sheetHead(this._t("remove"))}<p class="hint">${esc(this._t("remove_confirm", { name: dev.name }))}</p>
        <div class="actions"><button class="btn" data-act="device-remove-cancel">${esc(this._t("cancel"))}</button><button class="btn danger" data-act="device-remove" ${m.busy ? "disabled" : ""}>${esc(this._t("remove"))}</button></div>`;
    }
    return `${this._sheetHead(this._t("edit_device"), [dev.vendor, dev.description || dev.model].filter(Boolean).join(" · "))}
      <div class="form"><label class="field"><span>${esc(this._t("name"))}</span><input type="text" data-in="device-name" value="${esc(m.name)}" maxlength="80" ${this._admin ? "" : "disabled"}></label>
      ${this._areaField("device-area", m.area)}
      ${dev.ha_device_id ? `<button class="btn" data-act="nav" data-path="/config/devices/device/${esc(dev.ha_device_id)}"><ha-icon icon="mdi:home-assistant"></ha-icon>${esc(this._t("open_ha_device"))}</button>` : ""}</div>
      ${this._admin ? `<div class="actions"><button class="btn danger" data-act="device-remove-ask">${esc(this._t("remove"))}</button><button class="btn primary" data-act="device-save" ${m.busy || !m.name.trim() ? "disabled" : ""}>${esc(this._t("save"))}</button></div>` : ""}`;
  }

  _newRoomHtml() {
    const m = this._modal;
    return `${this._sheetHead(this._t("add_room"))}<div class="form"><label class="field"><span>${esc(this._t("name"))}</span><input type="text" data-in="room-name" value="${esc(m.name)}" maxlength="60"></label></div>
      <div class="actions"><button class="btn" data-act="modal-close">${esc(this._t("cancel"))}</button><button class="btn primary" data-act="room-save" ${m.busy || !m.name.trim() ? "disabled" : ""}>${esc(this._t("save"))}</button></div>`;
  }

  // -------------------------------------------------------------------- events

  _onClick(ev) {
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    const stop = ev.target.closest("[data-stop]");
    if (stop && el.contains(stop) && stop !== el) return;
    const act = el.dataset.act;
    if (act === "modal-bg") {
      if (ev.target === el) this._closeModal();
      return;
    }
    ev.stopPropagation();
    Promise.resolve(this._act(act, el.dataset)).catch((err) => { if (this._modal) this._modal.busy = false; this._fail(err); });
  }

  async _act(act, d) {
    const m = this._modal;
    switch (act) {
      case "tab": this._view = d.id; this._edit = null; break;
      case "go-home": this._view = "home"; break;
      case "go-accessories": this._view = "accessories"; this._edit = null; break;
      case "open-room": this._roomId = d.id; this._view = "room"; this._scrollTop(); break;
      case "open-acc": this._openAccessory(d.id); this._scrollTop(); break;
      case "more-info": this._moreInfo(d.id); if (m?.type === "scene-menu") this._modal = null; break;
      case "nav": this._modal = null; this._navigate(d.path); break;
      case "modal-close": this._closeModal(); break;
      case "add-menu": this._modal = { type: "add-menu" }; break;
      case "add-start": this._modal = { type: "add", step: "intro", kind: d.kind, found: {}, until: 0 }; break;
      case "add-search":
        await this._ws({ type: "lumo/permit_join", seconds: SEARCH_SECONDS });
        m.step = "search"; m.until = Date.now() + SEARCH_SECONDS * 1000;
        break;
      case "setup-open": {
        const dev = this._dev(d.id);
        m.current = d.id; m.step = "setup"; m.area = dev?.area_id || (this._view === "room" ? this._roomId : ""); m.newArea = ""; m.nameTouched = false;
        m.name = this._suggestName(dev, m.area);
        break;
      }
      case "setup-back": m.step = "search"; break;
      case "setup-flash": await this._light("turn_on", this._dev(m.current)?.lights || [], { flash: "short" }); break;
      case "setup-save": {
        m.busy = true; this._queueRender();
        const areaId = await this._resolveArea(m.area, m.newArea);
        await this._ws({ type: "lumo/device/setup", ieee: m.current, name: m.name.trim(), area_id: areaId });
        m.busy = false; m.found[m.current].status = "done"; m.found[m.current].name = m.name.trim(); m.step = "search";
        await this._refresh();
        break;
      }
      case "setup-configure": await this._closeModal(); this._openAccessory(d.id); break;
      case "room-new": this._modal = { type: "room", name: "" }; break;
      case "room-save":
        m.busy = true; this._queueRender();
        await this._ws({ type: "config/area_registry/create", name: m.name.trim() });
        this._modal = null; this._notify(this._t("saved"));
        break;
      case "scene-on": await this._hass.callService("scene", "turn_on", {}, { entity_id: d.id }); break;
      case "scene-new": this._modal = { type: "scene", preset: "current", name: "" }; break;
      case "scene-preset": {
        m.preset = d.id;
        const preset = PRESETS.find((p) => p.key === d.id);
        if (preset) { if (!m.nameTouched) m.name = preset[this._lang] || preset.en; await this._applyPreset(preset); }
        break;
      }
      case "scene-save":
        m.busy = true; this._queueRender();
        await this._saveScene(m.name.trim());
        this._modal = null; this._notify(this._t("scene_saved"));
        break;
      case "scene-menu": this._modal = { type: "scene-menu", id: d.id }; break;
      case "scene-update": {
        const state = this._hass.states[m.id];
        await this._hass.callApi("POST", `config/scene/config/${state.attributes.id}`, { name: state.attributes.friendly_name, icon: state.attributes.icon, entities: this._snapshot(this._room(this._roomId)) });
        this._modal = null; this._notify(this._t("scene_saved"));
        break;
      }
      case "scene-delete":
        await this._hass.callApi("DELETE", `config/scene/config/${this._hass.states[m.id].attributes.id}`);
        this._modal = null; this._notify(this._t("scene_deleted"));
        break;
      case "acc-show-all": this._edit.showAll = !this._edit.showAll; break;
      case "acc-defaults": this._edit.cfg.mappings = suggestMappings(this._dev(this._edit.ieee).actions); this._edit.dirty = true; break;
      case "acc-save": await this._saveAccessory(); break;
      case "acc-reset":
        await this._ws({ type: "lumo/accessory/delete", ieee: this._edit.ieee });
        this._edit = null; this._view = "accessories"; await this._refresh();
        break;
      case "device-edit": { const dev = this._dev(d.id); this._modal = { type: "device", ieee: d.id, name: dev.name, area: dev.area_id || "" }; break; }
      case "device-save": {
        m.busy = true; this._queueRender();
        const areaId = await this._resolveArea(m.area, m.newArea);
        const dev = this._dev(m.ieee);
        await this._ws({ type: "lumo/device/setup", ieee: m.ieee, name: m.name.trim(), ...(dev.ha_device_id || areaId ? { area_id: areaId } : {}) });
        this._modal = null; this._notify(this._t("saved")); await this._refresh();
        break;
      }
      case "device-remove-ask": m.confirm = true; break;
      case "device-remove-cancel": m.confirm = false; break;
      case "device-remove":
        m.busy = true; this._queueRender();
        await this._ws({ type: "lumo/device/remove", ieee: m.ieee });
        this._modal = null; this._notify(this._t("removed")); await this._refresh();
        break;
    }
    this._queueRender();
  }

  _onInput(ev, committed) {
    const el = ev.target;
    const name = el.dataset?.in;
    if (!name) return;
    const d = el.dataset;
    const m = this._modal;
    const cfg = this._edit?.cfg;
    const value = el.type === "checkbox" ? el.checked : el.value;
    if (el.type === "range") {
      el.style.setProperty("--v", value + "%");
      el._holdUntil = Date.now() + 2000;
      if (!committed && Date.now() - (el._sent || 0) < 300) return;
      el._sent = Date.now();
    } else if (!committed && (el.tagName === "SELECT" || el.type === "checkbox" || el.type === "time")) {
      return; // these report through "change"
    }
    const dirty = () => { this._edit.dirty = true; };
    switch (name) {
      case "room-toggle": { const room = this._room(d.id); this._light(value ? "turn_on" : "turn_off", room.all); break; }
      case "room-bri": { const room = this._room(d.id); this._light("turn_on", room.onStates.map((s) => s.entity_id), { brightness_pct: Number(value) }); return; }
      case "light-toggle": this._light(value ? "turn_on" : "turn_off", [d.id]); break;
      case "light-bri": this._light("turn_on", [d.id], { brightness_pct: Number(value) }); return;
      case "setup-name": m.name = value; m.nameTouched = true; break;
      case "setup-area": m.area = value; if (!m.nameTouched) m.name = this._suggestName(this._dev(m.current), value); break;
      case "setup-area-new": case "device-area-new": m.newArea = value; if (name === "setup-area-new" && !m.nameTouched) m.name = this._suggestName(this._dev(m.current), null, value); break;
      case "device-name": m.name = value; break;
      case "device-area": m.area = value; break;
      case "room-name": m.name = value; break;
      case "scene-name": m.name = value; m.nameTouched = true; break;
      case "acc-enabled": cfg.enabled = value; dirty(); break;
      case "acc-area": cfg.target = { area_id: value || null }; this._edit.pick = false; dirty(); break;
      case "acc-pick": this._edit.pick = value; if (!value) delete cfg.target.entity_ids; else cfg.target.entity_ids = []; dirty(); break;
      case "acc-light": { const set = new Set(cfg.target.entity_ids || []); value ? set.add(d.id) : set.delete(d.id); cfg.target.entity_ids = [...set]; dirty(); break; }
      case "map-do": cfg.mappings[d.id] = { do: value }; dirty(); break;
      case "map-scene": cfg.mappings[d.id].scene = value || null; dirty(); break;
      case "map-run": cfg.mappings[d.id].entity_id = value || null; dirty(); break;
      case "mo-day-scene": cfg.day.scene = value || null; dirty(); break;
      case "mo-night-scene": cfg.night.scene = value || null; dirty(); break;
      case "mo-day-bri": cfg.day.brightness = Number(value); dirty(); break;
      case "mo-night-bri": cfg.night.brightness = Number(value); dirty(); break;
      case "mo-dark": cfg.only_dark = value; dirty(); break;
      case "mo-lux": cfg.lux_below = value === "" ? null : Number(value); dirty(); break;
      case "mo-night": cfg.night.enabled = value; dirty(); break;
      case "mo-night-start": cfg.night.start = value; dirty(); break;
      case "mo-night-end": cfg.night.end = value; dirty(); break;
      case "mo-off": cfg.off_after = Number(value); dirty(); break;
      case "mo-always": cfg.always_off = value; dirty(); break;
    }
    this._queueRender();
  }

  _scrollTop() {
    requestAnimationFrame(() => this.shadowRoot.querySelector(".app").scrollTo?.(0, 0));
  }

  async _closeModal() {
    const m = this._modal;
    this._modal = null;
    this._queueRender();
    if (m?.type === "add" && m.until > Date.now()) await this._ws({ type: "lumo/permit_join", seconds: 0 }).catch(() => {});
  }

  // ------------------------------------------------------------------- actions

  _suggestName(dev, areaId, newAreaName) {
    const kind = this._t("kind_" + this._kind(dev));
    const room = newAreaName ?? this._hass.areas?.[areaId]?.name;
    return room ? `${room} ${kind}` : kind;
  }

  async _resolveArea(area, newName) {
    if (area !== "__new") return area || null;
    const name = (newName || "").trim();
    if (!name) return null;
    const created = await this._ws({ type: "config/area_registry/create", name });
    return created.area_id;
  }

  async _applyPreset(preset) {
    const room = this._room(this._roomId);
    const offset = Math.floor(Math.random() * 4);
    const calls = room.lights.map((id, index) => {
      const modes = this._hass.states[id].attributes.supported_color_modes || [];
      const data = { brightness_pct: preset.bri };
      if (preset.colors && modes.some((mode) => COLOR_MODES.includes(mode))) data.rgb_color = preset.colors[(index + offset) % preset.colors.length];
      else if (modes.includes("color_temp") || modes.some((mode) => COLOR_MODES.includes(mode))) data.color_temp_kelvin = preset.kelvin;
      if (modes.length === 1 && modes[0] === "onoff") delete data.brightness_pct;
      return this._hass.callService("light", "turn_on", data, { entity_id: id });
    });
    await Promise.all(calls);
  }

  _snapshot(room) {
    const entities = {};
    for (const id of room.lights.length ? room.lights : room.all) {
      const state = this._hass.states[id];
      if (state.state !== "on") { if (state.state === "off") entities[id] = { state: "off" }; continue; }
      const a = state.attributes;
      const entry = { state: "on" };
      if (a.brightness != null) entry.brightness = a.brightness;
      const key = { color_temp: "color_temp_kelvin", hs: "hs_color", xy: "xy_color", rgb: "rgb_color", rgbw: "rgbw_color", rgbww: "rgbww_color" }[a.color_mode];
      if (key && a[key] != null) { entry.color_mode = a.color_mode; entry[key] = a[key]; }
      entities[id] = entry;
    }
    return entities;
  }

  async _saveScene(name) {
    const room = this._room(this._roomId);
    // lights need a moment to report a mood that was only just applied
    if (this._modal.preset !== "current") await new Promise((resolve) => setTimeout(resolve, 1200));
    const id = String(Date.now());
    await this._hass.callApi("POST", `config/scene/config/${id}`, { name, icon: "mdi:palette", entities: this._snapshot(room) });
    for (let i = 0; i < 40; i++) {
      const entity = Object.values(this._hass.states).find((s) => s.entity_id.startsWith("scene.") && s.attributes.id === id);
      if (entity) {
        await this._ws({ type: "config/entity_registry/update", entity_id: entity.entity_id, area_id: room.id });
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  async _saveAccessory() {
    const edit = this._edit;
    const cfg = JSON.parse(JSON.stringify(edit.cfg));
    if (!edit.pick || !cfg.target.entity_ids?.length) delete cfg.target.entity_ids;
    if (cfg.type === "remote") {
      for (const [action, map] of Object.entries(cfg.mappings)) if (!map || map.do === "none") delete cfg.mappings[action];
    }
    await this._ws({ type: "lumo/accessory/save", ieee: edit.ieee, config: cfg });
    edit.dirty = false; edit.isNew = false;
    this._notify(this._t("saved"));
    await this._refresh();
  }
}

if (!customElements.get("lumo-panel")) customElements.define("lumo-panel", LumoPanel);
