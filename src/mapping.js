// mapping.js - what the pad's controls do in a flight simulator: the flight preset, the controls it drives, and Teach
// (press or move a control to bind it to an action).
//
// Actions and what they mean (a newcomer's version is in the README):
//   roll, pitch          the airplane's ailerons and elevator: tilt the wings, nose up / down. Left stick.
//   rudder               the tail's rudder: nose left / right. Right trigger minus left trigger ('rudder' setting).
//   brakeLeft/Right      wheel brakes, each side alone (the 'brakes' trigger setting, instead of rudder).
//   lookX, lookY         turn the pilot's head. Right stick.
//   trimNoseDown/Up      elevator trim: holds a little nose-down / nose-up so you need not hold the stick. D-pad.
//   trimLeft/Right       rudder trim. D-pad left / right.
//   flapsUp/Down         wing flaps, one notch per press (0-3). Shoulder buttons.
//   gear                 landing gear up / down. Y.
//   lights               lights on / off. X.
//   recenterLook         look straight ahead again. Right stick press.

export const AXIS_ACTIONS = ['roll', 'pitch', 'rudder', 'brakeLeft', 'brakeRight', 'lookX', 'lookY'];
export const BUTTON_ACTIONS = ['trimNoseDown', 'trimNoseUp', 'trimLeft', 'trimRight', 'flapsUp', 'flapsDown', 'gear', 'lights', 'recenterLook'];
export const ACTIONS = [...AXIS_ACTIONS, ...BUTTON_ACTIONS];

export const ACTION_TEXT = {
  roll: 'Roll (ailerons): tilt the wings', pitch: 'Pitch (elevator): nose up / down', rudder: 'Rudder: nose left / right',
  brakeLeft: 'Left wheel brake', brakeRight: 'Right wheel brake', lookX: 'Look left / right', lookY: 'Look up / down',
  trimNoseDown: 'Trim nose down', trimNoseUp: 'Trim nose up', trimLeft: 'Rudder trim left', trimRight: 'Rudder trim right',
  flapsUp: 'Flaps up one notch', flapsDown: 'Flaps down one notch', gear: 'Landing gear up / down', lights: 'Lights on / off',
  recenterLook: 'Look straight ahead',
};

/** The flight preset. `triggers` picks what the two triggers do: 'rudder' (one axis) or 'brakes' (two). */
export const FLIGHT_PRESET = Object.freeze({
  name: 'Flight preset',
  preset: true,
  triggers: 'rudder',
  bindings: Object.freeze({
    roll: { axis: 'leftX' },
    pitch: { axis: 'leftY' },                          // pulled back (+1) = nose up
    rudder: { axis: 'rightTrigger', minus: 'leftTrigger' },
    brakeLeft: { axis: 'leftTrigger' },
    brakeRight: { axis: 'rightTrigger' },
    lookX: { axis: 'rightX' },
    lookY: { axis: 'rightY' },
    trimNoseDown: { button: 'up' },
    trimNoseUp: { button: 'down' },
    trimLeft: { button: 'left' },
    trimRight: { button: 'right' },
    flapsUp: { button: 'lb' },
    flapsDown: { button: 'rb' },
    gear: { button: 'y' },
    lights: { button: 'x' },
    recenterLook: { button: 'rs' },
  }),
});

/** A plain, editable copy of a profile (the preset itself never changes). */
export function copyProfile(p = FLIGHT_PRESET, name = p.name) {
  const bindings = {};
  for (const a of ACTIONS) if (p.bindings?.[a]) bindings[a] = { ...p.bindings[a] };
  return { name, triggers: p.triggers === 'brakes' ? 'brakes' : 'rudder', bindings };
}

/** Is an action in use with this profile's trigger setting? (Rudder or brakes, never both from the triggers.) */
export function actionActive(profile, action) {
  const b = profile.bindings?.[action];
  if (!b) return false;
  const usesTrigger = (x) => x && /Trigger$/.test(x);
  if (profile.triggers === 'brakes' && action === 'rudder' && (usesTrigger(b.axis) || usesTrigger(b.minus))) return false;
  if (profile.triggers !== 'brakes' && (action === 'brakeLeft' || action === 'brakeRight') && usesTrigger(b.axis)) return false;
  return true;
}

/** Read one axis action from a cleaned pad state. -1..1 (or 0..1 for brakes / one-sided axes). */
export function axisValue(state, b) {
  if (!b) return 0;
  let v = 0;
  if (b.axis) v = state.axes[b.axis] ?? (state.buttons[b.axis] ? 1 : 0);
  else if (b.button) v = state.buttons[b.button] ? 1 : 0;
  if (b.minus) v -= state.axes[b.minus] ?? (state.buttons[b.minus] ? 1 : 0);
  if (b.invert) v = -v;
  return Math.max(-1, Math.min(1, v));
}

/** Is a button action's control held? (An axis bound to a button action counts past halfway.) */
export function buttonHeld(state, b) {
  if (!b) return false;
  if (b.button) return !!state.buttons[b.button];
  if (b.axis) return Math.abs(state.axes[b.axis] || 0) > 0.5;
  return false;
}

/**
 * The flight controls a profile drives, with memory: trims, flap notch, gear and lights. Call update(state, dt) each
 * frame with the pad's cleaned state and the seconds since the last call.
 *   - Rudder moves at most `rudderRate` per second toward where the triggers say, so on/off triggers (D mode)
 *     still swing the rudder smoothly instead of slamming it.
 *   - A trim button steps `trimStep` per press, and keeps stepping every `repeat` s after being held `delay` s.
 */
export function createFlightControls(profile, { rudderRate = 3, trimStep = 0.02, delay = 0.4, repeat = 0.15, flapNotches = 3 } = {}) {
  const out = { roll: 0, pitch: 0, rudder: 0, brakeLeft: 0, brakeRight: 0, lookX: 0, lookY: 0, trim: { elevator: 0, rudder: 0 }, flaps: 0, gear: 'down', lights: false };
  const held = {}, heldFor = {}, nextRepeat = {};
  const api = {
    profile,
    out,
    setProfile(p) { api.profile = p; },
    /** Returns { out, events } where events are plain sentences for things that just happened ("Gear up"). */
    update(state, dt = 1 / 60) {
      const p = api.profile, events = [];
      const ax = (a) => (actionActive(p, a) ? axisValue(state, p.bindings[a]) : 0);
      out.roll = ax('roll'); out.pitch = ax('pitch'); out.lookX = ax('lookX'); out.lookY = ax('lookY');
      out.brakeLeft = Math.max(0, ax('brakeLeft')); out.brakeRight = Math.max(0, ax('brakeRight'));
      const target = ax('rudder'), step = rudderRate * Math.max(0, dt);
      out.rudder = Math.abs(target - out.rudder) <= step ? target : out.rudder + Math.sign(target - out.rudder) * step;
      for (const a of BUTTON_ACTIONS) {
        const on = actionActive(p, a) && buttonHeld(state, p.bindings[a]);
        const edge = on && !held[a];
        if (on) heldFor[a] = (heldFor[a] || 0) + (held[a] ? dt : 0); else heldFor[a] = 0;
        let fire = edge;
        if (on && !edge && /^trim/.test(a) && heldFor[a] >= delay && heldFor[a] >= (nextRepeat[a] || delay)) { fire = true; nextRepeat[a] = heldFor[a] + repeat; }
        if (edge) nextRepeat[a] = delay;
        held[a] = on;
        if (fire) { const e = act(a); if (e) events.push(e); }
      }
      return { out, events };
    },
    reset() { Object.assign(out, { roll: 0, pitch: 0, rudder: 0, brakeLeft: 0, brakeRight: 0, lookX: 0, lookY: 0, flaps: 0, gear: 'down', lights: false }); out.trim.elevator = out.trim.rudder = 0; },
  };
  const t = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100;
  function act(a) {
    switch (a) {
      case 'trimNoseDown': out.trim.elevator = t(out.trim.elevator - trimStep); return `Elevator trim ${pct(out.trim.elevator)}`;
      case 'trimNoseUp': out.trim.elevator = t(out.trim.elevator + trimStep); return `Elevator trim ${pct(out.trim.elevator)}`;
      case 'trimLeft': out.trim.rudder = t(out.trim.rudder - trimStep); return `Rudder trim ${pct(out.trim.rudder)}`;
      case 'trimRight': out.trim.rudder = t(out.trim.rudder + trimStep); return `Rudder trim ${pct(out.trim.rudder)}`;
      case 'flapsUp': if (out.flaps > 0) { out.flaps--; return `Flaps ${out.flaps}`; } return null;
      case 'flapsDown': if (out.flaps < flapNotches) { out.flaps++; return `Flaps ${out.flaps}`; } return null;
      case 'gear': out.gear = out.gear === 'down' ? 'up' : 'down'; return `Gear ${out.gear}`;
      case 'lights': out.lights = !out.lights; return `Lights ${out.lights ? 'on' : 'off'}`;
      case 'recenterLook': return 'Look ahead';
      default: return null;
    }
  }
  return api;
}
const pct = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

/**
 * Teach: bind an action to whatever the person does next. Call feed(state) with cleaned states; it returns a binding
 * once a control clearly moved from where it was when Teach started, else null.
 *   - axis action: the first stick or trigger moved past `threshold` -> { axis, invert } (invert when it was moved
 *     the "negative" way for a stick, so "push the stick the way that should mean +" works); a button -> { button }
 *   - button action: the first button pressed -> { button }; a trigger squeezed -> { button: 'lt' | 'rt' }
 */
export function createTeacher(action, baseline, { threshold = 0.6 } = {}) {
  const isAxis = AXIS_ACTIONS.includes(action);
  const base = { axes: { ...baseline.axes }, buttons: { ...baseline.buttons } };
  return {
    action,
    feed(state) {
      for (const [id, on] of Object.entries(state.buttons)) {
        if (on && !base.buttons[id]) return { button: id };
        if (!on) base.buttons[id] = false;
      }
      for (const [id, v] of Object.entries(state.axes)) {
        if (Math.abs(v - (base.axes[id] || 0)) < threshold) continue;
        const trig = /Trigger$/.test(id);
        if (!isAxis) return trig ? { button: id === 'leftTrigger' ? 'lt' : 'rt' } : null;
        return trig ? { axis: id } : { axis: id, invert: v < 0 };
      }
      return null;
    },
  };
}

/** Which actions use a given control (to show a binding next to the control in the Legend / tables). */
export function actionsFor(profile, control) {
  return ACTIONS.filter((a) => {
    const b = profile.bindings?.[a];
    return b && (b.axis === control || b.button === control || b.minus === control) && actionActive(profile, a);
  });
}

/** A binding as short text: 'left stick X', 'right trigger - left trigger', 'Y', 'left stick Y (inverted)'. */
export function bindingText(b) {
  if (!b) return 'none';
  const name = (c) => ({ leftX: 'left stick X', leftY: 'left stick Y', rightX: 'right stick X', rightY: 'right stick Y', leftTrigger: 'left trigger', rightTrigger: 'right trigger' }[c] || String(c).toUpperCase());
  let s = b.axis ? name(b.axis) : name(b.button);
  if (b.minus) s += ` minus ${name(b.minus)}`;
  if (b.invert) s += ' (inverted)';
  return s;
}
