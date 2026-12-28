// pretend.js - pretend gamepads, so the demo and the tests work with no hardware.
//
// createPretendGamepad() looks like what navigator.getGamepads() returns (id, index, mapping 'standard', buttons,
// axes, timestamp, vibrationActuator) and has handles to move it. Its switch can be set to 'X' or 'D' like the real
// pad: in D mode the triggers are only on/off and the center button does nothing, as on the real pad; `swapped`
// imitates the MODE light (the left stick and the D-pad trade places).
//
// createPretendHidDevice() looks like a WebHID HIDDevice in D mode, with the public D-mode description, and sends
// input reports built from that description. It records every report sent to it (rumble experiment).
//
// createPretendNavigator() bundles them: { getGamepads(), hid: { requestDevice, getDevices, ... } }.
import { STANDARD_BUTTONS, STANDARD_AXES, VENDOR_ID, X_MODE_PRODUCT_ID, D_MODE_PRODUCT_ID, hex4 } from './protocol.js';
import { dModeCollections, D_MODE_IDENTITY } from './descriptors.js';
import { inputLayout, encodeReport } from './hid-layout.js';
import { dpadDirection, setDpad } from './read.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));

/** The pretend pad's controls, shared by both pretend kinds: sticks, triggers and buttons by name. */
function createControls() {
  return {
    sticks: { left: [0, 0], right: [0, 0] },
    triggers: { left: 0, right: 0 },
    held: new Set(),
  };
}

export function createPretendGamepad({ index = 0, mode = 'D', name = 'Pretend pad' } = {}) {
  const c = createControls();
  let timestamp = 0;
  const effects = [];
  const pad = {
    pretend: true,
    get pretendMode() { return mode; },
    set pretendMode(m) { mode = m === 'X' ? 'X' : 'D'; touch(); },
    swapped: false,                         // MODE light on (D mode): left stick and D-pad trade places
    vibrationOn: true,                      // the pad's VIBRATION button (the computer never hears it)
    index,
    connected: true,
    mapping: 'standard',
    get id() { return `${name} (STANDARD GAMEPAD Vendor: ${hex4(VENDOR_ID)} Product: ${hex4(mode === 'X' ? X_MODE_PRODUCT_ID : D_MODE_PRODUCT_ID)})`; },
    get timestamp() { return timestamp; },
    get buttons() { return buttons(); },
    get axes() { return axes(); },
    vibrationActuator: {
      type: 'dual-rumble',
      effects: ['dual-rumble'],
      playing: null,
      async playEffect(type, params = {}) {
        if (type !== 'dual-rumble') throw new DOMException(`Unsupported effect ${type}`, 'NotSupportedError');
        effects.push({ type, ...params });
        // like the real pad's VIBRATION button: with it off the motors stay still, and the browser cannot tell
        if (pad.vibrationOn) this.playing = { ...params, until: Date.now() + (params.duration || 0) };
        await new Promise((r) => setTimeout(r, Math.min(params.duration || 0, 2000)));
        this.playing = null;
        return 'complete';
      },
      async reset() { this.playing = null; return 'complete'; },
    },
    effects,
    /** Hold or release a button by name ('a', 'lb', 'up' ...). */
    press(id, down = true) { if (down) c.held.add(id); else c.held.delete(id); touch(); },
    /** Move a stick: 'left' | 'right', x and y in -1..1 (up = -1). */
    stick(which, x, y) { c.sticks[which] = [clamp(x, -1, 1), clamp(y, -1, 1)]; touch(); },
    /** Squeeze a trigger: 'left' | 'right', 0..1 (D mode: on above halfway, else off). */
    trigger(which, v) { c.triggers[which] = clamp(v, 0, 1); touch(); },
    /** Point the D-pad: 'up', 'down-left', 'center' ... */
    dpad(dir) { for (const d of ['up', 'down', 'left', 'right']) c.held.delete(d); const b = {}; setDpad(b, dir); for (const d in b) if (b[d]) c.held.add(d); touch(); },
    reset() { c.held.clear(); c.sticks.left = [0, 0]; c.sticks.right = [0, 0]; c.triggers.left = c.triggers.right = 0; touch(); },
    controls: c,
  };
  function touch() { timestamp += 1; }

  function effective() {
    // MODE light on (D mode only): the D-pad drives the left stick at full scale, and the left stick drives the D-pad
    const held = new Set(c.held);
    let left = c.sticks.left;
    if (mode === 'D' && pad.swapped) {
      const b = {}; for (const d of ['up', 'down', 'left', 'right']) { b[d] = held.has(d); held.delete(d); }
      left = [b.left ? -1 : b.right ? 1 : 0, b.up ? -1 : b.down ? 1 : 0];
      const [x, y] = c.sticks.left;
      const s = {}; setDpad(s, Math.hypot(x, y) < 0.5 ? 'center' : dirOf(x, y));
      for (const d in s) if (s[d]) held.add(d);
    }
    return { held, left };
  }
  function buttons() {
    const { held } = effective();
    return STANDARD_BUTTONS.map((id) => {
      let value = held.has(id) ? 1 : 0;
      if (id === 'lt' || id === 'rt') {
        const t = c.triggers[id === 'lt' ? 'left' : 'right'];
        value = Math.max(value, mode === 'D' ? (t > 0.5 ? 1 : 0) : t);
      }
      if (id === 'guide' && mode === 'D') value = 0;   // the center button has no function in D mode
      return { pressed: value > 0.5, touched: value > 0, value };
    });
  }
  function axes() {
    const { left } = effective();
    return STANDARD_AXES.map((id) => ({ leftX: left[0], leftY: left[1], rightX: c.sticks.right[0], rightY: c.sticks.right[1] }[id]));
  }
  return pad;
}

/** Eight-way direction of a stick position. */
function dirOf(x, y) {
  const a = (Math.atan2(x, -y) * 180) / Math.PI;     // 0 = up, clockwise
  return ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'][((Math.round(a / 45) % 8) + 8) % 8];
}

/** A pretend D-mode HIDDevice built from the public description. */
export function createPretendHidDevice({ name = D_MODE_IDENTITY.productName, reportOnOpen = true } = {}) {
  const collections = dModeCollections();
  const layout = inputLayout(collections);
  const c = createControls();
  const sent = [];
  const d = new EventTarget();
  Object.assign(d, {
    pretend: true,
    vendorId: D_MODE_IDENTITY.vendorId, productId: D_MODE_IDENTITY.productId, productName: name,
    collections, opened: false, sent,
    async open() { this.opened = true; if (reportOnOpen) setTimeout(() => send(), 0); },
    async close() { this.opened = false; },
    async forget() { this.opened = false; },
    async sendReport(reportId, data) { if (!this.opened) throw new DOMException('The device must be opened first.', 'InvalidStateError'); sent.push({ reportId, bytes: Array.from(new Uint8Array(data.buffer ? data.buffer.slice(data.byteOffset ?? 0, (data.byteOffset ?? 0) + data.byteLength) : data)) }); },
    async sendFeatureReport() { throw new DOMException('Not supported by this pretend device.', 'NotSupportedError'); },
    async receiveFeatureReport() { throw new DOMException('Not supported by this pretend device.', 'NotSupportedError'); },
    press(id, down = true) { if (down) c.held.add(id); else c.held.delete(id); send(); },
    stick(which, x, y) { c.sticks[which] = [clamp(x, -1, 1), clamp(y, -1, 1)]; send(); },
    trigger(which, v) { c.triggers[which] = clamp(v, 0, 1); send(); },
    dpad(dir) { for (const k of ['up', 'down', 'left', 'right']) c.held.delete(k); const b = {}; setDpad(b, dir); for (const k in b) if (b[k]) c.held.add(k); send(); },
    /** The bytes the next input report would carry (report id 1 stripped, as WebHID does). */
    bytes() { return build(); },
    controls: c,
  });
  const toRaw = (v) => Math.round(((clamp(v, -1, 1) + 1) / 2) * 255);
  function build() {
    const BUTTON_NUMBER = { x: 1, a: 2, b: 3, y: 4, lb: 5, rb: 6, lt: 7, rt: 8, back: 9, start: 10, ls: 11, rs: 12 };
    const buttons = new Set();
    for (const id of c.held) if (BUTTON_NUMBER[id]) buttons.add(BUTTON_NUMBER[id]);
    if (c.triggers.left > 0.5) buttons.add(7);
    if (c.triggers.right > 0.5) buttons.add(8);
    const b = {}; for (const k of ['up', 'down', 'left', 'right']) b[k] = c.held.has(k);
    return encodeReport(layout, 1, {
      raw: { X: toRaw(c.sticks.left[0]), Y: toRaw(c.sticks.left[1]), Z: toRaw(c.sticks.right[0]), Rz: toRaw(c.sticks.right[1]) },
      hats: { Hat: dpadDirection(b) },
      buttons,
    });
  }
  function send() {
    if (!d.opened) return;
    const data = new DataView(build().buffer);
    d.dispatchEvent(Object.assign(new Event('inputreport'), { device: d, reportId: 1, data }));
  }
  return d;
}

/**
 * A pretend `navigator` piece: { getGamepads(), hid }. `gamepads` is a live array (put pretend gamepads at their
 * index); `hidDevices` are handed out by requestDevice() in order.
 */
export function createPretendNavigator({ gamepads = [], hidDevices = [] } = {}) {
  const granted = new Set();
  const hid = new EventTarget();
  Object.assign(hid, {
    async requestDevice({ filters = [] } = {}) {
      const match = (dev) => !filters.length || filters.some((f) => (f.vendorId == null || f.vendorId === dev.vendorId) && (f.productId == null || f.productId === dev.productId));
      const next = hidDevices.find((dev) => !granted.has(dev) && match(dev));
      if (!next) return [];
      granted.add(next);
      return [next];
    },
    async getDevices() { return [...granted]; },
  });
  return { gamepads, hidDevices, getGamepads: () => gamepads.slice(), hid };
}
