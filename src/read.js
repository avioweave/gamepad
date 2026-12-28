// read.js - one reading of the pad, from either path, in the same shape:
//   { axes: { leftX, leftY, rightX, rightY, leftTrigger, rightTrigger }, buttons: { a: true, ... } }
// Sticks are -1..1 (up / left = -1), triggers 0..1, buttons true while held. Raw: no dead zones or calibration yet
// (pad.js adds those).
import {
  BUTTON_IDS, STANDARD_BUTTONS, STANDARD_AXES, D_MODE_BUTTONS, D_MODE_AXES, D_MODE_RAW_GAMEPAD,
} from './protocol.js';
import { decodeReport, hatDirection } from './hid-layout.js';

export function emptyReading() {
  const buttons = {};
  for (const id of BUTTON_IDS) buttons[id] = false;
  return { axes: { leftX: 0, leftY: 0, rightX: 0, rightY: 0, leftTrigger: 0, rightTrigger: 0 }, buttons };
}

/** D-pad direction ('up', 'down-left', 'center' ...) -> sets the four D-pad buttons. */
export function setDpad(buttons, dir) {
  const d = String(dir || 'center');
  buttons.up = d.startsWith('up');
  buttons.down = d.startsWith('down');
  buttons.left = d.endsWith('left');
  buttons.right = d.endsWith('right');
}

/** The direction the four D-pad buttons make ('center' when none). */
export function dpadDirection(b) {
  const v = b.up && !b.down ? 'up' : b.down && !b.up ? 'down' : '';
  const h = b.left && !b.right ? 'left' : b.right && !b.left ? 'right' : '';
  return v && h ? `${v}-${h}` : v || h || 'center';
}

const HAT_ORDER = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'];
/** Chromium reports a HID hat as one axis: -1 + 2*i/7 for direction i (0 = up, clockwise); about 1.29 = centered. */
export function gamepadHat(v) {
  if (!Number.isFinite(v) || v < -1.05 || v > 1.05) return 'center';
  return HAT_ORDER[Math.max(0, Math.min(7, Math.round(((v + 1) * 7) / 2)))];
}
export function gamepadHatValue(dir) {
  const i = HAT_ORDER.indexOf(dir);
  return i < 0 ? 9 / 7 : -1 + (2 * i) / 7;   // centered: 9/7, about 1.29 (outside -1..1)
}

const pressed = (b) => !!b && (b.pressed || (typeof b === 'number' ? b > 0.5 : b.value > 0.5));
const val = (b) => (b == null ? 0 : typeof b === 'number' ? b : Number(b.value) || (b.pressed ? 1 : 0));
const num = (v) => (Number.isFinite(v) ? v : 0);

/**
 * Read a Gamepad API object. Uses the browser's standard layout when it gives one (mapping === 'standard');
 * otherwise, when `mode` is 'D', the D-mode button order (HID button n = buttons[n - 1]) and Chromium's axis
 * placement; anything else is read as if it were standard (best effort).
 */
export function readGamepad(gp, mode = null) {
  const r = emptyReading();
  if (!gp) return r;
  const btn = gp.buttons || [], ax = gp.axes || [];
  if (gp.mapping === 'standard' || mode !== 'D') {
    STANDARD_BUTTONS.forEach((id, i) => { r.buttons[id] = pressed(btn[i]); });
    STANDARD_AXES.forEach((id, i) => { r.axes[id] = num(ax[i]); });
    r.axes.leftTrigger = Math.max(0, Math.min(1, val(btn[6])));
    r.axes.rightTrigger = Math.max(0, Math.min(1, val(btn[7])));
    return r;
  }
  for (const [n, id] of Object.entries(D_MODE_BUTTONS)) r.buttons[id] = pressed(btn[Number(n) - 1]);
  for (const [id, i] of Object.entries(D_MODE_RAW_GAMEPAD.axes)) r.axes[id] = num(ax[i]);
  setDpad(r.buttons, gamepadHat(ax[D_MODE_RAW_GAMEPAD.hatAxis]));
  r.axes.leftTrigger = r.buttons.lt ? 1 : 0;
  r.axes.rightTrigger = r.buttons.rt ? 1 : 0;
  return r;
}

/**
 * A raw HID axis value -> -1..1 across its logical range. An 8-bit axis (0..255) has no exact middle, so the value
 * just above halfway (128) is 0, the steps below it reach -1 at the minimum, and the steps above reach +1 at the
 * maximum: a centered stick reads exactly 0 and both ends read exactly -1 and +1.
 */
export function hidAxis(v, [min, max]) {
  if (!Number.isFinite(v) || max <= min) return 0;
  const mid = Math.ceil((min + max) / 2);
  const r = v < mid ? (v - mid) / (mid - min) : (v - mid) / Math.max(1, max - mid);
  return Math.max(-1, Math.min(1, r));
}

/**
 * Read one D-mode input report (WebHID), decoded by the pad's own description (`layout` from inputLayout). Returns
 * { reading, decoded } or null when the report id is not a control report.
 */
export function readHidReport(layout, reportId, bytes) {
  const decoded = decodeReport(layout, reportId, bytes);
  if (!decoded) return null;
  const r = emptyReading();
  for (const [name, id] of Object.entries(D_MODE_AXES)) if (name in decoded.raw) r.axes[id] = hidAxis(decoded.raw[name], decoded.ranges[name]);
  for (const [n, id] of Object.entries(D_MODE_BUTTONS)) r.buttons[id] = decoded.buttons.has(Number(n));
  setDpad(r.buttons, decoded.hats.Hat || 'center');
  r.axes.leftTrigger = r.buttons.lt ? 1 : 0;
  r.axes.rightTrigger = r.buttons.rt ? 1 : 0;
  return { reading: r, decoded };
}

export { hatDirection };
