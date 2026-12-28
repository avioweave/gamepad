// axes.js - turning raw stick and trigger numbers into clean values: dead zones and calibration.
//
// A thumb stick never rests at exactly 0: springs and wear leave it a little off center, and it wobbles. A "dead
// zone" is a small area around the center that counts as 0, so a resting stick does not make the airplane drift.
//   - radial dead zone (sticks): measured as a circle, so diagonal moves are not cut off more than straight ones;
//     outside it the value is rescaled so the edge of the dead zone is 0 and the edge of travel is 1 (no jump).
//   - outer dead zone: the last bit of travel counts as full, because many sticks never quite reach 1.0.
//   - trigger dead zone: a squeezed-a-little trigger reads 0 until it passes `trigger` (0..1).
// Calibration fixes a stick that rests off center (`center`) or does not reach the ends (`min` / `max` per axis).
// Pure functions, tested with node.

export const DEFAULT_DEADZONES = { stick: 0.12, outer: 0.03, trigger: 0.05 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Apply a radial dead zone to a stick's (x, y) in -1..1. Returns [x, y]. */
export function radialDeadzone(x, y, inner = DEFAULT_DEADZONES.stick, outer = DEFAULT_DEADZONES.outer) {
  x = Number(x) || 0; y = Number(y) || 0;
  const mag = Math.hypot(x, y);
  if (mag <= inner || mag === 0) return [0, 0];
  const top = Math.max(inner + 1e-6, 1 - outer);
  const scaled = clamp((mag - inner) / (top - inner), 0, 1);
  return [clean((x / mag) * scaled), clean((y / mag) * scaled)];
}

/** A one-direction dead zone for a trigger (0..1). */
export function triggerDeadzone(v, dz = DEFAULT_DEADZONES.trigger) {
  v = clamp(Number(v) || 0, 0, 1);
  return v <= dz ? 0 : clean((v - dz) / (1 - dz));
}

/** Plain calibration for one axis: { center, min, max } in raw -1..1 units. Identity by default. */
export const identityAxis = () => ({ center: 0, min: -1, max: 1 });

/** Map a raw -1..1 value through a calibration so center -> 0, min -> -1, max -> +1. */
export function calibrateAxis(v, cal = identityAxis()) {
  v = Number(v) || 0;
  const { center = 0, min = -1, max = 1 } = cal || {};
  if (v >= center) return clean(clamp((v - center) / Math.max(1e-6, max - center), 0, 1));
  return clean(-clamp((center - v) / Math.max(1e-6, center - min), 0, 1));
}

/**
 * Calibration learner for the sticks. Steps:
 *   1. 'center': leave both sticks alone; every sample is averaged into each axis's center.
 *   2. 'range': roll each stick around its edge a few times; the lowest and highest values seen become min / max.
 * `sample(axes)` feeds raw { leftX, leftY, rightX, rightY }; `next()` moves on; `result()` gives per-axis
 * { center, min, max } (ready to save in a profile).
 */
export function createCalibration(axisIds = ['leftX', 'leftY', 'rightX', 'rightY']) {
  const sums = {}, counts = {}, lo = {}, hi = {};
  for (const a of axisIds) { sums[a] = 0; counts[a] = 0; lo[a] = 0; hi[a] = 0; }
  let step = 'center';
  return {
    get step() { return step; },
    sample(axes) {
      for (const a of axisIds) {
        const v = Number(axes?.[a]);
        if (!Number.isFinite(v)) continue;
        if (step === 'center') { sums[a] += v; counts[a]++; }
        else if (step === 'range') { lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); }
      }
    },
    next() { step = step === 'center' ? 'range' : 'done'; return step; },
    result() {
      const out = {};
      for (const a of axisIds) {
        const center = counts[a] ? sums[a] / counts[a] : 0;
        // an axis that was never pushed to an end keeps the full range on that side
        out[a] = { center: round(center), min: round(lo[a] < center - 0.3 ? lo[a] : -1), max: round(hi[a] > center + 0.3 ? hi[a] : 1) };
      }
      return out;
    },
  };
}

const round = (v) => Math.round(v * 1e4) / 1e4;
function clean(v) { const r = Math.round(v * 1e6) / 1e6; return Object.is(r, -0) ? 0 : r; }
