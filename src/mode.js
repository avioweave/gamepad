// mode.js - which mode is the pad in? Read from what the browser says, and explained in plain words.
//
// Browsers put the USB ids in the Gamepad API's `id` string, each in its own format (Gamepad spec: the format is up
// to the browser). Seen in public lists of real id strings:
//   Chrome / Edge:   "<name> (STANDARD GAMEPAD Vendor: 046d Product: c219)"   ("STANDARD GAMEPAD " only if mapped)
//   Chrome, XInput:  "<name> (XInput STANDARD GAMEPAD)"                       (Windows: no ids at all)
//   Firefox:         "046d-c219-<name>"     and just "xinput" for XInput pads on Windows
//   Safari:          "46d-c219-<name>"      (no leading zeros)
// A WebHID device carries vendorId / productId directly.
import { VENDOR_ID, X_MODE_PRODUCT_ID, D_MODE_PRODUCT_ID, hex4 } from './protocol.js';

/** Parse a Gamepad id string -> { vendorId, productId, name, xinput } (ids null when the string has none). */
export function parseGamepadId(id) {
  const s = String(id ?? '').trim();
  let m = s.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (m) {
    const inner = m[2];
    const v = inner.match(/vendor:?\s*([0-9a-f]{1,4})\b/i), p = inner.match(/product:?\s*([0-9a-f]{1,4})\b/i);
    return { vendorId: v ? parseInt(v[1], 16) : null, productId: p ? parseInt(p[1], 16) : null, name: m[1].trim(), xinput: /xinput/i.test(inner) };
  }
  m = s.match(/^([0-9a-f]{1,4})-([0-9a-f]{1,4})-\s*(.*)$/i);
  if (m) return { vendorId: parseInt(m[1], 16), productId: parseInt(m[2], 16), name: m[3].trim(), xinput: false };
  return { vendorId: null, productId: null, name: s, xinput: /^xinput$/i.test(s) };
}

/**
 * The pad's mode from ids: 'X', 'D', 'xinput-unknown' (an XInput pad the browser hides the ids of: could be this pad
 * in X mode, could be another controller), or null (not this pad).
 */
export function modeFromIds({ vendorId, productId, xinput } = {}) {
  if (vendorId === VENDOR_ID && productId === D_MODE_PRODUCT_ID) return 'D';
  if (vendorId === VENDOR_ID && productId === X_MODE_PRODUCT_ID) return 'X';
  if (xinput && vendorId == null) return 'xinput-unknown';
  return null;
}

/**
 * Everything the page needs to tell the user about the mode, from a Gamepad (or { id, mapping }), a HIDDevice, or a
 * pretend pad. Returns { mode, source, vendorId, productId, ids, title, text, switchHelp }.
 */
export function detectMode(pad) {
  if (!pad) return describeMode({ mode: null, source: 'none' });
  if (typeof pad.vendorId === 'number' && 'collections' in pad) {
    return describeMode({ mode: modeFromIds(pad), source: 'webhid', vendorId: pad.vendorId, productId: pad.productId, pretend: !!pad.pretend });
  }
  if (pad.pretend) return describeMode({ mode: pad.pretendMode || 'D', source: 'pretend', vendorId: VENDOR_ID, productId: pad.pretendMode === 'X' ? X_MODE_PRODUCT_ID : D_MODE_PRODUCT_ID, pretend: true });
  const ids = parseGamepadId(pad.id);
  return describeMode({ mode: modeFromIds(ids), source: 'gamepad', vendorId: ids.vendorId, productId: ids.productId, mapping: pad.mapping });
}

/** What the X/D switch does, in plain words (shown under the mode line and in the Legend). */
export const SWITCH_HELP = 'The small slide switch on the edge of the pad picks how it talks to the computer. ' +
  'X makes it act like a console controller: some browsers and computers can read it, but a Mac usually cannot without extra drivers, and WebHID never can. ' +
  'D makes it an ordinary USB gamepad that every browser can read, and that "Connect (WebHID)" can open. ' +
  'Slide it while the pad is awake, then press any button; the browser sees a new device each time you switch.';

export function describeMode({ mode, source, vendorId = null, productId = null, mapping, pretend = false }) {
  const ids = vendorId != null && productId != null ? `${hex4(vendorId)}:${hex4(productId)}` : 'not given by the browser';
  const out = { mode, source, vendorId, productId, ids, pretend, switchHelp: SWITCH_HELP };
  const via = source === 'webhid' ? 'WebHID' : source === 'gamepad' ? 'the Gamepad API' : 'the Gamepad API (a pretend pad made up by this page)';
  if (mode === 'D') {
    out.title = pretend ? 'D mode (pretend)' : 'D mode';
    out.text = `The switch is on D: a plain USB gamepad, read through ${via}. The triggers are on/off only in this mode, and the MODE button swaps the left stick and the D-pad (its light is on while swapped).` +
      (source === 'gamepad' && mapping !== 'standard' ? ' This browser does not map it to the standard layout, so the library uses the D-mode button order.' : '');
  } else if (mode === 'X') {
    out.title = pretend ? 'X mode (pretend)' : 'X mode';
    out.text = `The switch is on X: it acts like a console controller, read through ${via}. The triggers are analog here. WebHID cannot open it in this mode; slide the switch to D for that.`;
  } else if (mode === 'xinput-unknown') {
    out.title = 'An XInput controller';
    out.text = 'The browser reports a console-style (XInput) controller and hides its USB ids. If it is this pad, its switch is on X.';
  } else if (source === 'none') {
    out.title = 'No pad yet';
    out.text = 'Plug in the receiver, slide the switch to D, and press a button on the pad. Nothing showing? See "Ask the device".';
  } else {
    out.title = 'Some other controller';
    out.text = `Not this pad (ids ${ids}). It is still read through the standard layout when the browser provides one.`;
  }
  return out;
}

/**
 * MODE button hint (D mode). With the MODE light on, the left stick and the D-pad trade places: the stick moves the
 * D-pad and the D-pad sends full left/right/up/down on the left stick. Given recent left-stick samples, a stick that
 * only ever reads -1, 0 or +1 looks like the D-pad is driving it. Returns true when at least `min` moving samples
 * were all full-scale. A guess: NOT YET SEEN on a real pad.
 */
export function looksSwapped(samples, min = 6) {
  const moving = (samples || []).filter(([x, y]) => Math.abs(x) > 0.05 || Math.abs(y) > 0.05);
  if (moving.length < min) return false;
  const digital = (v) => Math.abs(v) < 0.02 || Math.abs(Math.abs(v) - 1) < 0.02;
  return moving.every(([x, y]) => digital(x) && digital(y));
}
