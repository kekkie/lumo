// Styles for the Lumo panel. Colours come from the active Home Assistant theme.
export const STYLE = `
:host {
  --lumo-bg: var(--primary-background-color, #111214);
  --lumo-card: var(--card-background-color, #1c1d21);
  --lumo-text: var(--primary-text-color, #f2f2f3);
  --lumo-muted: var(--secondary-text-color, #9b9ca3);
  --lumo-accent: var(--primary-color, #ffb74d);
  --lumo-soft: color-mix(in srgb, var(--lumo-text) 9%, transparent);
  --lumo-line: color-mix(in srgb, var(--lumo-text) 12%, transparent);
  --lumo-ok: var(--success-color, #43a047);
  --lumo-bad: var(--error-color, #db4437);
  display: block; height: 100%; color: var(--lumo-text); background: var(--lumo-bg);
  font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif));
  -webkit-font-smoothing: antialiased;
}
* { box-sizing: border-box; }
.app { height: 100%; overflow-y: auto; position: relative; }
.menu { position: absolute; top: 10px; left: 4px; z-index: 3; }
:host(:not([narrow])) .menu { display: none; }
#root { max-width: 1040px; min-height: 100%; margin: 0 auto; padding: 0 16px 16px; display: flex; flex-direction: column; }
.view { animation: fade .18s ease-out; flex: 1; padding-bottom: 28px; }
@keyframes fade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }

header { display: flex; align-items: center; gap: 8px; min-height: 72px; padding: 12px 0 8px; }
:host([narrow]) header:not(.has-back) { padding-left: 44px; }
:host([narrow]) header.has-back { padding-left: 40px; }
header .title { flex: 1; min-width: 0; }
h1 { font-size: 28px; line-height: 1.15; font-weight: 700; margin: 0; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
header small { color: var(--lumo-muted); font-size: 14px; }
h2 { font-size: 20px; margin: 0; font-weight: 700; }
h3.section { font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: var(--lumo-muted); font-weight: 600; margin: 24px 4px 10px; }
small { display: block; color: var(--lumo-muted); font-size: 13px; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 11px; opacity: .8; }
ha-icon { --mdc-icon-size: 22px; flex: none; }

button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; text-align: left; -webkit-tap-highlight-color: transparent; }
button:focus-visible, input:focus-visible, select:focus-visible, .switch:focus-within { outline: 2px solid var(--lumo-accent); outline-offset: 2px; }
button[disabled] { opacity: .45; cursor: default; }
.icon { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; flex: none; }
.icon:hover { background: var(--lumo-soft); }
.icon.accent { background: var(--lumo-accent); color: var(--text-primary-color, #1c1c1e); }
.btn { min-height: 44px; padding: 0 18px; border-radius: 22px; background: var(--lumo-soft); font-weight: 600; font-size: 15px; display: inline-flex; align-items: center; gap: 8px; justify-content: center; }
.btn.primary { background: var(--lumo-accent); color: var(--text-primary-color, #1c1c1e); }
.btn.danger { color: var(--lumo-bad); }
.btn.small { min-height: 36px; padding: 0 14px; font-size: 14px; flex: none; }

.grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
.card { background: var(--lumo-card); border-radius: 22px; padding: 16px; box-shadow: var(--ha-card-box-shadow, none); border: 1px solid var(--lumo-line); }
.card + .card, .card + .list, .list + .list { margin-top: 12px; }
.grid .card + .card { margin-top: 0; }
.row { display: flex; align-items: center; gap: 12px; min-width: 0; }
.grow { flex: 1; min-width: 0; }
.grow b { display: block; font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bubble { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: var(--lumo-soft); flex: none; }
.bubble.accent { background: color-mix(in srgb, var(--lumo-accent) 22%, transparent); color: var(--lumo-accent); }
.bubble.ok { background: color-mix(in srgb, var(--lumo-ok) 22%, transparent); color: var(--lumo-ok); }
.bubble.bad { background: color-mix(in srgb, var(--lumo-bad) 22%, transparent); color: var(--lumo-bad); }

.room, .light { cursor: pointer; transition: transform .12s ease, background .3s ease; min-height: 78px; }
.room:active, .light:active { transform: scale(.985); }
.room.on, .light.on { background: var(--bg); color: var(--fg); border-color: transparent; }
.room.on small, .light.on small { color: var(--fg); opacity: .78; }
.room.on .bubble, .light.on .bubble { background: color-mix(in srgb, var(--fg) 16%, transparent); }
.room.hero { cursor: default; padding: 20px; }
.room.hero b { font-size: 20px; }
.light.dead { opacity: .55; }

.switch { position: relative; width: 52px; height: 32px; flex: none; cursor: pointer; border-radius: 16px; display: block; }
.switch input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
.switch span { position: absolute; inset: 0; border-radius: 16px; background: color-mix(in srgb, var(--lumo-text) 22%, transparent); transition: background .2s; pointer-events: none; }
.switch span::after { content: ""; position: absolute; top: 3px; left: 3px; width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: transform .2s; }
.switch input:checked + span { background: var(--lumo-accent); }
.switch input:checked + span::after { transform: translateX(20px); }
.on .switch input:checked + span { background: color-mix(in srgb, var(--fg) 30%, transparent); }
.switch input:disabled + span { opacity: .5; }

.slider { -webkit-appearance: none; appearance: none; width: 100%; height: 36px; margin: 14px 0 0; border-radius: 12px; cursor: pointer; display: block;
  background: linear-gradient(to right, var(--fill, var(--lumo-accent)) var(--v), var(--track, var(--lumo-soft)) var(--v)); }
.on .slider { --fill: color-mix(in srgb, var(--fg) 34%, transparent); --track: color-mix(in srgb, var(--fg) 12%, transparent); }
.slider::-webkit-slider-thumb { -webkit-appearance: none; width: 6px; height: 22px; border-radius: 3px; background: currentColor; opacity: .75; }
.slider::-moz-range-thumb { width: 6px; height: 22px; border-radius: 3px; background: currentColor; border: 0; opacity: .75; }
.slider::-moz-range-track { background: transparent; }

.chips { display: flex; gap: 10px; overflow-x: auto; padding: 2px 2px 6px; scrollbar-width: none; }
.chips::-webkit-scrollbar { display: none; }
.chip { flex: none; min-height: 48px; padding: 0 16px; border-radius: 24px; background: var(--lumo-card); border: 1px solid var(--lumo-line); display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; }
.chip:active { transform: scale(.97); }
.chip.ghost { background: none; border-style: dashed; color: var(--lumo-muted); }
.chip-more { margin-right: -10px; width: 36px; height: 44px; display: grid; place-items: center; opacity: .6; }

.list { background: var(--lumo-card); border-radius: 22px; border: 1px solid var(--lumo-line); overflow: hidden; }
.list.flat { border: 0; background: none; border-radius: 0; margin: 4px -8px; }
.item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 16px; min-height: 68px; }
.item + .item { border-top: 1px solid var(--lumo-line); }
.list.flat .item { border: 0; border-radius: 16px; padding: 10px 8px; }
button.item:hover { background: var(--lumo-soft); }
.chev { opacity: .45; }

.form { display: grid; gap: 14px; }
.field { display: grid; gap: 6px; font-size: 14px; color: var(--lumo-muted); min-width: 0; }
.field.inline { grid-template-columns: 1fr auto; align-items: center; color: var(--lumo-text); font-size: 15px; gap: 12px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
input[type=text], input[type=number], input[type=time], select { font: inherit; font-size: 16px; color: var(--lumo-text); background: var(--lumo-soft); border: 1px solid transparent; border-radius: 12px; min-height: 46px; padding: 0 12px; width: 100%; min-width: 0; }
select { appearance: auto; }
select option { color: #111; background: #fff; }
.checks { display: grid; gap: 4px; }
.checks label { display: flex; align-items: center; gap: 10px; min-height: 40px; cursor: pointer; }
.checks input { width: 20px; height: 20px; accent-color: var(--lumo-accent); }
.maps { padding: 4px 16px; }
.map { display: flex; align-items: center; gap: 10px 12px; padding: 12px 0; flex-wrap: wrap; transition: background .3s, box-shadow .3s; }
.map + .map { border-top: 1px solid var(--lumo-line); }
.map.pressed { border-radius: 10px; background: color-mix(in srgb, var(--lumo-accent) 22%, transparent); box-shadow: 0 0 0 8px color-mix(in srgb, var(--lumo-accent) 22%, transparent); border-color: transparent; }
.map .grow { min-width: 150px; }
.map-sel { display: grid; gap: 6px; flex: 1 1 210px; max-width: 260px; }
:host([narrow]) .map-sel { max-width: none; flex-basis: 100%; }
:host([narrow]) h1 { font-size: 22px; }
:host([narrow]) header .btn { padding: 0 14px; }
.hint { color: var(--lumo-muted); font-size: 14px; line-height: 1.45; display: flex; gap: 8px; align-items: flex-start; margin: 10px 4px; }
.hint.center { justify-content: center; text-align: center; }
.actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 18px; flex-wrap: wrap; }
.actions.left { justify-content: flex-start; margin-top: 12px; }

.empty { text-align: center; padding: 64px 24px; color: var(--lumo-muted); display: grid; gap: 12px; justify-items: center; }
.empty ha-icon { --mdc-icon-size: 56px; color: var(--lumo-accent); }
.empty h2 { color: var(--lumo-text); }
.empty p { max-width: 360px; margin: 0; line-height: 1.5; }

.tabs { position: sticky; bottom: 16px; align-self: center; display: flex; gap: 4px; padding: 6px; border-radius: 34px; z-index: 4;
  background: color-mix(in srgb, var(--lumo-card) 88%, transparent); backdrop-filter: blur(14px); border: 1px solid var(--lumo-line); box-shadow: 0 6px 24px rgba(0,0,0,.25); }
.tab { min-width: 92px; height: 52px; border-radius: 26px; display: grid; justify-items: center; align-content: center; gap: 1px; font-size: 11px; font-weight: 600; color: var(--lumo-muted); padding: 0 10px; }
.tab ha-icon { --mdc-icon-size: 22px; }
.tab.active { background: var(--lumo-soft); color: var(--lumo-accent); }

.backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 8; display: flex; align-items: flex-end; justify-content: center; animation: fadein .15s; }
@keyframes fadein { from { opacity: 0; } }
.sheet { background: var(--lumo-card); width: 100%; max-width: 520px; max-height: 92%; overflow-y: auto; border-radius: 28px 28px 0 0; padding: 20px 20px calc(20px + env(safe-area-inset-bottom)); animation: up .22s ease-out; }
@keyframes up { from { transform: translateY(30px); opacity: 0; } }
@media (min-width: 640px) { .backdrop { align-items: center; } .sheet { border-radius: 28px; } }
.sheet-head { display: flex; gap: 12px; align-items: flex-start; margin-bottom: 14px; }
.sheet-head p { margin: 4px 0 0; color: var(--lumo-muted); font-size: 14px; line-height: 1.4; }
.tip { display: flex; gap: 14px; align-items: flex-start; background: var(--lumo-soft); border-radius: 18px; padding: 16px; line-height: 1.5; }
.tip p { margin: 0; }
.tip ha-icon { color: var(--lumo-accent); --mdc-icon-size: 28px; }

.radar { position: relative; width: 132px; height: 132px; margin: 10px auto 18px; display: grid; place-items: center; color: var(--lumo-accent); }
.radar ha-icon { --mdc-icon-size: 40px; }
.radar span { position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--lumo-accent); opacity: 0; }
.radar.live span { animation: ping 2.4s ease-out infinite; }
.radar.live span:nth-child(2) { animation-delay: .8s; }
.radar.live span:nth-child(3) { animation-delay: 1.6s; }
@keyframes ping { 0% { transform: scale(.35); opacity: .7; } 100% { transform: scale(1); opacity: 0; } }
.spinner { width: 22px; height: 22px; border-radius: 50%; border: 3px solid var(--lumo-soft); border-top-color: var(--lumo-accent); animation: spin .9s linear infinite; flex: none; }
@keyframes spin { to { transform: rotate(360deg); } }

.moods { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 10px; margin-bottom: 16px; }
.mood { display: grid; gap: 6px; justify-items: center; font-size: 13px; font-weight: 600; padding: 8px 4px; border-radius: 16px; text-align: center; }
.mood .swatch { width: 60px; height: 60px; border-radius: 50%; display: grid; place-items: center; border: 3px solid transparent; }
.mood.active { background: var(--lumo-soft); }
.mood.active .swatch { border-color: var(--lumo-text); }

.toast { position: fixed; bottom: 96px; left: 50%; transform: translateX(-50%); background: var(--lumo-text); color: var(--lumo-bg); padding: 12px 18px; border-radius: 22px; font-size: 14px; font-weight: 600; z-index: 10; max-width: calc(100% - 32px); box-shadow: 0 6px 24px rgba(0,0,0,.3); animation: up .2s; }
`;
