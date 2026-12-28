// Dead zones and calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { radialDeadzone, triggerDeadzone, calibrateAxis, createCalibration, Pad, emptyReading } from '../src/index.js';

test('radial dead zone: small wobbles read 0, the dead zone edge starts at 0 (no jump), full travel reads 1', () => {
  assert.deepEqual(radialDeadzone(0.05, -0.08, 0.12), [0, 0]);
  const [x] = radialDeadzone(0.125, 0, 0.12, 0.03);
  assert.ok(x > 0 && x < 0.01, String(x));
  assert.deepEqual(radialDeadzone(0.98, 0, 0.12, 0.03), [1, 0]);
  assert.deepEqual(radialDeadzone(-1, 0), [-1, 0]);
});

test('radial dead zone keeps the direction: a diagonal stays diagonal and is not cut more than a straight push', () => {
  const [x, y] = radialDeadzone(0.6, 0.6, 0.12, 0.03);
  assert.ok(Math.abs(x - y) < 1e-9);
  const [s] = radialDeadzone(Math.hypot(0.6, 0.6), 0, 0.12, 0.03);
  assert.ok(Math.abs(Math.hypot(x, y) - s) < 1e-6);
});

test('trigger dead zone: a resting trigger reads 0, full reads 1, in between is rescaled', () => {
  assert.equal(triggerDeadzone(0.03, 0.05), 0);
  assert.equal(triggerDeadzone(1, 0.05), 1);
  assert.ok(Math.abs(triggerDeadzone(0.525, 0.05) - 0.5) < 1e-6);
  assert.equal(triggerDeadzone(-0.2), 0);
});

test('calibration: an off-center stick reads 0 at its resting point and still reaches both ends', () => {
  const cal = { center: 0.1, min: -0.9, max: 0.95 };
  assert.equal(calibrateAxis(0.1, cal), 0);
  assert.equal(calibrateAxis(0.95, cal), 1);
  assert.equal(calibrateAxis(-0.9, cal), -1);
  assert.equal(calibrateAxis(-1, cal), -1);
  assert.ok(Math.abs(calibrateAxis(0.525, cal) - 0.5) < 1e-6);
});

test('createCalibration: center from the resting samples, ends from the roll-around', () => {
  const c = createCalibration(['leftX']);
  for (let i = 0; i < 10; i++) c.sample({ leftX: 0.08 + (i % 2 ? 0.01 : -0.01) });
  assert.equal(c.next(), 'range');
  for (const v of [-0.2, -0.85, 0.5, 0.92, 0]) c.sample({ leftX: v });
  assert.equal(c.next(), 'done');
  assert.deepEqual(c.result().leftX, { center: 0.08, min: -0.85, max: 0.92 });
});

test('createCalibration keeps the full range on a side that was never pushed', () => {
  const c = createCalibration(['leftY']);
  c.sample({ leftY: 0 }); c.next(); c.sample({ leftY: 0.1 });
  assert.deepEqual(c.result().leftY, { center: 0, min: -1, max: 1 });
});

test('a Pad applies calibration, then the dead zone, and reports what changed', () => {
  const pad = new Pad({ source: 'pretend', slot: 1, device: { pretend: true }, calibration: { leftX: { center: 0.2, min: -1, max: 1 } } });
  const r = emptyReading();
  r.axes.leftX = 0.2;                                           // resting, off center
  assert.equal(pad.update(r), null);                            // reads 0: nothing changed
  assert.equal(pad.state.axes.leftX, 0);
  const r2 = emptyReading(); r2.axes.leftX = 1; r2.buttons.a = true;
  const d = pad.update(r2);
  assert.deepEqual(d.pressed, ['a']);
  assert.ok(d.moved.includes('leftX'));
  assert.equal(pad.state.axes.leftX, 1);
});
