// The pretend pad (Gamepad API look-alike and WebHID look-alike), multi-pad handling, the Gamepad reader, rumble
// and Ask the device.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPretendGamepad, createPretendHidDevice, createPretendNavigator, Pads, readGamepad, gamepadHatValue,
  askTheDevice, RUMBLE_EXPERIMENT, MAX_PADS,
} from '../src/index.js';

test('pretend gamepad: standard layout, sticks, buttons, analog triggers in X mode, on/off in D mode', () => {
  const p = createPretendGamepad({ mode: 'X' });
  p.stick('left', 0.5, -1); p.press('a'); p.trigger('left', 0.3); p.dpad('down-left');
  let r = readGamepad(p, 'X');
  assert.deepEqual([r.axes.leftX, r.axes.leftY, r.buttons.a, r.axes.leftTrigger], [0.5, -1, true, 0.3]);
  assert.deepEqual([r.buttons.down, r.buttons.left, r.buttons.up], [true, true, false]);
  p.pretendMode = 'D';
  r = readGamepad(p, 'D');
  assert.equal(r.axes.leftTrigger, 0);
  p.trigger('left', 0.8);
  assert.equal(readGamepad(p, 'D').axes.leftTrigger, 1);
  assert.match(p.id, /Product: c219/);
});

test('pretend gamepad: the center button does nothing in D mode', () => {
  const p = createPretendGamepad({ mode: 'X' });
  p.press('guide');
  assert.equal(readGamepad(p).buttons.guide, true);
  p.pretendMode = 'D';
  assert.equal(readGamepad(p).buttons.guide, false);
});

test('pretend gamepad: MODE light on swaps the left stick and the D-pad (D mode)', () => {
  const p = createPretendGamepad({ mode: 'D' });
  p.swapped = true;
  p.dpad('right');
  let r = readGamepad(p, 'D');
  assert.deepEqual([r.axes.leftX, r.buttons.right], [1, false]);
  p.dpad('center'); p.stick('left', 0, -0.9);
  r = readGamepad(p, 'D');
  assert.deepEqual([r.buttons.up, r.axes.leftY], [true, 0]);
});

test('Gamepad reader without the standard layout uses the D-mode order and the hat axis', () => {
  const btn = (on) => ({ pressed: on, value: on ? 1 : 0 });
  const gp = { id: '046d-c219-Pad', mapping: '', buttons: [btn(false), btn(true), btn(false), btn(false), btn(false), btn(false), btn(true), btn(false), btn(false), btn(false), btn(false), btn(false)], axes: [0.5, -0.5, 0.25, 0, 0, -1, 0, 0, 0, gamepadHatValue('left')] };
  const r = readGamepad(gp, 'D');
  assert.deepEqual([r.buttons.a, r.buttons.lt, r.axes.leftTrigger, r.axes.leftX, r.axes.rightX, r.axes.rightY, r.buttons.left], [true, true, 1, 0.5, 0.25, -1, true]);
  gp.axes[9] = gamepadHatValue('center');
  assert.equal(readGamepad(gp, 'D').buttons.left, false);
});

test('Pads: three pretend pads get slots 1-3, a fourth is refused, and slots are kept when one leaves', () => {
  const nav = createPretendNavigator({ gamepads: [0, 1, 2, 3].map((i) => createPretendGamepad({ index: i })) });
  const pads = new Pads({ navigator: nav });
  const logs = []; pads.addEventListener('log', (e) => logs.push(e.detail.text));
  pads.poll();
  assert.equal(MAX_PADS, 3);
  assert.deepEqual(pads.list.map((p) => p.slot), [1, 2, 3]);
  assert.ok(logs.some((t) => /all 3 places are taken/.test(t)));
  nav.gamepads[1] = null;
  pads.poll();
  assert.deepEqual(pads.list.map((p) => p.slot).sort(), [1, 3, 2].sort());      // pad at index 3 took the free slot 2
  assert.equal(pads.bySlot(2).device.index, 3);
});

test('Pads: a change on one pad only changes that pad', () => {
  const nav = createPretendNavigator({ gamepads: [createPretendGamepad({ index: 0 }), createPretendGamepad({ index: 1 })] });
  const pads = new Pads({ navigator: nav });
  pads.poll();
  const changes = []; pads.addEventListener('change', (e) => changes.push([e.detail.pad.slot, e.detail.pressed]));
  nav.gamepads[1].press('y');
  pads.poll();
  assert.deepEqual(changes, [[2, ['y']]]);
  assert.equal(pads.bySlot(1).state.buttons.y, false);
});

test('Pads over WebHID: opens the pretend D-mode device, reads reports by its description, hides the duplicate Gamepad entry', async () => {
  const hidDev = createPretendHidDevice();
  const dupe = createPretendGamepad({ index: 0 });
  delete dupe.pretend;                                      // looks like the same pad seen by the Gamepad API
  Object.defineProperty(dupe, 'id', { value: 'Wireless pad (STANDARD GAMEPAD Vendor: 046d Product: c219)' });
  const nav = createPretendNavigator({ gamepads: [dupe], hidDevices: [hidDev] });
  const pads = new Pads({ navigator: nav });
  const logs = []; pads.addEventListener('log', (e) => logs.push(e.detail.text));
  const pad = await pads.connectHid();
  assert.equal(pad.source, 'webhid');
  assert.ok(logs.some((t) => /Output reports: id 3 \(7 bytes\)/.test(t)));
  hidDev.stick('left', -1, 0); hidDev.press('b');
  assert.deepEqual([pad.state.axes.leftX, pad.state.buttons.b], [-1, true]);
  assert.equal(pad.lastReport.bytes.length, 7);
  pads.poll();
  assert.equal(pads.list.length, 1, 'the Gamepad API copy of the same pad is left out');
  await pads.close(pad);
  pads.poll();
  assert.equal(pads.list[0].source, 'gamepad');
});

test('rumble: the pretend pad plays dual-rumble; a pad without vibrationActuator says so', async () => {
  const nav = createPretendNavigator({ gamepads: [createPretendGamepad({ index: 0 })] });
  const pads = new Pads({ navigator: nav }); pads.poll();
  const r = await pads.bySlot(1).rumble({ strong: 1, weak: 0.25, duration: 20 });
  assert.deepEqual([r.ok, r.result], [true, 'complete']);
  assert.deepEqual(nav.gamepads[0].effects.map((e) => [e.strongMagnitude, e.weakMagnitude, e.duration]), [[1, 0.25, 20]]);
  const bare = createPretendGamepad({ index: 0 }); delete bare.vibrationActuator;
  const p2 = new Pads({ navigator: createPretendNavigator({ gamepads: [bare] }) }); p2.poll();
  const no = await p2.bySlot(1).rumble();
  assert.equal(no.ok, false); assert.match(no.reason, /no vibrationActuator/);
});

test('rumble experiment over WebHID sends the guessed start report, then stop, and logs both', async () => {
  const dev = createPretendHidDevice();
  const pads = new Pads({ navigator: createPretendNavigator({ hidDevices: [dev] }) });
  const pad = await pads.connectHid();
  const r = await pad.rumbleExperiment({ strong: 1, weak: 0.5, duration: 5 });
  assert.equal(r.ok, true);
  assert.deepEqual(dev.sent, [{ reportId: 3, bytes: RUMBLE_EXPERIMENT.start(1, 0.5) }, { reportId: 3, bytes: RUMBLE_EXPERIMENT.stop() }]);
  assert.ok(r.steps.some((s) => /Sent report 3: 51 00 80 00 ff 00 00/.test(s)), r.steps.join('\n'));
});

test('Ask the device: Gamepad text has the id, mapping, buttons and axes; WebHID text has the description', async () => {
  const nav = createPretendNavigator({ gamepads: [createPretendGamepad({ index: 0 })], hidDevices: [createPretendHidDevice()] });
  nav.userAgent = 'test';
  const pads = new Pads({ navigator: nav }); pads.poll();
  const t = askTheDevice(pads.bySlot(1), { nav });
  assert.match(t, /id: "Pretend pad \(STANDARD GAMEPAD Vendor: 046d Product: c219\)"/);
  assert.match(t, /mapping: "standard"/);
  assert.match(t, /buttons \(17\):/); assert.match(t, /axes \(4\):/);
  assert.match(t, /PRETEND/);
  const hp = await pads.connectHid();
  await new Promise((r) => setTimeout(r, 5));             // the pretend device sends its first report just after opening
  const h = askTheDevice(hp, { nav });
  assert.match(h, /description \(read from the device\)/);
  assert.match(h, /report id 1: 56 bits = 7 bytes/);
  assert.match(h, /last input report: id 1, 7 bytes: 80 80 80 80 08 00 00/);
  assert.match(askTheDevice(null, { nav: { getGamepads: () => [] } }), /lists no gamepads/);
});
