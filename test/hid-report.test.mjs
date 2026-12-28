// The D-mode report parser, with reports built BY HAND from the public D-mode description (not by the library's own
// encoder): report id 1, 7 bytes = X, Y, Z, Rz (one byte each), hat in the low 4 bits of byte 4, buttons 1-4 in the
// high 4 bits of byte 4, buttons 5-12 in byte 5, one vendor byte.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dModeCollections, inputLayout, decodeReport, readHidReport, checkDModeLayout, outputReportsOf, describeDevice,
  createPretendHidDevice, encodeReport,
} from '../src/index.js';

const layout = inputLayout(dModeCollections());
const report = (x, y, z, rz, hat, buttons = [], vendor = 0) => {
  const b = new Uint8Array(7);
  b[0] = x; b[1] = y; b[2] = z; b[3] = rz; b[4] = hat & 0x0f; b[6] = vendor;
  for (const n of buttons) { const bit = 35 + n; b[bit >> 3] |= 1 << (bit & 7); }
  return b;
};

test('the public description makes a 56-bit control report (id 1) and a 7-byte vendor report (id 2)', () => {
  assert.equal(layout.get(1).bits, 56);
  assert.equal(layout.get(2).bits, 56);
  const f = layout.get(1).fields;
  assert.deepEqual(f.filter((x) => x.kind === 'axis').map((x) => [x.name, x.offset, x.size]), [['X', 0, 8], ['Y', 8, 8], ['Z', 16, 8], ['Rz', 24, 8]]);
  const hat = f.find((x) => x.kind === 'hat');
  assert.deepEqual([hat.offset, hat.size, hat.min, hat.max, hat.hasNull], [32, 4, 0, 7, true]);
  const buttons = f.filter((x) => x.kind === 'button');
  assert.equal(buttons.length, 12);
  assert.deepEqual([buttons[0].offset, buttons[11].offset], [36, 47]);
});

test('the description lists one output report: id 3, 7 bytes', () => {
  assert.deepEqual(outputReportsOf(dModeCollections()).map((o) => [o.reportId, o.bytes]), [[3, 7]]);
});

test('a resting pad: sticks centered (128 reads exactly 0), D-pad centered (hat 8 = null), nothing pressed', () => {
  const r = readHidReport(layout, 1, report(0x80, 0x80, 0x80, 0x80, 8));
  for (const a of ['leftX', 'leftY', 'rightX', 'rightY']) assert.equal(r.reading.axes[a], 0, a);
  assert.equal(Object.values(r.reading.buttons).filter(Boolean).length, 0);
  assert.equal(r.decoded.hats.Hat, 'center');
});

test('stick ends: X 0 = full left, Y 0 = full up, Z 255 = right stick full right, Rz 255 = right stick full down', () => {
  const r = readHidReport(layout, 1, report(0, 0, 255, 255, 8)).reading.axes;
  assert.deepEqual([r.leftX, r.leftY, r.rightX, r.rightY], [-1, -1, 1, 1]);
});

test('each button number lands on its control (X A B Y LB RB LT RT BACK START LS RS)', () => {
  const names = ['x', 'a', 'b', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs'];
  names.forEach((id, i) => {
    const r = readHidReport(layout, 1, report(128, 128, 128, 128, 8, [i + 1])).reading;
    assert.deepEqual(Object.keys(r.buttons).filter((k) => r.buttons[k]), [id], `button ${i + 1}`);
  });
});

test('triggers are on/off buttons in D mode: button 7 -> left trigger 1, button 8 -> right trigger 1', () => {
  const r = readHidReport(layout, 1, report(128, 128, 128, 128, 8, [7, 8])).reading;
  assert.equal(r.axes.leftTrigger, 1); assert.equal(r.axes.rightTrigger, 1);
});

test('hat values 0-7 go clockwise from up and set the D-pad buttons', () => {
  const want = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'];
  for (let v = 0; v < 8; v++) {
    const r = readHidReport(layout, 1, report(128, 128, 128, 128, v));
    assert.equal(r.decoded.hats.Hat, want[v]);
    const b = r.reading.buttons;
    assert.equal(b.up, want[v].startsWith('up')); assert.equal(b.right, want[v].endsWith('right'));
    assert.equal(b.down, want[v].startsWith('down')); assert.equal(b.left, want[v].endsWith('left'));
  }
});

test('the vendor byte and report id 2 never press anything', () => {
  const r = readHidReport(layout, 1, report(128, 128, 128, 128, 8, [], 0xff)).reading;
  assert.equal(Object.values(r.buttons).filter(Boolean).length, 0);
  const v = decodeReport(layout, 2, new Uint8Array(7).fill(0xff));
  assert.equal(v.buttons.size, 0);
  assert.deepEqual(v.raw, {});
});

test('a short report is read as far as it goes, an unknown report id is ignored', () => {
  const r = readHidReport(layout, 1, new Uint8Array([0, 255]));
  assert.deepEqual([r.reading.axes.leftX, r.reading.axes.leftY], [-1, 1]);
  assert.equal(readHidReport(layout, 9, new Uint8Array(7)), null);
});

test('the library encoder agrees with the hand-built bytes', () => {
  const bytes = encodeReport(layout, 1, { raw: { X: 0x10, Y: 0x20, Z: 0x30, Rz: 0x40 }, hats: { Hat: 'left' }, buttons: new Set([2, 12]) });
  assert.deepEqual([...bytes], [...report(0x10, 0x20, 0x30, 0x40, 6, [2, 12])]);
});

test('layout check: the public description passes; a pad with no hat and 10 buttons is reported in plain words', () => {
  assert.equal(checkDModeLayout(dModeCollections()).ok, true);
  const c = dModeCollections();
  const items = c[0].children[0].inputReports[0].items;
  items.splice(1, 1);                                   // no hat
  items[1] = { ...items[1], usageMaximum: (0x09 << 16) | 10, reportCount: 10 };
  const check = checkDModeLayout(c);
  assert.equal(check.ok, false);
  assert.ok(check.notes.some((n) => /Buttons 11, 12/.test(n)));
  assert.ok(check.notes.some((n) => /No hat/.test(n)));
});

test('describeDevice prints the description with byte positions (Ask the device in D mode)', () => {
  const text = describeDevice(createPretendHidDevice());
  assert.match(text, /vendor 0x046d product 0xc219/);
  assert.match(text, /input \(device to computer\) report id 1: 56 bits = 7 bytes/);
  assert.match(text, /output \(computer to device\) report id 3: 56 bits = 7 bytes/);
  assert.match(text, /Hat switch/);
});
