// The flight preset, the flight controls, Teach, and saved profiles (remap persistence).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLIGHT_PRESET, copyProfile, actionActive, createFlightControls, createTeacher, createProfileStore, memoryStorage,
  emptyReading, bindingText, actionsFor, STORAGE_KEY,
} from '../src/index.js';

const state = (f) => { const s = emptyReading(); f?.(s); return s; };

test('preset: left stick = roll / pitch, right stick = look, pulled back = nose up', () => {
  const fc = createFlightControls(copyProfile());
  const { out } = fc.update(state((s) => { s.axes.leftX = 0.5; s.axes.leftY = 1; s.axes.rightX = -1; s.axes.rightY = 0.25; }));
  assert.deepEqual([out.roll, out.pitch, out.lookX, out.lookY], [0.5, 1, -1, 0.25]);
});

test('triggers as rudder: right minus left, slewed so on/off triggers swing it smoothly', () => {
  const fc = createFlightControls(copyProfile(), { rudderRate: 3 });
  const r = state((s) => { s.axes.rightTrigger = 1; });
  assert.ok(Math.abs(fc.update(r, 0.1).out.rudder - 0.3) < 1e-9);
  for (let i = 0; i < 10; i++) fc.update(r, 0.1);
  assert.equal(fc.out.rudder, 1);
  const both = state((s) => { s.axes.rightTrigger = 1; s.axes.leftTrigger = 1; });
  for (let i = 0; i < 10; i++) fc.update(both, 0.1);
  assert.equal(fc.out.rudder, 0);
  assert.deepEqual([fc.out.brakeLeft, fc.out.brakeRight], [0, 0]);
});

test('triggers as brakes: each trigger brakes its side, rudder stays 0', () => {
  const p = { ...copyProfile(), triggers: 'brakes' };
  assert.equal(actionActive(p, 'rudder'), false);
  assert.equal(actionActive(p, 'brakeLeft'), true);
  const fc = createFlightControls(p);
  const { out } = fc.update(state((s) => { s.axes.leftTrigger = 0.7; s.axes.rightTrigger = 0.2; }), 1);
  assert.deepEqual([out.brakeLeft, out.brakeRight, out.rudder], [0.7, 0.2, 0]);
});

test('D-pad trims (one step per press, repeating while held), shoulders move flaps 0-3, Y gear, X lights', () => {
  const fc = createFlightControls(copyProfile(), { trimStep: 0.02, delay: 0.4, repeat: 0.15 });
  const up = state((s) => { s.buttons.up = true; });
  assert.deepEqual(fc.update(up, 0.05).events, ['Elevator trim -2%']);
  fc.update(up, 0.1); fc.update(up, 0.1);
  assert.equal(fc.out.trim.elevator, -0.02);              // not yet repeating
  for (let i = 0; i < 4; i++) fc.update(up, 0.1);          // held 0.6 s
  assert.ok(fc.out.trim.elevator <= -0.04, String(fc.out.trim.elevator));
  fc.update(state(), 0.1);
  const flaps = [];
  for (let i = 0; i < 5; i++) { flaps.push(...fc.update(state((s) => { s.buttons.rb = true; }), 0.05).events); fc.update(state(), 0.05); }
  assert.deepEqual(flaps, ['Flaps 1', 'Flaps 2', 'Flaps 3']);
  assert.deepEqual(fc.update(state((s) => { s.buttons.lb = true; }), 0.05).events, ['Flaps 2']);
  fc.update(state(), 0.05);
  assert.deepEqual(fc.update(state((s) => { s.buttons.y = true; s.buttons.x = true; }), 0.05).events, ['Gear up', 'Lights on']);
});

test('Teach: the next button pressed or stick pushed becomes the binding', () => {
  const t = createTeacher('gear', state());
  assert.equal(t.feed(state((s) => { s.axes.leftX = 0.2; })), null);
  assert.deepEqual(t.feed(state((s) => { s.buttons.b = true; })), { button: 'b' });
  const r = createTeacher('roll', state());
  assert.deepEqual(r.feed(state((s) => { s.axes.rightX = 0.9; })), { axis: 'rightX', invert: false });
  const p = createTeacher('pitch', state());
  assert.deepEqual(p.feed(state((s) => { s.axes.rightY = -0.9; })), { axis: 'rightY', invert: true });
  const held = createTeacher('lights', state((s) => { s.buttons.a = true; }));
  assert.equal(held.feed(state((s) => { s.buttons.a = true; })), null);        // already held when Teach began
  assert.deepEqual(createTeacher('flapsDown', state()).feed(state((s) => { s.axes.rightTrigger = 1; })), { button: 'rt' });
});

test('a taught binding drives the controls (inverted axis)', () => {
  const p = copyProfile(FLIGHT_PRESET, 'Mine');
  p.bindings.pitch = { axis: 'rightY', invert: true };
  const fc = createFlightControls(p);
  assert.equal(fc.update(state((s) => { s.axes.rightY = -0.5; })).out.pitch, 0.5);
  assert.equal(bindingText(p.bindings.pitch), 'right stick Y (inverted)');
  assert.equal(bindingText(FLIGHT_PRESET.bindings.rudder), 'right trigger minus left trigger');
  assert.deepEqual(actionsFor(copyProfile(), 'y'), ['gear']);
});

test('profiles persist: save, reload from the same storage, pick per pad, delete', () => {
  const storage = memoryStorage();
  const a = createProfileStore(storage);
  const mine = copyProfile(FLIGHT_PRESET, 'My brakes');
  mine.triggers = 'brakes'; mine.bindings.gear = { button: 'a' };
  a.save(mine);
  a.setActive(2, 'My brakes');
  a.saveCalibration(2, { leftX: { center: 0.05, min: -1, max: 1 } });
  const b = createProfileStore(storage);                    // a new page load
  assert.deepEqual(b.list(), ['Flight preset', 'My brakes']);
  assert.equal(b.active(2).triggers, 'brakes');
  assert.deepEqual(b.active(2).bindings.gear, { button: 'a' });
  assert.equal(b.active(1).name, 'Flight preset');
  assert.equal(b.calibration(2).leftX.center, 0.05);
  assert.ok(JSON.parse(storage.getItem(STORAGE_KEY)).version === 1);
  assert.equal(b.remove('My brakes'), true);
  assert.equal(b.active(2).name, 'Flight preset');
});

test('the preset cannot be overwritten; a damaged saved entry is ignored', () => {
  const storage = memoryStorage();
  const s = createProfileStore(storage);
  assert.throws(() => s.save(copyProfile()), /built in/);
  assert.throws(() => s.setActive(1, 'Nope'), /No profile/);
  storage.setItem(STORAGE_KEY, '{not json');
  assert.deepEqual(s.list(), ['Flight preset']);
  assert.equal(FLIGHT_PRESET.bindings.gear.button, 'y');
});
