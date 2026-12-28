// descriptors.js - the pad's D-mode description, written out in the shape WebHID hands to a page
// (`device.collections`), and checks that a real pad's description matches what the library expects.
//
// SOURCE: a public USB capture of the pad in D mode (USBlyzer dump, CSDN blog post, Jan 2020; see the README's
// Sources). NOT YET SEEN on a real pad here. The library never depends on this copy when a real pad is open: it reads
// the pad's own description. This copy is only for the pretend pad, the tests, and to compare against.
//
// What the capture says (119-byte report descriptor, interface 0, interrupt in every 4 ms, interrupt out 8 ms):
//   Usage Page (Generic Desktop), Usage (Game Pad), Collection (Application)
//     Collection (Logical), Report ID 1 (input, 7 bytes after the id):
//       X, Y, Z, Rz       4 x 8 bits, 0..255                 left stick X/Y, right stick X (Z) / Y (Rz)
//       Hat switch        1 x 4 bits, 0..7, null state       D-pad, 0 = up, clockwise, 8+ = nothing pressed
//       Buttons 1-12      12 x 1 bit
//       Vendor-defined    1 x 8 bits (page 0xFF00, usage 0)  meaning unknown
//     Collection (Logical), Report ID 2 (input, 7 bytes, vendor-defined page 0xFF00 usage 3), meaning unknown
//     Collection (Logical), Report ID 3 (OUTPUT, 7 bytes, vendor-defined page 0xFF00 usage 4), meaning not
//       documented; see RUMBLE_EXPERIMENT in protocol.js
import { DESKTOP_PAGE, GAMEPAD_USAGE, VENDOR_ID, D_MODE_PRODUCT_ID, D_MODE_AXES, D_MODE_BUTTONS } from './protocol.js';
import { inputLayout, outputReportsOf } from './hid-layout.js';

const D = (u) => ((DESKTOP_PAGE << 16) | u) >>> 0;
const BTN = (n) => ((0x09 << 16) | n) >>> 0;
const VENDOR = (u) => ((0xff00 << 16) | u) >>> 0;

/** The public D-mode description as WebHID `collections`. */
export function dModeCollections() {
  return [{
    usagePage: DESKTOP_PAGE, usage: GAMEPAD_USAGE, type: 1, // Application
    inputReports: [], outputReports: [], featureReports: [],
    children: [
      {
        usagePage: DESKTOP_PAGE, usage: 0, type: 2, children: [], outputReports: [], featureReports: [],
        inputReports: [{ reportId: 1, items: [
          { usages: [D(0x30), D(0x31), D(0x32), D(0x35)], reportSize: 8, reportCount: 4, logicalMinimum: 0, logicalMaximum: 255 },
          { usages: [D(0x39)], reportSize: 4, reportCount: 1, logicalMinimum: 0, logicalMaximum: 7, hasNull: true },
          { isRange: true, usageMinimum: BTN(1), usageMaximum: BTN(12), usages: [], reportSize: 1, reportCount: 12, logicalMinimum: 0, logicalMaximum: 1 },
          { usages: [VENDOR(0)], reportSize: 8, reportCount: 1, logicalMinimum: 0, logicalMaximum: 255 },
        ] }],
      },
      {
        usagePage: 0xff00, usage: 3, type: 2, children: [], outputReports: [], featureReports: [],
        inputReports: [{ reportId: 2, items: [{ usages: [VENDOR(3)], reportSize: 8, reportCount: 7, logicalMinimum: 0, logicalMaximum: 255 }] }],
      },
      {
        usagePage: 0xff00, usage: 4, type: 2, children: [], inputReports: [], featureReports: [],
        outputReports: [{ reportId: 3, items: [{ usages: [VENDOR(4)], reportSize: 8, reportCount: 7, logicalMinimum: 0, logicalMaximum: 255 }] }],
      },
    ],
  }];
}

/** A pretend HIDDevice's identity in D mode (the product name is generic on purpose). */
export const D_MODE_IDENTITY = { vendorId: VENDOR_ID, productId: D_MODE_PRODUCT_ID, productName: 'Wireless gamepad (D mode, pretend)' };

/** True when a HIDDevice's description has a Game pad (or Joystick) application collection. */
export function hasGamepadCollection(collections) {
  return (collections || []).some((c) => c.usagePage === DESKTOP_PAGE && (c.usage === GAMEPAD_USAGE || c.usage === 0x04));
}

/** The input report that holds the controls: the one with axes or buttons. Returns { reportId, report } or null. */
export function controlReport(layout) {
  for (const [reportId, report] of layout) {
    if (report.fields.some((f) => f.kind === 'axis' || f.kind === 'button')) return { reportId, report };
  }
  return null;
}

/**
 * Compare a pad's own description with what the library expects. Returns { ok, notes: [...] }: plain sentences for
 * the log (missing sticks, fewer buttons, no hat, no output report). A mismatch is not fatal: whatever the pad
 * describes is still decoded and shown.
 */
export function checkDModeLayout(collections) {
  const layout = inputLayout(collections);
  const found = controlReport(layout);
  const notes = [];
  if (!found) return { ok: false, notes: ['The description has no axes or buttons at all.'] };
  const names = new Set(found.report.fields.filter((f) => f.kind === 'axis').map((f) => f.name));
  for (const axis of Object.keys(D_MODE_AXES)) if (!names.has(axis)) notes.push(`No ${axis} axis (expected for ${D_MODE_AXES[axis]}).`);
  const buttons = found.report.fields.filter((f) => f.kind === 'button').map((f) => f.number);
  const want = Object.keys(D_MODE_BUTTONS).map(Number);
  const missing = want.filter((n) => !buttons.includes(n));
  if (missing.length) notes.push(`Buttons ${missing.join(', ')} are not in the description.`);
  if (!found.report.fields.some((f) => f.kind === 'hat')) notes.push('No hat switch (the D-pad).');
  const outs = outputReportsOf(collections);
  notes.push(outs.length ? `Output reports: ${outs.map((o) => `id ${o.reportId} (${o.bytes} bytes)`).join(', ')}.` : 'No output reports (so no rumble through WebHID).');
  return { ok: notes.length === 1, reportId: found.reportId, notes };
}
