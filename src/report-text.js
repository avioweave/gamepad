// report-text.js - "Ask the device": everything the browser says about a pad, as plain text for the page and for
// copying into a message. For a Gamepad API pad: its id string, mapping, buttons and axes, rumble support, and what
// the id means. For a WebHID pad (D mode): the whole HID description (from the pad itself) and the last raw report.
import { detectMode } from './mode.js';
import { describeDevice, outputReportsOf } from './hid-layout.js';
import { checkDModeLayout } from './descriptors.js';
import { toHex } from './protocol.js';

const f3 = (v) => (Number.isFinite(v) ? (v >= 0 ? ' ' : '') + v.toFixed(3) : String(v));

/** Text for one Gamepad (or pretend pad) as the Gamepad API shows it. */
export function gamepadText(gp) {
  if (!gp) return 'No gamepad.';
  const m = detectMode(gp);
  const act = gp.vibrationActuator;
  const lines = [
    `Gamepad API, index ${gp.index}${gp.pretend ? '  (PRETEND pad: made up by this page)' : ''}`,
    `id: "${gp.id}"`,
    `mapping: "${gp.mapping || ''}"${gp.mapping === 'standard' ? ' (the browser lays it out as the standard gamepad)' : ' (no standard layout from the browser)'}`,
    `connected: ${gp.connected}, timestamp: ${Math.round(gp.timestamp || 0)}`,
    `USB ids from the id string: ${m.ids}`,
    `mode: ${m.title}. ${m.text}`,
    `rumble: ${act ? `vibrationActuator present${act.type ? `, type "${act.type}"` : ''}${Array.isArray(act.effects) ? `, effects [${act.effects.join(', ')}]` : ''}` : 'no vibrationActuator (this browser offers no rumble for it)'}`,
    `buttons (${gp.buttons?.length ?? 0}):`,
  ];
  (gp.buttons || []).forEach((b, i) => lines.push(`  ${String(i).padStart(2)}: ${b.pressed ? 'pressed' : '-------'} value ${f3(b.value)}`));
  lines.push(`axes (${gp.axes?.length ?? 0}):`);
  (gp.axes || []).forEach((v, i) => lines.push(`  ${String(i).padStart(2)}: ${f3(v)}`));
  return lines.join('\n');
}

/** Text for a WebHID pad: identity, mode, the full description, the layout check, the last report. */
export function hidText(device, lastReport = null) {
  if (!device) return 'No device.';
  const m = detectMode(device);
  const check = checkDModeLayout(device.collections);
  const outs = outputReportsOf(device.collections);
  return [
    `WebHID${device.pretend ? '  (PRETEND device: made up by this page)' : ''}, opened: ${!!device.opened}`,
    `mode: ${m.title}. ${m.text}`,
    'description (read from the device):',
    describeDevice(device),
    `check: ${check.ok ? 'matches the public D-mode description' : 'differs from the public D-mode description'}`,
    ...check.notes.map((n) => `  ${n}`),
    `output reports: ${outs.length ? outs.map((o) => `id ${o.reportId} (${o.bytes} bytes)`).join(', ') : 'none'}`,
    `last input report: ${lastReport ? `id ${lastReport.reportId}, ${lastReport.bytes.length} bytes: ${toHex(lastReport.bytes)}` : 'none yet (press a button)'}`,
  ].join('\n');
}

/** The right text for a Pad from pads.js, plus everything the page knows about the browser. */
export function askTheDevice(pad, { nav = globalThis.navigator } = {}) {
  const head = [
    `AvioWeave Gamepad: Ask the device, ${new Date().toISOString()}`,
    `browser: ${nav?.userAgent || 'unknown'}`,
    `WebHID: ${nav?.hid ? 'available' : 'not available'}; Gamepad API: ${typeof nav?.getGamepads === 'function' ? 'available' : 'not available'}`,
  ];
  if (!pad) {
    const all = typeof nav?.getGamepads === 'function' ? [...(nav.getGamepads() || [])].filter(Boolean) : [];
    return [...head, '', all.length ? `The browser lists ${all.length} gamepad(s) but none is picked here:` : 'The browser lists no gamepads. Press a button on the pad (browsers hide pads until one is pressed). On a Mac, slide the switch to D.', ...all.map((g) => `  ${g.index}: "${g.id}" mapping "${g.mapping}"`)].join('\n');
  }
  const body = pad.source === 'webhid' ? hidText(pad.device, pad.lastReport) : gamepadText(pad.device);
  return [...head, `pad: ${pad.label} (${pad.source})`, '', body].join('\n');
}
