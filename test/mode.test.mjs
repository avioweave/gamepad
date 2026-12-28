// Mode detection from what browsers put in the Gamepad API id string (formats from public lists of real ids; the
// product names here are made up) and from WebHID devices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGamepadId, modeFromIds, detectMode, looksSwapped, createPretendGamepad, createPretendHidDevice } from '../src/index.js';

test('Chrome / Edge format, with and without the standard layout', () => {
  assert.deepEqual(parseGamepadId('Wireless pad (STANDARD GAMEPAD Vendor: 046d Product: c219)'), { vendorId: 0x046d, productId: 0xc219, name: 'Wireless pad', xinput: false });
  assert.deepEqual(parseGamepadId('Some pad (Vendor: 046d Product: c21f)'), { vendorId: 0x046d, productId: 0xc21f, name: 'Some pad', xinput: false });
});

test('a name with its own parentheses still finds the ids in the last group', () => {
  const p = parseGamepadId('Pad(R)3 Thing (STANDARD GAMEPAD Vendor: 054c Product: 0268)');
  assert.deepEqual([p.vendorId, p.productId, p.name], [0x054c, 0x0268, 'Pad(R)3 Thing']);
});

test('Firefox and Safari formats (Safari drops leading zeros)', () => {
  assert.deepEqual(parseGamepadId('046d-c219-Wireless pad'), { vendorId: 0x046d, productId: 0xc219, name: 'Wireless pad', xinput: false });
  assert.deepEqual(parseGamepadId('46d-c219-Wireless pad'), { vendorId: 0x046d, productId: 0xc219, name: 'Wireless pad', xinput: false });
});

test('XInput pads on Windows: ids hidden', () => {
  assert.equal(parseGamepadId('Console pad (XInput STANDARD GAMEPAD)').xinput, true);
  assert.equal(parseGamepadId('xinput').xinput, true);
  assert.equal(modeFromIds(parseGamepadId('xinput')), 'xinput-unknown');
});

test('modes from ids: c219 = D, c21f = X, anything else = not this pad', () => {
  assert.equal(modeFromIds({ vendorId: 0x046d, productId: 0xc219 }), 'D');
  assert.equal(modeFromIds({ vendorId: 0x046d, productId: 0xc21f }), 'X');
  assert.equal(modeFromIds({ vendorId: 0x046d, productId: 0xc216 }), null);
  assert.equal(modeFromIds({ vendorId: 0x045e, productId: 0x028e }), null);
});

test('detectMode explains each case in plain words, and always says what the switch does', () => {
  const d = detectMode({ id: '046d-c219-Wireless pad', mapping: '' });
  assert.equal(d.mode, 'D'); assert.equal(d.source, 'gamepad'); assert.equal(d.ids, '046d:c219');
  assert.match(d.text, /switch is on D/); assert.match(d.text, /does not map it/);
  const x = detectMode({ id: 'Pad (STANDARD GAMEPAD Vendor: 046d Product: c21f)', mapping: 'standard' });
  assert.equal(x.mode, 'X'); assert.match(x.text, /WebHID cannot open it/);
  const none = detectMode(null);
  assert.equal(none.title, 'No pad yet');
  const other = detectMode({ id: 'Other (Vendor: 1234 Product: 5678)' });
  assert.equal(other.title, 'Some other controller');
  for (const m of [d, x, none, other]) assert.match(m.switchHelp, /X makes it act like a console controller/);
});

test('WebHID devices and pretend pads', () => {
  const h = detectMode(createPretendHidDevice());
  assert.deepEqual([h.mode, h.source], ['D', 'webhid']);
  const p = createPretendGamepad({ mode: 'X' });
  assert.deepEqual([detectMode(p).mode, detectMode(p).pretend, detectMode(p).title], ['X', true, 'X mode (pretend)']);
});

test('MODE swap hint: a left stick that only reads -1, 0, +1 looks like the D-pad is driving it', () => {
  const digital = [[1, 0], [1, 0], [0, -1], [-1, -1], [0, 1], [1, 1]];
  assert.equal(looksSwapped(digital), true);
  assert.equal(looksSwapped([[0.3, 0], [0.6, 0.1], [1, 0], [0.9, -0.2], [0.4, 0], [0.2, 0]]), false);
  assert.equal(looksSwapped([[1, 0]]), false);
});
