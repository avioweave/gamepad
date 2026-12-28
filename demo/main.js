// main.js - the demo page: pads (real or pretend), the drawing, mode, flight view, mapping with Teach, Ask the device,
// rumble, calibration, and the raw log.
import {
  Pads, createPretendGamepad, createProfileStore, memoryStorage, createFlightControls, createTeacher, copyProfile,
  ACTIONS, ACTION_TEXT, AXIS_ACTIONS, actionActive, bindingText, askTheDevice, createCalibration, MAX_PADS, VERSION,
  IDLE_HINT_SECONDS,
} from '../src/index.js';
import { createPadPicture } from './pad-picture.js';
import { createFlightView } from './flight-view.js';
import { legendHtml } from './legend.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const realNav = navigator;

// ------------------------------------------------------------------ pads: the browser's, plus pretend ones
const pretendPads = [];
const nav = {
  get userAgent() { return realNav.userAgent; },
  hid: realNav.hid,
  getGamepads() {
    const real = typeof realNav.getGamepads === 'function' ? [...(realNav.getGamepads() || [])] : [];
    return [...real, ...pretendPads];
  },
};
function safeStorage() { try { localStorage.setItem('avioweave-gamepad.probe', '1'); return localStorage; } catch { return memoryStorage(); } }
const store = createProfileStore(safeStorage());
const pads = new Pads({ navigator: nav, calibrationFor: (slot) => store.calibration(slot) });
const flights = new Map();         // slot -> flight controls
let selected = 1;
let teaching = null;               // { slot, action, teacher }
let calib = null;                  // { slot, cal }
const rumbling = new Map();        // slot -> until (ms), real pads

// ------------------------------------------------------------------ log
const log = [];
const MAX_LOG = 600;
const stamp = () => { const d = new Date(); return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0'); };
function say(text) {
  log.push(`${stamp()} ${text}`);
  if (log.length > MAX_LOG) log.splice(0, log.length - MAX_LOG);
  const pre = $('pane-log');
  const atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 4;
  pre.textContent = log.join('\n');
  if (atEnd) pre.scrollTop = pre.scrollHeight;
}

pads.addEventListener('log', (e) => say(`${e.detail.pad ? e.detail.pad.label + ': ' : ''}${e.detail.text}`));
pads.addEventListener('connect', (e) => {
  const p = e.detail.pad;
  const how = p.source === 'webhid' ? `WebHID, "${p.device.productName}"` : `${p.source === 'pretend' ? 'pretend pad' : 'Gamepad API'}, id "${p.device.id}", mapping "${p.device.mapping}"`;
  say(`${p.label} connected: ${how}. ${p.mode.title}.`);
  flights.set(p.slot, createFlightControls(store.active(p.slot)));
  if (p.source !== 'pretend') select(p.slot);
  else if (!pads.bySlot(selected)) select(p.slot);
  refreshAll();
});
pads.addEventListener('disconnect', (e) => {
  const p = e.detail.pad;
  say(`${p.label} ${e.detail.why}.`);
  flights.delete(p.slot);
  if (teaching?.slot === p.slot) stopTeach('pad left');
  if (selected === p.slot && pads.list.length) select(pads.list[0].slot);
  refreshAll();
});
pads.addEventListener('change', (e) => {
  const { pad, pressed, released } = e.detail;
  for (const id of pressed) say(`${pad.label}: ${id.toUpperCase()} down`);
  for (const id of released) say(`${pad.label}: ${id.toUpperCase()} up`);
});
pads.addEventListener('report', (e) => {
  const { pad, reportId, hex } = e.detail;
  if (pad.userData.lastHex === hex) return;
  pad.userData.lastHex = hex;
  say(`${pad.label} report ${reportId} (${e.detail.bytes.length} bytes): ${hex}`);
});

function addPretend(mode = 'D') {
  if (pads.list.length >= MAX_PADS) { say(`All ${MAX_PADS} places are taken.`); return null; }
  const used = new Set(pretendPads.map((p) => p.index));
  let index = 100; while (used.has(index)) index++;
  const p = createPretendGamepad({ index, mode });
  pretendPads.push(p);
  pads.poll();
  return p;
}
function removePretend(slot = selected) {
  const pad = pads.bySlot(slot);
  if (!pad || pad.source !== 'pretend') return;
  pretendPads.splice(pretendPads.indexOf(pad.device), 1);
  pads.poll();
}

// ------------------------------------------------------------------ the drawing and the pretend pad's mouse controls
const picture = createPadPicture($('picHost'));
const flightView = createFlightView($('flight'));
const current = () => pads.bySlot(selected);
const pretendOf = (pad) => (pad?.source === 'pretend' ? pretendPads.find((p) => p.index === pad.device.index) : null);

let drag = null;
picture.svg.addEventListener('pointerdown', (ev) => {
  const pp = pretendOf(current());
  const id = picture.controlAt(ev.clientX, ev.clientY);
  if (!pp || !id) return;
  ev.preventDefault();
  picture.svg.setPointerCapture(ev.pointerId);
  if (id === 'mode') { pp.swapped = !pp.swapped; say(`Pretend MODE ${pp.swapped ? 'on (light on: left stick and D-pad swapped)' : 'off'}${pp.pretendMode === 'X' ? ' (no effect in X mode on this pretend pad)' : ''}.`); return; }
  if (id === 'vibration') { pp.vibrationOn = !pp.vibrationOn; say(`Pretend VIBRATION ${pp.vibrationOn ? 'on' : 'off'} (the browser cannot see this).`); return; }
  const [x, y] = picture.toLocal(ev.clientX, ev.clientY);
  drag = { id, pp, x0: x, y0: y, moved: false };
  if (id === 'lt' || id === 'rt') pp.trigger(id === 'lt' ? 'left' : 'right', 1);
  else if (id !== 'ls' && id !== 'rs') pp.press(id, true);
});
picture.svg.addEventListener('pointermove', (ev) => {
  if (!drag || (drag.id !== 'ls' && drag.id !== 'rs')) return;
  const [x, y] = picture.toLocal(ev.clientX, ev.clientY);
  let dx = (x - drag.x0) / 40, dy = (y - drag.y0) / 40;
  if (Math.hypot(x - drag.x0, y - drag.y0) > 4) drag.moved = true;
  const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
  drag.pp.stick(drag.id === 'ls' ? 'left' : 'right', dx, dy);
});
const endDrag = () => {
  if (!drag) return;
  const { id, pp, moved } = drag;
  drag = null;
  if (id === 'lt' || id === 'rt') pp.trigger(id === 'lt' ? 'left' : 'right', 0);
  else if (id === 'ls' || id === 'rs') {
    pp.stick(id === 'ls' ? 'left' : 'right', 0, 0);                 // a thumb stick springs back to center
    if (!moved) { pp.press(id, true); setTimeout(() => pp.press(id, false), 150); }   // a click = pressing the stick down
  } else pp.press(id, false);
};
picture.svg.addEventListener('pointerup', endDrag);
picture.svg.addEventListener('pointercancel', endDrag);

// ------------------------------------------------------------------ tabs, mode panel, buttons
function select(slot) {
  selected = slot;
  if (calib && calib.slot !== slot) cancelCalibration();
  refreshAll();
}
function refreshTabs() {
  const host = $('tabs');
  host.textContent = '';
  for (let s = 1; s <= MAX_PADS; s++) {
    const p = pads.bySlot(s);
    const b = document.createElement('button');
    b.type = 'button'; b.className = `tab ${p ? p.source : 'empty'}`; b.dataset.slot = s;
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(s === selected));
    b.innerHTML = `<span class="dot"></span>Pad ${s}${p ? (p.source === 'pretend' ? ' · pretend' : p.source === 'webhid' ? ' · WebHID' : ' · Gamepad') : ''}`;
    b.disabled = !p;
    b.onclick = () => select(s);
    host.appendChild(b);
  }
}
function refreshMode() {
  const p = current();
  const m = p ? p.mode : null;
  $('modeBadge').textContent = m?.mode === 'X' || m?.mode === 'D' ? m.mode : '?';
  $('modeBadge').className = `badge ${m?.mode || ''}`;
  $('modeTitle').textContent = m ? m.title : 'No pad yet';
  $('modeIds').textContent = m ? `USB ${m.ids}` : '';
  $('modeText').textContent = m ? m.text : 'Plug in the receiver, slide the switch to D, and press a button on the pad. Until then, try a pretend pad.';
  const pp = pretendOf(p);
  $('pretendRow').hidden = !pp;
  for (const id of ['pretendX', 'pretendD']) $(id).setAttribute('aria-pressed', String(pp?.pretendMode === $(id).dataset.mode));
  $('removePretend').disabled = !pp;
  $('addPretend').disabled = pads.list.length >= MAX_PADS;
  $('experiment').disabled = p?.source !== 'webhid';
  $('rumble').disabled = !p;
  $('ask').disabled = false;
  $('calibrate').disabled = !p;
}
function refreshStatus() {
  const n = pads.list.length;
  $('status').textContent = n ? `${n} pad${n > 1 ? 's' : ''}: ${pads.list.map((p) => `${p.slot} ${p.source === 'pretend' ? 'pretend' : p.source === 'webhid' ? 'WebHID' : 'Gamepad API'} ${p.mode.mode || '?'}`).join(' · ')}` : 'No pads. Press a button on a real pad, or add a pretend one.';
}

// ------------------------------------------------------------------ mapping table, profiles, Teach
function activeProfile() { return store.active(selected); }
function refreshProfiles() {
  const sel = $('profile');
  sel.textContent = '';
  for (const name of store.list()) { const o = document.createElement('option'); o.value = o.textContent = name; sel.appendChild(o); }
  sel.value = store.activeName(selected);
  const prof = activeProfile();
  $('triggers').value = prof.triggers;
  $('deleteProfile').disabled = !!copyProfile().name && sel.value === copyProfile().name;
  const body = $('mapTable').tBodies[0];
  body.textContent = '';
  for (const a of ACTIONS) {
    const tr = document.createElement('tr');
    tr.dataset.action = a;
    if (!actionActive(prof, a)) tr.className = 'off';
    if (teaching?.action === a && teaching.slot === selected) tr.classList.add('teaching');
    tr.innerHTML = `<td>${ACTION_TEXT[a]}</td><td>${bindingText(prof.bindings[a])}</td><td></td>`;
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = teaching?.action === a && teaching.slot === selected ? 'Cancel' : 'Teach';
    b.disabled = !current();
    b.onclick = () => (teaching?.action === a ? stopTeach('cancelled') : startTeach(a));
    tr.lastChild.appendChild(b);
    body.appendChild(tr);
  }
  $('pane-legend').innerHTML = legendHtml(prof);
  const f = flights.get(selected); if (f) f.setProfile(prof);
}
/** Editing the built-in preset saves a copy ("My flight", "My flight 2" ...) and switches the pad to it. */
function editable() {
  const prof = activeProfile();
  if (store.activeName(selected) !== copyProfile().name) return prof;
  const names = new Set(store.list());
  let name = 'My flight', n = 2; while (names.has(name)) name = `My flight ${n++}`;
  const copy = store.save(copyProfile(prof, name));
  store.setActive(selected, name);
  say(`Saved a copy of the preset as "${name}" for Pad ${selected}.`);
  return copy;
}
function startTeach(action) {
  const p = current(); if (!p) return;
  teaching = { slot: selected, action, teacher: createTeacher(action, p.state) };
  $('teachState').textContent = `Teach: ${AXIS_ACTIONS.includes(action) ? 'move' : 'press'} the control for "${ACTION_TEXT[action]}" (Esc cancels)`;
  refreshProfiles();
}
function stopTeach(why) {
  if (teaching && why) say(`Teach ${why}.`);
  teaching = null;
  $('teachState').textContent = '';
  refreshProfiles();
}
$('profile').onchange = () => { store.setActive(selected, $('profile').value); say(`Pad ${selected} uses profile "${$('profile').value}".`); refreshProfiles(); };
$('triggers').onchange = () => { const p = editable(); p.triggers = $('triggers').value; store.save(p); say(`Triggers: ${p.triggers === 'brakes' ? 'left / right brakes' : 'rudder'}.`); refreshProfiles(); };
$('saveAs').onclick = () => {
  const name = (prompt('Save this mapping as:', 'My flight') || '').trim();
  if (!name) return;
  try { store.save(copyProfile(activeProfile(), name)); store.setActive(selected, name); say(`Saved profile "${name}".`); } catch (e) { say(e.message); }
  refreshProfiles();
};
$('deleteProfile').onclick = () => { const n = $('profile').value; if (store.remove(n)) say(`Deleted profile "${n}".`); refreshProfiles(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && teaching) stopTeach('cancelled'); });

// ------------------------------------------------------------------ calibration
function cancelCalibration() { const p = calib && pads.bySlot(calib.slot); if (p) p.calibration = calib.old; calib = null; $('calStep').textContent = ''; $('calibrate').textContent = 'Calibrate'; }
$('calibrate').onclick = () => {
  const p = current(); if (!p) return;
  if (!calib) {
    calib = { slot: p.slot, cal: createCalibration(), old: p.calibration };
    p.calibration = null;
    $('calStep').textContent = 'Step 1 of 2: let go of both sticks, then press Next.';
    $('calibrate').textContent = 'Next';
  } else if (calib.cal.step === 'center') {
    calib.cal.next();
    $('calStep').textContent = 'Step 2 of 2: roll both sticks slowly around their edges a few times, then press Done.';
    $('calibrate').textContent = 'Done';
  } else {
    calib.cal.next();
    const res = calib.cal.result();
    p.calibration = res;
    store.saveCalibration(p.slot, res);
    say(`Pad ${p.slot} calibrated: ${Object.entries(res).map(([k, v]) => `${k} center ${v.center} range ${v.min}..${v.max}`).join('; ')}.`);
    calib = null; $('calStep').textContent = ''; $('calibrate').textContent = 'Calibrate';
  }
};

// ------------------------------------------------------------------ Ask the device, rumble, experiment, copy
function showPane(name) {
  for (const t of document.querySelectorAll('.dock .tab')) t.setAttribute('aria-selected', String(t.dataset.pane === name));
  for (const n of ['log', 'ask', 'legend']) $(`pane-${n}`).hidden = n !== name;
}
for (const t of document.querySelectorAll('.dock .tab')) t.onclick = () => showPane(t.dataset.pane);
$('ask').onclick = () => {
  const text = askTheDevice(current() || null, { nav });
  $('pane-ask').textContent = text;
  showPane('ask');
  say(`Asked the device${current() ? ` (${current().label})` : ''}: see the "Ask the device" tab.`);
};
$('rumble').onclick = async () => {
  const p = current(); if (!p) return;
  say(`${p.label}: rumble test (strong 80%, weak 50%, 0.5 s)...`);
  rumbling.set(p.slot, Date.now() + 500);
  const r = await p.rumble({ strong: 0.8, weak: 0.5, duration: 500 });
  say(`${p.label}: rumble ${r.ok ? `done ("${r.result}")` : `not available: ${r.reason}`}${r.ok && p.source !== 'pretend' ? '. Did you feel it? If not, press the pad\'s VIBRATION button and try again.' : ''}`);
};
$('experiment').onclick = async () => {
  const p = current(); if (!p || p.source !== 'webhid') return;
  say(`${p.label}: EXPERIMENT: trying the guessed rumble report (WebHID, D mode)...`);
  const r = await p.rumbleExperiment({ strong: 0.6, weak: 0.6, duration: 600 });
  for (const s of r.steps) say(`${p.label}: ${s}`);
};
$('connectHid').onclick = async () => {
  try { const p = await pads.connectHid(); if (!p) say('No pad picked.'); } catch (e) { say(`Connect: ${e.name || 'Error'}: ${e.message}`); }
};
$('addPretend').onclick = () => addPretend('D');
$('removePretend').onclick = () => removePretend();
for (const id of ['pretendX', 'pretendD']) $(id).onclick = () => {
  const pp = pretendOf(current()); if (!pp) return;
  pp.pretendMode = $(id).dataset.mode;
  say(`Pretend switch moved to ${pp.pretendMode}: the browser sees a new device.`);
  pads.poll();
  const again = pads.list.find((x) => x.device === pp);
  if (again) select(again.slot);
};
async function copyText(text) {
  window.demo.lastCopied = text;
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}
$('copy').onclick = async () => {
  const pane = [...document.querySelectorAll('.dock .tab')].find((t) => t.getAttribute('aria-selected') === 'true').dataset.pane;
  const text = pane === 'log' ? log.join('\n') : $(`pane-${pane}`).innerText;
  const ok = await copyText(text);
  $('copy').textContent = ok ? 'Copied' : 'Copy failed';
  setTimeout(() => { $('copy').textContent = 'Copy'; }, 1200);
};
$('clearLog').onclick = () => { log.length = 0; $('pane-log').textContent = ''; };

// ------------------------------------------------------------------ every frame
const fmt = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
const bar = (v, two = true) => {
  const c = Math.max(-1, Math.min(1, v));
  const [l, w] = two ? (c >= 0 ? [50, c * 50] : [50 + c * 50, -c * 50]) : [0, Math.max(0, c) * 100];
  return `<span class="bar"><i style="left:${l}%;width:${w}%"></i></span>${fmt(v)}`;
};
let last = performance.now();
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  pads.poll();
  for (const p of pads.list) {
    if (calib?.slot === p.slot) calib.cal.sample(p.raw.axes);
    if (teaching?.slot === p.slot) {
      const b = teaching.teacher.feed(p.state);
      if (b) {
        const prof = editable();
        prof.bindings[teaching.action] = b;
        store.save(prof);
        say(`Taught: ${ACTION_TEXT[teaching.action]} = ${bindingText(b)} (profile "${prof.name}", Pad ${p.slot}).`);
        stopTeach(null);
      }
    }
    const f = flights.get(p.slot);
    if (f && !teaching) for (const e of f.update(p.state, dt).events) say(`${p.label}: ${e}`);
  }
  const p = current();
  const pp = pretendOf(p);
  const shaking = pp ? !!pp.vibrationActuator.playing : (rumbling.get(selected) || 0) > Date.now();
  picture.update(p?.state, {
    light: pp ? pp.swapped && pp.pretendMode === 'D' : !!p?.swapHint,
    rumbling: shaking,
    local: pp ? { vibration: false, mode: false } : {},
  });
  const o = flights.get(selected)?.out || { roll: 0, pitch: 0, rudder: 0, brakeLeft: 0, brakeRight: 0, lookX: 0, lookY: 0, trim: { elevator: 0, rudder: 0 }, flaps: 0, gear: 'down', lights: false };
  flightView.draw(o);
  $('readout').innerHTML = `<dt>Roll</dt><dd>${bar(o.roll)}</dd><dt>Pitch</dt><dd>${bar(o.pitch)}</dd><dt>Rudder</dt><dd>${bar(o.rudder)}</dd>` +
    `<dt>Brakes</dt><dd>L ${o.brakeLeft.toFixed(2)} · R ${o.brakeRight.toFixed(2)}</dd><dt>Look</dt><dd>${fmt(o.lookX)}, ${fmt(o.lookY)}</dd>` +
    `<dt>Trim</dt><dd>elevator ${fmt(o.trim.elevator)} · rudder ${fmt(o.trim.rudder)}</dd><dt>Flaps</dt><dd>${o.flaps} of 3</dd>` +
    `<dt>Gear</dt><dd>${o.gear}</dd><dt>Lights</dt><dd>${o.lights ? 'on' : 'off'}</dd>`;
  // hints: asleep, MODE swapped
  let hint = '';
  if (p && p.source !== 'pretend' && p.mayBeAsleep()) hint = `No change for ${Math.round(p.idleSeconds())} s: the pad may be asleep. Press any button to wake it.`;
  else if (p?.swapHint && !pp) hint = 'The left stick only reads full-or-nothing: the MODE light may be on (left stick and D-pad swapped). Press MODE once.';
  $('modeHint').hidden = !hint; $('modeHint').textContent = hint;
  for (const tab of document.querySelectorAll('#tabs .tab')) {
    const tp = pads.bySlot(Number(tab.dataset.slot));
    tab.classList.toggle('asleep', !!tp && tp.source !== 'pretend' && tp.idleSeconds() >= IDLE_HINT_SECONDS);
  }
  requestAnimationFrame(frame);
}

function refreshAll() { refreshTabs(); refreshMode(); refreshStatus(); refreshProfiles(); }

// ------------------------------------------------------------------ start
window.demo = { pads, pretendPads, store, log, flights, picture, flightView, select, addPretend, removePretend, current, showPane, version: VERSION, lastCopied: '' };
$('noHid').hidden = !!realNav.hid;
$('connectHid').disabled = !realNav.hid;
say(`AvioWeave Gamepad ${VERSION}. WebHID ${realNav.hid ? 'available' : 'not available'}; Gamepad API ${typeof realNav.getGamepads === 'function' ? 'available' : 'not available'}.`);
addEventListener('gamepadconnected', (e) => say(`The browser announced a gamepad at index ${e.gamepad.index}: "${e.gamepad.id}".`));
addEventListener('gamepaddisconnected', (e) => say(`The browser says gamepad ${e.gamepad.index} went away.`));
pads.watchHid();
pads.reconnectHid().catch(() => {});
pads.poll();
if (params.get('pretend') !== '0' && !pads.list.length) {
  const n = Math.max(1, Math.min(MAX_PADS, Number(params.get('pads')) || 1));
  for (let i = 0; i < n; i++) addPretend('D');
}
refreshAll();
requestAnimationFrame(frame);
