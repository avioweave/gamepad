// pads.js - finding and following up to three pads (one per receiver), from the Gamepad API, WebHID or pretend.
//
//   const pads = new Pads();                      // navigator by default; pass { navigator } for tests
//   pads.addEventListener('connect', (e) => e.detail.pad);
//   pads.addEventListener('change', (e) => e.detail);   // from any pad
//   pads.start();                                 // polls the Gamepad API every animation frame
//   await pads.connectHid();                      // D mode only: the browser's chooser, then the pad's own description
//
// Each receiver shows up as its own device, so three pads with three receivers are three entries. Slots 1-3 are
// handed out in the order pads appear and kept while a pad stays connected.
//
// One pad can be visible twice in D mode (the Gamepad API and WebHID both see it). While any pad is open through
// WebHID, D-mode entries from the Gamepad API are left out so nothing is counted twice; with three identical pads
// the page cannot tell which Gamepad entry is which HID device.
import { FILTERS, MAX_PADS, toHex } from './protocol.js';
import { Pad } from './pad.js';
import { readGamepad, readHidReport } from './read.js';
import { inputLayout } from './hid-layout.js';
import { checkDModeLayout, controlReport, hasGamepadCollection } from './descriptors.js';
import { detectMode } from './mode.js';

export class Pads extends EventTarget {
  constructor({ navigator: nav = globalThis.navigator, max = MAX_PADS, calibrationFor = null } = {}) {
    super();
    this.nav = nav;
    this.max = max;
    this.list = [];                 // Pad objects, any source
    this.calibrationFor = calibrationFor;   // (slot) => calibration or null
    this._timer = null;
  }

  get hidSupported() { return !!this.nav?.hid; }
  get gamepadSupported() { return typeof this.nav?.getGamepads === 'function'; }
  bySlot(slot) { return this.list.find((p) => p.slot === slot) || null; }

  _freeSlot() {
    for (let s = 1; s <= this.max; s++) if (!this.bySlot(s)) return s;
    return 0;
  }
  _emit(type, detail) { this.dispatchEvent(Object.assign(new Event(type), { detail })); }
  log(text, pad = null) { this._emit('log', { text, pad }); }

  _add(source, device, extra = {}) {
    const slot = this._freeSlot();
    if (!slot) { this.log(`A ${source} pad was found but all ${this.max} places are taken; it is ignored.`); return null; }
    const pad = new Pad({ source, slot, device, calibration: this.calibrationFor?.(slot) || null, ...extra });
    pad.addEventListener('change', (e) => this._emit('change', e.detail));
    this.list.push(pad);
    this._emit('connect', { pad });
    return pad;
  }
  _remove(pad, why = 'disconnected') {
    this.list = this.list.filter((p) => p !== pad);
    this._emit('disconnect', { pad, why });
  }

  /** Read the Gamepad API once: new pads connect, gone ones disconnect, known ones update. */
  poll(now = Date.now()) {
    if (!this.gamepadSupported) return;
    const hidOpen = this.list.some((p) => p.source === 'webhid');
    const found = [];
    for (const gp of this.nav.getGamepads() || []) {
      if (!gp || gp.connected === false) continue;
      const mode = detectMode(gp);
      if (hidOpen && mode.mode === 'D' && !gp.pretend) continue;
      found.push({ gp, mode, key: `${gp.index}|${gp.id}` });
    }
    // gone pads leave first, so their slots are free for pads that appear in the same poll
    const seen = new Set(found.map((f) => f.key));
    for (const p of [...this.list]) if (p.source !== 'webhid' && !seen.has(p.userData.gpKey)) this._remove(p);
    for (const { gp, mode, key } of found) {
      let pad = this.list.find((p) => p.source !== 'webhid' && p.userData.gpKey === key);
      if (!pad) {
        pad = this._add(gp.pretend ? 'pretend' : 'gamepad', gp);
        if (!pad) continue;
        pad.userData.gpKey = key;
      }
      pad.device = gp;                       // Chrome hands out a fresh snapshot every poll
      if (pad.userData.ts === gp.timestamp && gp.timestamp) continue;
      pad.userData.ts = gp.timestamp;
      pad.update(readGamepad(gp, mode.mode), now);
    }
  }

  /** Poll every animation frame (or every 16 ms where there are no frames). Returns a stop function. */
  start() {
    this.stop();
    const raf = globalThis.requestAnimationFrame;
    const tick = () => { this.poll(); this._timer = raf ? raf(tick) : setTimeout(tick, 16); };
    tick();
    return () => this.stop();
  }
  stop() {
    if (this._timer == null) return;
    (globalThis.cancelAnimationFrame && globalThis.requestAnimationFrame ? globalThis.cancelAnimationFrame : clearTimeout)(this._timer);
    this._timer = null;
  }

  /** WebHID (D mode): show the browser's chooser, open the picked pad, read it by its own description. */
  async connectHid() {
    if (!this.hidSupported) throw new Error('This browser has no WebHID. Use Chrome or Edge on a computer, or read the pad through the Gamepad API.');
    const devices = await this.nav.hid.requestDevice({ filters: FILTERS });
    if (!devices?.length) return null;
    return this.openHid(devices[0]);
  }

  /** Open pads this page was already allowed to use (after a reload). */
  async reconnectHid() {
    if (!this.hidSupported) return [];
    const out = [];
    for (const d of await this.nav.hid.getDevices()) {
      if (FILTERS.some((f) => f.vendorId === d.vendorId && f.productId === d.productId) && !this.list.some((p) => p.device === d)) {
        const p = await this.openHid(d).catch(() => null);
        if (p) out.push(p);
      }
    }
    return out;
  }

  async openHid(device) {
    if (this.list.some((p) => p.device === device)) return this.list.find((p) => p.device === device);
    if (!hasGamepadCollection(device.collections)) this.log(`${device.productName || 'This device'} does not describe itself as a gamepad; reading it anyway.`);
    if (!device.opened) await device.open();
    const layout = inputLayout(device.collections);
    const check = checkDModeLayout(device.collections);
    const pad = this._add('webhid', device);
    if (!pad) { await device.close().catch(() => {}); return null; }
    pad.userData.layout = layout;
    pad.userData.check = check;
    pad.userData.controlReportId = controlReport(layout)?.reportId ?? null;
    for (const note of check.notes) this.log(note, pad);
    const onReport = (e) => {
      const bytes = new Uint8Array(e.data.buffer, e.data.byteOffset || 0, e.data.byteLength);
      pad.lastReport = { reportId: e.reportId, bytes: Uint8Array.from(bytes) };
      pad.reports++;
      this._emit('report', { pad, reportId: e.reportId, bytes: pad.lastReport.bytes, hex: toHex(bytes) });
      const r = readHidReport(layout, e.reportId, bytes);
      if (r && e.reportId === pad.userData.controlReportId) pad.update(r.reading);
    };
    device.addEventListener('inputreport', onReport);
    pad.userData.unlisten = () => device.removeEventListener('inputreport', onReport);
    return pad;
  }

  /** Stop reading a pad (WebHID: close it; `forget` also drops the browser's permission). */
  async close(pad, { forget = false } = {}) {
    if (pad.source === 'webhid') {
      pad.userData.unlisten?.();
      await pad.device.close?.().catch(() => {});
      if (forget) await pad.device.forget?.().catch(() => {});
    }
    this._remove(pad, forget ? 'forgotten' : 'closed');
  }

  /** WebHID unplug events (the receiver was pulled out). */
  watchHid() {
    if (!this.hidSupported || !this.nav.hid.addEventListener) return;
    this.nav.hid.addEventListener('disconnect', (e) => {
      const pad = this.list.find((p) => p.device === e.device);
      if (pad) { pad.userData.unlisten?.(); this._remove(pad, 'unplugged'); }
    });
  }
}
