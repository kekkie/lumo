// Texts, scene presets and button knowledge for the Lumo panel.

export const TEXTS = {
  en: {
    home: "Home", accessories: "Accessories", settings: "Settings",
    lights_on: "{n} on", all_off: "Off", no_lights: "No lights", unavailable: "Unavailable",
    add: "Add", add_light: "Add a light", add_accessory: "Add an accessory", add_room: "Add a room",
    add_light_sub: "Bulbs, strips and plugs with a light", add_accessory_sub: "Dimmers, buttons and motion sensors",
    add_room_sub: "A new room in Home Assistant",
    rooms_empty_title: "No lights yet", rooms_empty: "Add your first light and give it a room. It shows up here right away.",
    other_floor: "Other rooms",
    scenes: "Scenes", new_scene: "New scene", lights: "Lights", groups: "Groups", room_accessories: "Accessories in this room",
    scene_gallery: "Pick a mood", scene_gallery_sub: "Tap a mood to try it on your lights. Happy? Save it as a scene.",
    scene_current: "Current lights", scene_name: "Scene name", save_scene: "Save scene", scene_saved: "Scene saved",
    scene_update: "Save current lights in this scene", scene_delete: "Delete scene", scene_deleted: "Scene deleted",
    scene_not_editable: "This scene was not made in the Home Assistant UI, so it cannot be changed here.",
    close: "Close", cancel: "Cancel", save: "Save", saved: "Saved", done: "Done", back: "Back", next: "Next", remove: "Remove",
    room: "Room", name: "Name", no_room: "No room", new_room: "New room…", new_room_name: "Name of the new room",
    search_title_light: "Looking for lights", search_title_accessory: "Looking for accessories",
    tip_light: "Switch the light on. A new light joins by itself. A light that was used before must be reset first: switch it off and on 5 times, until it blinks.",
    tip_accessory: "Wake the accessory up and put it in pairing mode. Usually: hold the setup or reset button for about 10 seconds until a light blinks.",
    start_search: "Start searching", searching: "Searching… {s}s left", search_done: "Search stopped", search_again: "Search again",
    found_none: "Nothing found yet. Keep the device close to a powered Zigbee device or the coordinator.",
    st_joined: "Found, connecting…", st_interviewing: "Getting to know the device…", st_ready: "Ready to set up",
    st_failed: "Could not read the device. Reset it and try again.", st_done: "Added", st_unsupported: "Not supported by Zigbee2MQTT",
    set_up: "Set up", setup_title: "Name and room", flash: "Blink the light", configure_now: "Choose what it does",
    acc_empty_title: "No accessories yet", acc_empty: "Add a dimmer switch, button or motion sensor and choose what it does.",
    acc_not_set: "Not set up yet", acc_controls: "Controls {room}", acc_off: "Switched off", acc_lights_n: "{n} lights",
    remote: "Remote", motion_sensor: "Motion sensor", battery: "Battery {n}%",
    acc_enabled: "Accessory is active", controls: "What does it control?", all_room_lights: "All lights in the room", pick_lights: "Only these lights",
    buttons: "Buttons", buttons_hint: "Press a button on the accessory and it lights up here.",
    smart_defaults: "Use smart defaults", show_all: "Show all {n} actions", show_less: "Show fewer", reset_acc: "Clear settings",
    existing_automation_hint: "Does this accessory already have an automation in Home Assistant? Switch that off, otherwise both will respond.",
    b_none: "Do nothing", b_toggle: "On / off", b_on: "Switch on", b_off: "Switch off", b_dim_up: "Brighter", b_dim_down: "Dimmer",
    b_hold_up: "Keep brightening", b_hold_down: "Keep dimming", b_stop: "Stop dimming", b_scene_next: "Next scene", b_scene_prev: "Previous scene",
    b_scene: "Scene…", b_run: "Home Assistant action…", choose: "Choose…",
    on_motion: "When there is motion", brightness: "Brightness", use_scene: "Scene", no_scene: "No scene, just switch on",
    night: "Different at night", night_from: "From", night_to: "Until",
    after_motion: "When motion stops", off_after: "Switch off after", minutes: "{n} min", never: "Never",
    only_dark: "Only when it is dark", lux_below: "Dark means below (lux)", lux_auto: "Empty = after sunset",
    always_off: "Also switch off lights that someone turned on by hand",
    bridge: "Zigbee2MQTT", bridge_online: "Connected", bridge_offline: "Not connected", bridge_version: "Version {v}", base_topic: "Base topic",
    all_devices: "All Zigbee devices", edit_device: "Edit device", remove_confirm: "Remove “{name}” from your Zigbee network? You need to pair it again to get it back.",
    removed: "Removed", manage_areas: "Manage rooms in Home Assistant", open_ha_device: "Open in Home Assistant",
    admin_only: "Only administrators can change this.", error: "Something went wrong: {e}", loading: "Loading…",
    not_loaded: "Lumo cannot reach its integration. Reload the page or check Settings → Devices & services.",
    kind_light: "Light", kind_remote: "Dimmer", kind_motion: "Motion sensor", kind_other: "Device",
  },
  nl: {
    home: "Thuis", accessories: "Accessoires", settings: "Instellingen",
    lights_on: "{n} aan", all_off: "Uit", no_lights: "Geen lampen", unavailable: "Niet bereikbaar",
    add: "Toevoegen", add_light: "Lamp toevoegen", add_accessory: "Accessoire toevoegen", add_room: "Kamer toevoegen",
    add_light_sub: "Lampen, ledstrips en armaturen", add_accessory_sub: "Dimmers, knoppen en bewegingssensoren",
    add_room_sub: "Een nieuwe ruimte in Home Assistant",
    rooms_empty_title: "Nog geen lampen", rooms_empty: "Voeg je eerste lamp toe en geef hem een kamer. Hij verschijnt hier meteen.",
    other_floor: "Overige kamers",
    scenes: "Scènes", new_scene: "Nieuwe scène", lights: "Lampen", groups: "Groepen", room_accessories: "Accessoires in deze kamer",
    scene_gallery: "Kies een sfeer", scene_gallery_sub: "Tik op een sfeer om hem op je lampen te proberen. Tevreden? Bewaar hem als scène.",
    scene_current: "Huidige lichtstand", scene_name: "Naam van de scène", save_scene: "Scène bewaren", scene_saved: "Scène bewaard",
    scene_update: "Huidige lichtstand in deze scène bewaren", scene_delete: "Scène verwijderen", scene_deleted: "Scène verwijderd",
    scene_not_editable: "Deze scène is niet in de Home Assistant-interface gemaakt en kan hier daarom niet worden aangepast.",
    close: "Sluiten", cancel: "Annuleren", save: "Opslaan", saved: "Opgeslagen", done: "Klaar", back: "Terug", next: "Volgende", remove: "Verwijderen",
    room: "Kamer", name: "Naam", no_room: "Geen kamer", new_room: "Nieuwe kamer…", new_room_name: "Naam van de nieuwe kamer",
    search_title_light: "Lampen zoeken", search_title_accessory: "Accessoires zoeken",
    tip_light: "Zet de lamp aan. Een nieuwe lamp meldt zich vanzelf. Een lamp die al eens gebruikt is moet je eerst resetten: zet hem 5 keer uit en aan, tot hij knippert.",
    tip_accessory: "Maak het accessoire wakker en zet het in koppelmodus. Meestal: houd de setup- of resetknop ongeveer 10 seconden ingedrukt tot er een lampje knippert.",
    start_search: "Start met zoeken", searching: "Zoeken… nog {s}s", search_done: "Zoeken gestopt", search_again: "Opnieuw zoeken",
    found_none: "Nog niets gevonden. Houd het apparaat dicht bij een Zigbee-apparaat met netstroom of bij de coördinator.",
    st_joined: "Gevonden, verbinden…", st_interviewing: "Apparaat leren kennen…", st_ready: "Klaar om in te stellen",
    st_failed: "Het apparaat kon niet worden uitgelezen. Reset het en probeer opnieuw.", st_done: "Toegevoegd", st_unsupported: "Niet ondersteund door Zigbee2MQTT",
    set_up: "Instellen", setup_title: "Naam en kamer", flash: "Laat de lamp knipperen", configure_now: "Kies wat het doet",
    acc_empty_title: "Nog geen accessoires", acc_empty: "Voeg een dimmer, knop of bewegingssensor toe en kies wat hij doet.",
    acc_not_set: "Nog niet ingesteld", acc_controls: "Bedient {room}", acc_off: "Uitgeschakeld", acc_lights_n: "{n} lampen",
    remote: "Afstandsbediening", motion_sensor: "Bewegingssensor", battery: "Batterij {n}%",
    acc_enabled: "Accessoire is actief", controls: "Wat bedient het?", all_room_lights: "Alle lampen in de kamer", pick_lights: "Alleen deze lampen",
    buttons: "Knoppen", buttons_hint: "Druk op een knop van het accessoire en hij licht hier op.",
    smart_defaults: "Slimme standaard gebruiken", show_all: "Toon alle {n} acties", show_less: "Toon minder", reset_acc: "Instellingen wissen",
    existing_automation_hint: "Heeft dit accessoire al een automatisering in Home Assistant? Zet die dan uit, anders reageren ze allebei.",
    b_none: "Niets doen", b_toggle: "Aan / uit", b_on: "Aanzetten", b_off: "Uitzetten", b_dim_up: "Feller", b_dim_down: "Zachter",
    b_hold_up: "Blijven opdimmen", b_hold_down: "Blijven dimmen", b_stop: "Stoppen met dimmen", b_scene_next: "Volgende scène", b_scene_prev: "Vorige scène",
    b_scene: "Scène…", b_run: "Home Assistant-actie…", choose: "Kies…",
    on_motion: "Bij beweging", brightness: "Helderheid", use_scene: "Scène", no_scene: "Geen scène, gewoon aanzetten",
    night: "'s Nachts anders", night_from: "Van", night_to: "Tot",
    after_motion: "Als de beweging stopt", off_after: "Uitzetten na", minutes: "{n} min", never: "Nooit",
    only_dark: "Alleen als het donker is", lux_below: "Donker is onder (lux)", lux_auto: "Leeg = na zonsondergang",
    always_off: "Ook lampen uitzetten die iemand met de hand heeft aangezet",
    bridge: "Zigbee2MQTT", bridge_online: "Verbonden", bridge_offline: "Niet verbonden", bridge_version: "Versie {v}", base_topic: "Basisonderwerp",
    all_devices: "Alle Zigbee-apparaten", edit_device: "Apparaat bewerken", remove_confirm: "“{name}” uit je Zigbee-netwerk verwijderen? Je moet het opnieuw koppelen om het terug te krijgen.",
    removed: "Verwijderd", manage_areas: "Kamers beheren in Home Assistant", open_ha_device: "Openen in Home Assistant",
    admin_only: "Alleen beheerders kunnen dit aanpassen.", error: "Er ging iets mis: {e}", loading: "Laden…",
    not_loaded: "Lumo kan de integratie niet bereiken. Herlaad de pagina of kijk bij Instellingen → Apparaten en diensten.",
    kind_light: "Lamp", kind_remote: "Dimmer", kind_motion: "Bewegingssensor", kind_other: "Apparaat",
  },
};

// Moods: either a white tone (kelvin) or a palette that is spread over the colour lights.
export const PRESETS = [
  { key: "bright", en: "Bright", nl: "Helder", kelvin: 4000, bri: 100 },
  { key: "relax", en: "Relax", nl: "Ontspannen", kelvin: 2300, bri: 55 },
  { key: "read", en: "Read", nl: "Lezen", kelvin: 2900, bri: 100 },
  { key: "focus", en: "Focus", nl: "Concentreren", kelvin: 4300, bri: 100 },
  { key: "energy", en: "Energise", nl: "Energie", kelvin: 6200, bri: 100 },
  { key: "dimmed", en: "Dimmed", nl: "Gedimd", kelvin: 2700, bri: 30 },
  { key: "night", en: "Night light", nl: "Nachtlampje", kelvin: 2000, bri: 4 },
  { key: "sunset", en: "Sunset", nl: "Zonsondergang", kelvin: 2200, bri: 70, colors: [[255, 94, 58], [255, 149, 0], [255, 59, 110], [164, 72, 204]] },
  { key: "campfire", en: "Campfire", nl: "Kampvuur", kelvin: 2000, bri: 60, colors: [[255, 80, 20], [255, 140, 30], [220, 40, 20], [255, 180, 60]] },
  { key: "aurora", en: "Aurora", nl: "Noorderlicht", kelvin: 4000, bri: 70, colors: [[40, 230, 160], [30, 160, 255], [140, 90, 255], [60, 255, 210]] },
  { key: "ocean", en: "Ocean", nl: "Oceaan", kelvin: 5000, bri: 75, colors: [[0, 120, 255], [0, 200, 220], [40, 80, 220], [120, 220, 255]] },
  { key: "forest", en: "Forest", nl: "Bos", kelvin: 3000, bri: 65, colors: [[60, 200, 80], [160, 220, 60], [255, 190, 70], [30, 150, 100]] },
  { key: "blossom", en: "Blossom", nl: "Bloesem", kelvin: 2700, bri: 75, colors: [[255, 140, 190], [255, 190, 210], [240, 110, 160], [255, 210, 170]] },
  { key: "lavender", en: "Lavender", nl: "Lavendel", kelvin: 3000, bri: 60, colors: [[170, 120, 255], [120, 110, 240], [220, 150, 255], [140, 170, 255]] },
];

export const BEHAVIOURS = [
  "none", "toggle", "on", "off", "dim_up", "dim_down", "hold_up", "hold_down", "stop",
  "scene_next", "scene_prev", "scene", "run",
];

const BUTTON_WORDS = {
  en: { on: "On button", off: "Off button", up: "Up button", down: "Down button", toggle: "Button", left: "Left", right: "Right",
    press: "press", short: "short press", hold: "hold", release: "release after holding", double: "double press", triple: "triple press",
    button: "Button {n}", dial_left: "Turn dial left", dial_right: "Turn dial right", slow: "slowly", fast: "fast", step: "one step",
    single: "Single press", long: "Hold", stop: "Release (after holding)", bri_up: "Up button", bri_down: "Down button" },
  nl: { on: "Aan-knop", off: "Uit-knop", up: "Omhoog-knop", down: "Omlaag-knop", toggle: "Knop", left: "Links", right: "Rechts",
    press: "indrukken", short: "kort drukken", hold: "vasthouden", release: "loslaten na vasthouden", double: "dubbel drukken", triple: "driemaal drukken",
    button: "Knop {n}", dial_left: "Draaiknop naar links", dial_right: "Draaiknop naar rechts", slow: "langzaam", fast: "snel", step: "één stap",
    single: "Eén keer drukken", long: "Vasthouden", stop: "Loslaten (na vasthouden)", bri_up: "Omhoog-knop", bri_down: "Omlaag-knop" },
};

/** Turn a Zigbee2MQTT action name into something a person understands. */
export function actionLabel(action, lang) {
  const w = BUTTON_WORDS[lang] || BUTTON_WORDS.en;
  const gesture = (g) => ({ press: w.press, press_release: w.short, click: w.short, hold: w.hold, hold_release: w.release,
    release: w.release, double: w.double, triple: w.triple, single: w.short, long: w.hold }[g] || g.replace(/_/g, " "));
  let m;
  if (action === "on" || action === "off" || action === "toggle") return `${w[action]}: ${w.short}`;
  if (action === "brightness_stop") return w.stop;
  if ((m = action.match(/^brightness_move_(up|down)$/))) return `${w["bri_" + m[1]]}: ${w.hold}`;
  if ((m = action.match(/^brightness_step_(up|down)$/))) return `${w["bri_" + m[1]]}: ${w.short}`;
  if ((m = action.match(/^brightness_(up|down)_(click|hold|release)$/))) return `${w["bri_" + m[1]]}: ${gesture(m[2])}`;
  if ((m = action.match(/^(on|off|up|down|toggle)_(press_release|hold_release|press|hold|double|triple)$/))) return `${w[m[1]]}: ${gesture(m[2])}`;
  if ((m = action.match(/^arrow_(left|right)_(click|hold|release)$/))) return `${w[m[1]]}: ${gesture(m[2])}`;
  if ((m = action.match(/^button_(\d+)_(press_release|hold_release|press|hold|double|single|triple)$/))) return `${w.button.replace("{n}", m[1])}: ${gesture(m[2])}`;
  if ((m = action.match(/^(\d+)_(single|double|triple|hold|release|long)$/))) return `${w.button.replace("{n}", m[1])}: ${gesture(m[2])}`;
  if ((m = action.match(/^dial_rotate_(left|right)_(step|slow|fast)$/))) return `${w["dial_" + m[1]]} (${w[m[2]]})`;
  if (action === "single") return w.single;
  if (action === "double") return w.double.charAt(0).toUpperCase() + w.double.slice(1);
  if (action === "triple") return w.triple.charAt(0).toUpperCase() + w.triple.slice(1);
  if (action === "hold" || action === "long") return w.long;
  if (action === "release") return w.stop;
  const pretty = action.replace(/_/g, " ");
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}

/** Sensible behaviour for the buttons of a remote, like a fresh accessory in a lighting app. */
export function suggestMappings(actions) {
  const has = (a) => actions.includes(a);
  const hasOff = actions.some((a) => /^off($|_)/.test(a));
  const out = {};
  const set = (a, behaviour) => { if (has(a) && !out[a]) out[a] = { do: behaviour }; };
  // short press: prefer the "released" variant so that holding does not also count as a press
  const short = (button) => (has(`${button}_press_release`) ? `${button}_press_release` : has(`${button}_press`) ? `${button}_press` : button);

  set(short("on"), hasOff ? "on" : "toggle");
  set(short("off"), "off");
  set("toggle", "toggle");
  set(short("toggle"), "toggle");
  set(short("up"), "dim_up");
  set(short("down"), "dim_down");
  for (const a of ["brightness_step_up", "brightness_up_click"]) set(a, "dim_up");
  for (const a of ["brightness_step_down", "brightness_down_click"]) set(a, "dim_down");
  for (const a of ["up_hold", "brightness_move_up", "brightness_up_hold"]) set(a, "hold_up");
  for (const a of ["down_hold", "brightness_move_down", "brightness_down_hold"]) set(a, "hold_down");
  for (const a of ["up_hold_release", "down_hold_release", "brightness_stop", "brightness_up_release", "brightness_down_release"]) set(a, "stop");
  set("arrow_right_click", "scene_next");
  set("arrow_left_click", "scene_prev");
  for (const speed of ["step", "slow", "fast"]) {
    set(`dial_rotate_right_${speed}`, "dim_up");
    set(`dial_rotate_left_${speed}`, "dim_down");
  }
  const numbered = ["toggle", "scene_next", "scene_prev", "off"];
  for (let n = 1; n <= 4; n++) {
    set(short(`button_${n}`), numbered[n - 1]);
    set(`${n}_single`, numbered[n - 1]);
  }
  set("single", "toggle");
  set("double", "scene_next");
  set("hold", "off");
  set("long", "off");
  return out;
}
