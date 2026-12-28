// pad.js - one gamepad: its latest reading, cleaned up (calibration, then dead zones), what changed, and rumble.
// A Pad does not know how its readings arrive; pads.js feeds it from the Gamepad API, WebHID or a pretend pad.
//
//   pad.addEventListener('change', (e) => e.detail.pressed  // ['a'] buttons that went down this reading
//                                         e.detail.released // buttons that came up
//                                         e.detail.state)   // { axes, buttons } after dead zones
import { BUTTON_IDS, AXIS_IDS, IDLE_HINT_SECONDS } from './protocol.js';
import { emptyReading } from './read.js';
import { radialDeadzone, triggerDeadzone, calibrateAxis, DEFAULT_DEADZONES } from './axes.js';
import { detectMode, looksSwapped } from './mode.js';
import { rumbleGamepad, rumbleExperimentHid } from './rumble.js';

const SIGNIFICANT = 0.01;    // an axis "moved" (for the log and the idle timer) when it changes by 1% or more

export class Pad extends EventTarget {
  /**
   * @param {object} o
   * @param {'gamepad'|'webhid'|'pretend'} o.source  how readings arrive
   * @param {number} o.slot      1..3, the pad's place on the page
   * @param {object} o.device    the Gamepad, HIDDevice or pretend pad (for mode, Ask the device and rumble)
   */
  constructor({ source, slot, device, deadzones = DEFAULT_DEADZONES, calibration = null, now = Date.now() }) {
    super();
    this.source = source;
    this.slot = slot;
    this.device = device;
    this.deadzones = { ...DEFAULT_DEADZONES, ...deadzones };
    this.calibration = calibration;           // { leftX: { center, min, max }, ... } or null
    this.raw = emptyReading();                // straight from the device, -1..1
    this.state = emptyReading();              // after calibration and dead zones
    this.mode = detectMode(device);
    this.lastChange = now;
    this.lastReport = null;                   // WebHID: { reportId, bytes } of the last input report
    this.reports = 0;
    this._leftSamples = [];
    this.userData = {};
  }

  get key() { return `${this.source}:${this.slot}`; }
  get label() { return `Pad ${this.slot}`; }

  /** Feed one raw reading. Emits 'change' when a button changed or an axis moved; returns the detail or null. */
  update(raw, now = Date.now()) {
    const before = this.state;
    this.raw = raw;
    this.state = this.clean(raw);
    const pressed = [], released = [], moved = [];
    for (const id of BUTTON_IDS) {
      if (this.state.buttons[id] && !before.buttons[id]) pressed.push(id);
      else if (!this.state.buttons[id] && before.buttons[id]) released.push(id);
    }
    for (const id of AXIS_IDS) if (Math.abs(this.state.axes[id] - before.axes[id]) >= SIGNIFICANT) moved.push(id);
    if (this.mode.mode === 'D' && (Math.abs(raw.axes.leftX) > 0.05 || Math.abs(raw.axes.leftY) > 0.05)) {
      this._leftSamples.push([raw.axes.leftX, raw.axes.leftY]);
      if (this._leftSamples.length > 20) this._leftSamples.shift();
    }
    if (!pressed.length && !released.length && !moved.length) return null;
    this.lastChange = now;
    const detail = { pad: this, pressed, released, moved, state: this.state };
    this.dispatchEvent(Object.assign(new Event('change'), { detail }));
    return detail;
  }

  /** Calibration, then the radial stick dead zone and the trigger dead zone. */
  clean(raw) {
    const c = this.calibration || {};
    const a = {};
    for (const id of ['leftX', 'leftY', 'rightX', 'rightY']) a[id] = calibrateAxis(raw.axes[id], c[id]);
    const [lx, ly] = radialDeadzone(a.leftX, a.leftY, this.deadzones.stick, this.deadzones.outer);
    const [rx, ry] = radialDeadzone(a.rightX, a.rightY, this.deadzones.stick, this.deadzones.outer);
    return {
      axes: { leftX: lx, leftY: ly, rightX: rx, rightY: ry, leftTrigger: triggerDeadzone(raw.axes.leftTrigger, this.deadzones.trigger), rightTrigger: triggerDeadzone(raw.axes.rightTrigger, this.deadzones.trigger) },
      buttons: { ...raw.buttons },
    };
  }

  /** Seconds since anything changed. A wireless pad goes to sleep when left alone (press a button to wake it). */
  idleSeconds(now = Date.now()) { return Math.max(0, (now - this.lastChange) / 1000); }
  mayBeAsleep(now = Date.now()) { return this.idleSeconds(now) >= IDLE_HINT_SECONDS; }

  /** D mode: true when the left stick looks like it is being driven by the D-pad (MODE light on). A guess. */
  get swapHint() { return looksSwapped(this._leftSamples); }

  /** Can this pad be asked to rumble through the Gamepad API? (The browser decides; see rumble.js.) */
  get canRumble() { return !!this.device?.vibrationActuator; }

  /** Rumble through the Gamepad API (or the pretend pad). Resolves to { ok, path, result | reason }. */
  rumble(opts = {}) {
    if (this.source === 'webhid') return Promise.resolve({ ok: false, path: 'webhid', reason: 'The Gamepad API rumble does not reach a pad opened with WebHID; use the Experiment button.' });
    return rumbleGamepad(this.device, opts);
  }

  /** D mode over WebHID only: try the experimental rumble report. Resolves to { ok, steps: [...] }. */
  rumbleExperiment(opts = {}) {
    if (this.source !== 'webhid') return Promise.resolve({ ok: false, steps: ['The experiment needs the pad opened with "Connect (WebHID)" in D mode.'] });
    return rumbleExperimentHid(this.device, opts);
  }
}
