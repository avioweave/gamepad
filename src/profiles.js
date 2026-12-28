// profiles.js - saved mapping profiles and calibrations, kept in the browser (localStorage) under one key.
//
//   const store = createProfileStore();            // localStorage, or memoryStorage() in node / tests
//   store.save({ ...copyProfile(FLIGHT_PRESET, 'My flight'), triggers: 'brakes' });
//   store.setActive(1, 'My flight');               // pad 1 uses it
//   store.active(1)                                // -> that profile (or the preset when none is chosen)
//   store.saveCalibration(1, cal); store.calibration(1)
//
// The preset is built in and cannot be overwritten or deleted; edits are saved under another name.
import { FLIGHT_PRESET, copyProfile, ACTIONS } from './mapping.js';

export const STORAGE_KEY = 'avioweave-gamepad.v1';

/** A Storage-like object kept in memory (for node and tests). */
export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; } };
}

function validProfile(p) {
  if (!p || typeof p.name !== 'string' || !p.name.trim()) throw new Error('A profile needs a name.');
  const out = copyProfile(p, p.name.trim());
  for (const a of Object.keys(out.bindings)) if (!ACTIONS.includes(a)) delete out.bindings[a];
  return out;
}

export function createProfileStore(storage = globalThis.localStorage || memoryStorage(), key = STORAGE_KEY) {
  const read = () => {
    try {
      const d = JSON.parse(storage.getItem(key) || 'null');
      if (d && typeof d === 'object') return { profiles: d.profiles || {}, active: d.active || {}, calibration: d.calibration || {} };
    } catch { /* a damaged entry is ignored (and replaced on the next save) */ }
    return { profiles: {}, active: {}, calibration: {} };
  };
  const write = (d) => storage.setItem(key, JSON.stringify({ version: 1, ...d }));
  return {
    /** Profile names: the preset first, then saved ones in name order. */
    list() { return [FLIGHT_PRESET.name, ...Object.keys(read().profiles).sort()]; },
    get(name) {
      if (name === FLIGHT_PRESET.name) return copyProfile(FLIGHT_PRESET);
      const p = read().profiles[name];
      return p ? copyProfile(p, name) : null;
    },
    save(profile) {
      const p = validProfile(profile);
      if (p.name === FLIGHT_PRESET.name) throw new Error(`"${FLIGHT_PRESET.name}" is built in; save your changes under another name.`);
      const d = read(); d.profiles[p.name] = p; write(d);
      return p;
    },
    remove(name) {
      const d = read();
      if (!d.profiles[name]) return false;
      delete d.profiles[name];
      for (const s of Object.keys(d.active)) if (d.active[s] === name) delete d.active[s];
      write(d); return true;
    },
    setActive(slot, name) {
      const d = read();
      if (name !== FLIGHT_PRESET.name && !d.profiles[name]) throw new Error(`No profile named "${name}".`);
      d.active[String(slot)] = name; write(d);
    },
    activeName(slot) { const n = read().active[String(slot)]; return n && (n === FLIGHT_PRESET.name || read().profiles[n]) ? n : FLIGHT_PRESET.name; },
    active(slot) { return this.get(this.activeName(slot)); },
    calibration(slot) { return read().calibration[String(slot)] || null; },
    saveCalibration(slot, cal) { const d = read(); if (cal) d.calibration[String(slot)] = cal; else delete d.calibration[String(slot)]; write(d); },
    /** Everything, as JSON text (for copying a profile to another computer). */
    exportText() { return JSON.stringify(read(), null, 2); },
  };
}
