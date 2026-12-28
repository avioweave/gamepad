// rumble.js - making the pad's two motors buzz, where that is possible.
//
// The pad has two rumble motors (the maker lists "vibration feedback"; a VIBRATION button on the pad turns it on or
// off). How a page can reach them:
//   - Gamepad API: `gamepad.vibrationActuator.playEffect('dual-rumble', { duration, strongMagnitude,
//     weakMagnitude })` (W3C Gamepad spec). Strong = the heavy, slow motor; weak = the light, fast one. Only where the
//     browser supports rumble for that controller: Chrome on Windows does for XInput controllers (X mode). Chrome's
//     source shows no rumble support for this pad's D mode, and on macOS Chrome does not see X mode at all. NOT YET
//     SEEN on a real pad.
//   - WebHID, D mode: the description lists one 7-byte output report (id 3) with no documented meaning. The
//     experiment (protocol.js RUMBLE_EXPERIMENT) sends a pattern seen on a similar pad, waits, then sends "stop",
//     and reports every step. UNVERIFIED: it may do nothing, or the pad may ignore it.
import { RUMBLE_EXPERIMENT, toHex } from './protocol.js';
import { outputReportsOf } from './hid-layout.js';

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Rumble a Gamepad (or pretend pad). Never throws: resolves { ok, path: 'gamepad', result } or { ok: false, reason }. */
export async function rumbleGamepad(gp, { strong = 0.6, weak = 0.6, duration = 400 } = {}) {
  const act = gp?.vibrationActuator;
  if (!act || typeof act.playEffect !== 'function') {
    return { ok: false, path: 'gamepad', reason: 'This browser offers no rumble for this pad (no vibrationActuator). In D mode, try the WebHID Experiment.' };
  }
  if (Array.isArray(act.effects) && act.effects.length && !act.effects.includes('dual-rumble')) {
    return { ok: false, path: 'gamepad', reason: `This pad's vibrationActuator offers ${act.effects.join(', ')}, not dual-rumble.` };
  }
  try {
    const result = await act.playEffect('dual-rumble', { startDelay: 0, duration: Math.max(0, Math.round(duration)), strongMagnitude: clamp01(strong), weakMagnitude: clamp01(weak) });
    return { ok: result === 'complete' || result === 'preempted', path: 'gamepad', result: String(result) };
  } catch (e) {
    return { ok: false, path: 'gamepad', reason: `playEffect failed: ${e?.name || 'Error'}: ${e?.message || e}` };
  }
}

/** Stop any rumble (Gamepad API reset()). */
export async function stopRumble(gp) {
  try { await gp?.vibrationActuator?.reset?.(); return true; } catch { return false; }
}

/**
 * EXPERIMENT: rumble a D-mode pad through WebHID with the guessed report, then stop. Resolves { ok, steps } where
 * steps are log lines ("sent report 3: 51 00 99 00 99 00 00", "the device rejected it: ..."). `ok` only means the
 * browser accepted the reports; whether the pad buzzed is for the person holding it to say.
 */
export async function rumbleExperimentHid(device, { strong = 0.6, weak = 0.6, duration = 600 } = {}) {
  const steps = [];
  if (!device?.opened) return { ok: false, steps: ['The pad is not open.'] };
  const outs = outputReportsOf(device.collections);
  const out = outs.find((o) => o.reportId === RUMBLE_EXPERIMENT.reportId);
  steps.push(outs.length ? `The description lists output reports: ${outs.map((o) => `id ${o.reportId}, ${o.bytes} bytes`).join('; ')}.` : 'The description lists no output reports.');
  if (!out) return { ok: false, steps: [...steps, `No output report ${RUMBLE_EXPERIMENT.reportId}, so nothing was sent.`] };
  const pad = (arr) => { const b = new Uint8Array(out.bytes); b.set(arr.slice(0, out.bytes)); return b; };
  const start = pad(RUMBLE_EXPERIMENT.start(strong, weak)), stop = pad(RUMBLE_EXPERIMENT.stop());
  try {
    await device.sendReport(RUMBLE_EXPERIMENT.reportId, start);
    steps.push(`Sent report ${RUMBLE_EXPERIMENT.reportId}: ${toHex(start)} (start: strong ${Math.round(clamp01(strong) * 100)}%, weak ${Math.round(clamp01(weak) * 100)}%). Did the pad buzz?`);
  } catch (e) {
    return { ok: false, steps: [...steps, `The browser or pad rejected the start report: ${e?.name || 'Error'}: ${e?.message || e}`] };
  }
  await sleep(duration);
  try {
    await device.sendReport(RUMBLE_EXPERIMENT.reportId, stop);
    steps.push(`Sent report ${RUMBLE_EXPERIMENT.reportId}: ${toHex(stop)} (stop) after ${duration} ms.`);
  } catch (e) {
    return { ok: false, steps: [...steps, `The stop report was rejected: ${e?.name || 'Error'}: ${e?.message || e}. If it keeps buzzing, unplug the receiver.`] };
  }
  steps.push('If nothing happened: check the pad\'s VIBRATION button (it turns rumble on and off), then note it in the log.');
  return { ok: true, steps };
}
