// Browser test for the demo page (headless Chromium via Playwright). No hardware: the pretend pad, then the Gamepad
// API MOCKED (navigator.getGamepads replaced before the page loads, with the id strings browsers use), then WebHID
// mocked with the library's pretend D-mode device.
//   exec python3 -m http.server 8765 --bind 127.0.0.1   (in the background; stop it by its pid)
//   NODE_PATH=<a node_modules with playwright> node test/browser-demo.mjs http://127.0.0.1:8765/ [shots-dir]
// require() honors NODE_PATH (ESM imports don't), so a shared Playwright install works.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = (process.argv[2] || 'http://127.0.0.1:8765/').replace(/\/?$/, '/');
const out = process.argv[3] || 'shots';
mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(url, { viewport = { width: 1440, height: 760 }, init = null, ctxOpts = {} } = {}) {
  const ctx = await browser.newContext({ viewport, ...ctxOpts });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.demo && window.demo.log.length > 0);
  await sleep(150);
  return { ctx, page, errors };
}
const logText = (page) => page.evaluate(() => window.demo.log.join('\n'));
const svgPoint = (page, x, y) => page.evaluate(([x, y]) => window.demo.picture.toPage(x, y), [x, y]);
const SPOT = { a: [548, 232], b: [600, 183], y: [548, 133], x: [497, 183], ls: [245, 295], rs: [447, 295], rt: [542, -30], lt: [148, -30], left: [114, 180], mode: [287, 192], vibration: [405, 192] };
async function clickSpot(page, id, hold = 120) {
  const [x, y] = await svgPoint(page, ...SPOT[id]);
  await page.mouse.move(x, y); await page.mouse.down(); await sleep(hold); await page.mouse.up(); await sleep(80);
}
async function layoutCheck(page, label) {
  const r = await page.evaluate(() => {
    const doc = document.documentElement, box = (sel) => document.querySelector(sel).getBoundingClientRect();
    const over = [];
    for (const [sel, id] of [['#flight', 'flight']]) {
      const b = box(sel);
      for (const fx of [0.1, 0.5, 0.9]) for (const fy of [0.1, 0.5, 0.9]) {
        const el = document.elementFromPoint(b.left + b.width * fx, b.top + b.height * fy);
        if (el && el.id !== id) over.push(`${sel}<-${el.tagName}#${el.id}`);
      }
    }
    const pic = box('.padpic');
    for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.3, 0.6]) {
      const el = document.elementFromPoint(pic.left + pic.width * fx, pic.top + pic.height * fy);
      if (el && !el.closest('svg.padpic')) over.push(`picture<-${el.tagName}#${el.id}`);
    }
    const cards = [...document.querySelectorAll('.card')].map((c) => c.getBoundingClientRect().bottom);
    return { sh: doc.scrollHeight, h: innerHeight, sw: doc.scrollWidth, w: innerWidth, bottom: Math.max(...cards), pic: [pic.width, pic.height], flight: [box('#flight').width, box('#flight').height], over };
  });
  check(`${label}: no page scrolling`, r.sh <= r.h && r.sw <= r.w, JSON.stringify({ sh: r.sh, h: r.h, sw: r.sw, w: r.w }));
  check(`${label}: every card ends inside the window`, r.bottom <= r.h, String(Math.round(r.bottom)));
  check(`${label}: drawing and flight view are a useful size`, r.pic[1] >= 250 && r.flight[0] >= 250, JSON.stringify(r.pic));
  check(`${label}: nothing laid over the flight view or the drawing`, r.over.length === 0, r.over.join(','));
}

// ============================================================ 1. pretend pad (no hardware at all)
{
  const { ctx, page, errors } = await open(base);
  await layoutCheck(page, '1440x760 pretend');
  await page.screenshot({ path: `${out}/pretend-1440x760.png` });
  check('a pretend pad is ready in slot 1, D mode', (await page.textContent('#modeTitle')) === 'D mode (pretend)' && (await page.textContent('#modeIds')).includes('046d:c219'));

  await clickSpot(page, 'a', 300);
  let log = await logText(page);
  check('clicking A on the drawing presses and releases A', /Pad 1: A down/.test(log) && /Pad 1: A up/.test(log));
  const [ax, ay] = await svgPoint(page, ...SPOT.a);
  await page.mouse.move(ax, ay); await page.mouse.down(); await sleep(120);
  check('A lights up while held', await page.evaluate(() => window.demo.picture.parts.a.classList.contains('on')));
  await page.mouse.up(); await sleep(80);

  // drag the left stick to the right: roll goes to +1, the cap moves
  const [lx, ly] = await svgPoint(page, ...SPOT.ls);
  await page.mouse.move(lx, ly); await page.mouse.down();
  await page.mouse.move(lx + 90, ly, { steps: 6 }); await sleep(120);
  const rolled = await page.evaluate(() => ({ roll: window.demo.flights.get(1).out.roll, t: window.demo.picture.parts.ls.getAttribute('transform') }));
  check('dragging the left stick right rolls right (+1) and moves the cap', rolled.roll > 0.95 && /translate\(1[0-9]/.test(rolled.t), JSON.stringify(rolled));
  await page.mouse.up(); await sleep(100);
  check('letting go springs the stick back (roll 0)', await page.evaluate(() => window.demo.flights.get(1).out.roll) === 0);

  // hold RT: D mode trigger is on/off, the rudder swings smoothly toward +1
  const [rx, ry] = await svgPoint(page, ...SPOT.rt);
  await page.mouse.move(rx, ry); await page.mouse.down(); await sleep(100);
  const r1 = await page.evaluate(() => window.demo.flights.get(1).out.rudder);
  await sleep(500);
  const r2 = await page.evaluate(() => window.demo.flights.get(1).out.rudder);
  await page.mouse.up();
  check('holding RT swings the rudder smoothly to +1', r1 > 0 && r1 < 1 && r2 === 1, `${r1} -> ${r2}`);

  await clickSpot(page, 'y'); await clickSpot(page, 'x');
  log = await logText(page);
  check('Y = gear up, X = lights on', /Pad 1: Gear up/.test(log) && /Pad 1: Lights on/.test(log));

  // MODE on the pretend pad swaps the left stick and the D-pad; its light comes on
  await clickSpot(page, 'mode');
  await clickSpot(page, 'left', 200);
  const swapped = await page.evaluate(() => ({ lit: window.demo.picture.parts.light.classList.contains('lit') }));
  log = await logText(page);
  check('pretend MODE: the light comes on and the D-pad drives the left stick', swapped.lit && /MODE on/.test(log) && !/Pad 1: LEFT down/.test(log.split('MODE on')[1]));
  await clickSpot(page, 'mode');

  // rumble
  await page.click('#rumble');
  await sleep(120);
  const shaking = await page.evaluate(() => document.querySelector('.padpic').classList.contains('shake'));
  await sleep(600);
  log = await logText(page);
  check('Rumble test on the pretend pad plays dual-rumble and shakes the drawing', shaking && /rumble done \("complete"\)/.test(log));
  await clickSpot(page, 'vibration');
  await page.click('#rumble'); await sleep(150);
  check('with pretend VIB off, the drawing stays still', !(await page.evaluate(() => document.querySelector('.padpic').classList.contains('shake'))));
  await sleep(500);

  // Ask the device
  await page.click('#ask');
  const ask = await page.textContent('#pane-ask');
  check('Ask the device prints the id string, mapping, buttons and axes', /id: "Pretend pad \(STANDARD GAMEPAD Vendor: 046d Product: c219\)"/.test(ask) && /mapping: "standard"/.test(ask) && /buttons \(17\)/.test(ask) && /axes \(4\)/.test(ask));
  await page.screenshot({ path: `${out}/ask-pretend.png` });

  // Copy the raw log
  await page.click('.dock .tab[data-pane="log"]');
  await page.click('#copy'); await sleep(200);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check('Copy puts the whole raw log on the clipboard', clip === (await logText(page)) && clip.includes('Gear up'));

  // Legend
  await page.click('.dock .tab[data-pane="legend"]');
  const legend = await page.textContent('#pane-legend');
  check('Legend explains the drawing, the X/D switch and the mapping', /dashed/.test(legend) && /X makes it act like a console controller/.test(legend) && /Landing gear up \/ down: Y/.test(legend));
  await page.screenshot({ path: `${out}/legend.png` });

  // Teach: gear -> B, saved as "My flight", survives a reload
  await page.click('#mapTable tr[data-action="gear"] button');
  check('Teach shows what to do', /press the control for "Landing gear up \/ down"/.test(await page.textContent('#teachState')));
  await clickSpot(page, 'b', 150);
  await sleep(100);
  const taught = await page.evaluate(() => ({ name: window.demo.store.activeName(1), gear: window.demo.store.active(1).bindings.gear }));
  check('Teach binds gear to B and saves a copy of the preset', taught.name === 'My flight' && taught.gear.button === 'b', JSON.stringify(taught));
  await page.selectOption('#triggers', 'brakes');
  await page.reload();
  await page.waitForFunction(() => window.demo && window.demo.pads.list.length > 0);
  await sleep(150);
  const after = await page.evaluate(() => ({ name: window.demo.store.activeName(1), p: window.demo.store.active(1), sel: document.querySelector('#profile').value, trig: document.querySelector('#triggers').value }));
  check('after a reload pad 1 still uses "My flight" (gear = B, triggers = brakes)', after.name === 'My flight' && after.p.bindings.gear.button === 'b' && after.sel === 'My flight' && after.trig === 'brakes', JSON.stringify(after.p.bindings.gear));
  await clickSpot(page, 'b');
  check('the taught button works after the reload', /Pad 1: Gear up/.test(await logText(page)));
  const [tx, ty] = await svgPoint(page, ...SPOT.lt);
  await page.mouse.move(tx, ty); await page.mouse.down(); await sleep(150);
  check('triggers as brakes: LT brakes the left wheel', await page.evaluate(() => window.demo.flights.get(1).out.brakeLeft) === 1);
  await page.mouse.up();

  // pretend switch to X: analog triggers, mode line follows
  await page.click('#pretendX'); await sleep(150);
  check('pretend switch X: the mode line says X mode', (await page.textContent('#modeTitle')) === 'X mode (pretend)' && /c21f/.test(await page.textContent('#modeIds')));
  await page.click('#pretendD'); await sleep(100);

  // three pretend pads, no fourth
  await page.click('#addPretend'); await page.click('#addPretend'); await sleep(100);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map((t) => !t.disabled));
  check('three pretend pads fill three tabs; Add is then off', tabs.every(Boolean) && await page.isDisabled('#addPretend'));
  await page.click('#tabs .tab[data-slot="3"]');
  await clickSpot(page, 'a');
  log = await logText(page);
  check('pad 3 reports on its own', /Pad 3: A down/.test(log));

  await ctx.close();
  check('no page errors (pretend)', errors.length === 0, errors.join(' | '));
}

// ============================================================ 2. 1280x700 layout
{
  const { ctx, page, errors } = await open(base + '?pads=3', { viewport: { width: 1280, height: 700 } });
  await layoutCheck(page, '1280x700 three pretend pads');
  await page.screenshot({ path: `${out}/pretend-1280x700.png` });
  await ctx.close();
  check('no page errors (1280x700)', errors.length === 0, errors.join(' | '));
}

// ============================================================ 3. Gamepad API mocked: a real-looking pad in D mode (Chrome's id format)
const mockGamepads = (pads) => {
  window.__pads = pads.map((p, i) => ({
    id: p.id, index: i, mapping: p.mapping, connected: true, timestamp: 1,
    buttons: Array.from({ length: p.buttons }, () => ({ pressed: false, touched: false, value: 0 })),
    axes: Array.from({ length: p.axes }, (_, k) => (k === 9 ? 9 / 7 : 0)),
    vibrationActuator: p.rumble ? { type: 'dual-rumble', effects: ['dual-rumble'], calls: [], playEffect(type, params) { this.calls.push({ type, ...params }); return Promise.resolve('complete'); }, reset() { return Promise.resolve('complete'); } } : null,
  }));
  window.__press = (i, b, on) => { const g = window.__pads[i]; g.buttons[b] = { pressed: on, touched: on, value: on ? 1 : 0 }; g.timestamp++; };
  window.__axis = (i, a, v) => { const g = window.__pads[i]; g.axes[a] = v; g.timestamp++; };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { value: () => window.__pads.slice(), configurable: true });
  if (pads.noHid) Object.defineProperty(Navigator.prototype, 'hid', { get: () => undefined, configurable: true });
};
{
  const init = `(${mockGamepads.toString()})([{ id: 'Wireless pad (STANDARD GAMEPAD Vendor: 046d Product: c219)', mapping: 'standard', buttons: 16, axes: 4, rumble: true }])`;
  const { ctx, page, errors } = await open(base + '?pretend=0', { init });
  check('mocked D-mode pad (Chrome id format) is picked up as Pad 1 through the Gamepad API', /Pad 1 connected: Gamepad API, id "Wireless pad/.test(await logText(page)));
  check('mode line: D mode, USB 046d:c219', (await page.textContent('#modeTitle')) === 'D mode' && (await page.textContent('#modeIds')) === 'USB 046d:c219');
  check('no pretend switch for a real pad', await page.isHidden('#pretendRow'));
  await page.evaluate(() => window.__press(0, 0, true)); await sleep(100);
  check('standard button 0 = A: logged and lit on the drawing', /Pad 1: A down/.test(await logText(page)) && await page.evaluate(() => window.demo.picture.parts.a.classList.contains('on')));
  await page.evaluate(() => { window.__press(0, 0, false); window.__axis(0, 0, -1); window.__press(0, 4, true); }); await sleep(100);
  const roll = await page.evaluate(() => window.demo.flights.get(1).out.roll);
  await page.evaluate(() => { window.__axis(0, 0, 0); window.__axis(0, 1, 1); }); await sleep(100);
  const o = await page.evaluate(() => window.demo.flights.get(1).out);
  check('left stick full left: roll -1; pulled back: pitch +1 (nose up)', roll === -1 && o.pitch === 1 && o.roll === 0, JSON.stringify([roll, o.pitch]));
  check('LB (standard button 4) moved the flaps up? (already up: stays 0)', o.flaps === 0);
  await page.evaluate(() => { window.__press(0, 4, false); window.__press(0, 5, true); }); await sleep(80);
  await page.evaluate(() => window.__press(0, 5, false)); await sleep(80);
  check('RB (standard button 5) = flaps down one notch', await page.evaluate(() => window.demo.flights.get(1).out.flaps) === 1);
  await page.evaluate(() => { window.__axis(0, 0, 0.05); window.__axis(0, 1, -0.08); }); await sleep(80);
  const dz = await page.evaluate(() => window.demo.pads.bySlot(1).state.axes);
  check('a resting wobble inside the dead zone reads 0', dz.leftX === 0 && dz.leftY === 0);
  await page.click('#rumble'); await sleep(150);
  const calls = await page.evaluate(() => window.__pads[0].vibrationActuator.calls);
  check('Rumble test calls playEffect("dual-rumble") with strong 0.8, weak 0.5, 500 ms', calls.length === 1 && calls[0].type === 'dual-rumble' && calls[0].strongMagnitude === 0.8 && calls[0].weakMagnitude === 0.5 && calls[0].duration === 500, JSON.stringify(calls));
  check('rumble result logged with the VIBRATION button hint', /rumble done \("complete"\)\. Did you feel it\?/.test(await logText(page)));
  check('Experiment is off for a Gamepad API pad', await page.isDisabled('#experiment'));
  await page.click('#ask');
  const ask = await page.textContent('#pane-ask');
  check('Ask the device: id string, mapping "standard", 16 buttons, 4 axes, rumble present', /id: "Wireless pad \(STANDARD GAMEPAD Vendor: 046d Product: c219\)"/.test(ask) && /mapping: "standard"/.test(ask) && /buttons \(16\)/.test(ask) && /axes \(4\)/.test(ask) && /vibrationActuator present/.test(ask));
  await page.screenshot({ path: `${out}/mock-dmode-ask.png` });
  // calibration
  await page.evaluate(() => { window.__axis(0, 0, 0.1); window.__axis(0, 1, 0); });
  await page.click('#calibrate'); await sleep(150);
  await page.click('#calibrate');
  for (const v of [-0.8, 0.9, 0.1]) { await page.evaluate((v) => window.__axis(0, 0, v), v); await sleep(60); }
  await page.click('#calibrate'); await sleep(60);
  const cal = await page.evaluate(() => ({ s: window.demo.store.calibration(1), x: window.demo.pads.bySlot(1).state.axes.leftX }));
  check('calibration learns the off-center rest (0.1) and the ends, and a resting stick then reads 0', cal.s.leftX.center === 0.1 && cal.s.leftX.min === -0.8 && cal.s.leftX.max === 0.9 && cal.x === 0, JSON.stringify(cal));
  // idle / sleep hint after a minute without change (time is moved forward, not waited for)
  await page.evaluate(() => { window.demo.pads.bySlot(1).lastChange -= 75000; }); await sleep(100);
  check('a pad idle for over a minute gets the "may be asleep" hint', /may be asleep/.test(await page.textContent('#modeHint')) && await page.evaluate(() => document.querySelector('#tabs .tab[data-slot="1"]').classList.contains('asleep')));
  await ctx.close();
  check('no page errors (mocked D mode)', errors.length === 0, errors.join(' | '));
}

// ============================================================ 4. Gamepad API mocked: no standard mapping (Firefox id format), X mode, three pads, no WebHID
{
  const pads = [
    { id: '046d-c219-Wireless pad', mapping: '', buttons: 12, axes: 10, rumble: false },
    { id: 'Wireless pad (Vendor: 046d Product: c21f)', mapping: '', buttons: 11, axes: 6, rumble: true },
    { id: 'Other pad (STANDARD GAMEPAD Vendor: 1234 Product: 5678)', mapping: 'standard', buttons: 17, axes: 4, rumble: false },
    { id: 'Fourth pad (STANDARD GAMEPAD Vendor: 1234 Product: 9999)', mapping: 'standard', buttons: 17, axes: 4, rumble: false },
  ];
  pads.noHid = true;
  const init = `(${mockGamepads.toString()})(Object.assign(${JSON.stringify(pads)}, { noHid: true }))`;
  const { ctx, page, errors } = await open(base + '?pretend=0', { init });
  const log0 = await logText(page);
  check('three mocked pads take slots 1-3; the fourth is refused with a message', await page.evaluate(() => window.demo.pads.list.length) === 3 && /all 3 places are taken/.test(log0));
  check('no WebHID: the note shows and Connect is off', await page.isVisible('#noHid') && await page.isDisabled('#connectHid'));
  await page.click('#tabs .tab[data-slot="1"]');
  check('pad 1 (Firefox id format, no standard mapping) is D mode and says the D-mode order is used', (await page.textContent('#modeTitle')) === 'D mode' && /does not map it/.test(await page.textContent('#modeText')));
  await page.evaluate(() => { window.__press(0, 1, true); window.__axis(0, 9, -1 + (2 * 6) / 7); window.__axis(0, 5, -1); }); await sleep(100);
  const st = await page.evaluate(() => window.demo.pads.bySlot(1).state);
  check('D-mode order: HID button 2 = A, hat axis 9 = D-pad left, axis 5 (Rz) = right stick Y', st.buttons.a && st.buttons.left && st.axes.rightY === -1, JSON.stringify(st.buttons));
  check('D-pad left = rudder trim left', /Pad 1: Rudder trim -2%/.test(await logText(page)));
  await page.click('#rumble'); await sleep(100);
  check('no vibrationActuator: the rumble test says so plainly', /rumble not available: This browser offers no rumble for this pad/.test(await logText(page)));
  await page.click('#tabs .tab[data-slot="2"]');
  check('pad 2 is X mode', (await page.textContent('#modeTitle')) === 'X mode' && /WebHID cannot open it/.test(await page.textContent('#modeText')));
  await page.click('#tabs .tab[data-slot="3"]');
  check('pad 3 is "some other controller"', (await page.textContent('#modeTitle')) === 'Some other controller');
  await page.screenshot({ path: `${out}/mock-three-pads.png` });
  await page.evaluate(() => { window.__pads.splice(0, 1); window.__pads.forEach((p, i) => { p.index = i; }); }); await sleep(150);
  check('when pad 1 leaves, its slot goes to the waiting fourth pad', /Pad 1 disconnected/.test(await logText(page)) && await page.evaluate(() => window.demo.pads.list.length) === 3);
  await ctx.close();
  check('no page errors (three mocked pads)', errors.length === 0, errors.join(' | '));
}

// ============================================================ 5. WebHID mocked with the library's pretend D-mode device
{
  const { ctx, page, errors } = await open(base + '?pretend=0');
  await page.evaluate(async () => {
    const m = await import('./src/pretend.js');
    window.__hidDev = m.createPretendHidDevice();
    window.demo.pads.nav.hid = m.createPretendNavigator({ hidDevices: [window.__hidDev] }).hid;
  });
  await page.click('#connectHid'); await sleep(150);
  let log = await logText(page);
  check('Connect (WebHID) opens the D-mode device and checks its description', /Pad 1 connected: WebHID/.test(log) && /Output reports: id 3 \(7 bytes\)/.test(log));
  check('the first input report is logged as raw hex', /Pad 1 report 1 \(7 bytes\): 80 80 80 80 08 00 00/.test(log));
  await page.evaluate(() => { window.__hidDev.press('y'); window.__hidDev.stick('right', 1, 0); }); await sleep(80);
  log = await logText(page);
  check('a WebHID report presses Y (gear up) and moves the right stick', /Pad 1: Y down/.test(log) && /Gear up/.test(log) && await page.evaluate(() => window.demo.pads.bySlot(1).state.axes.rightX) === 1);
  check('Experiment is on for a WebHID pad', !(await page.isDisabled('#experiment')));
  await page.click('#experiment'); await sleep(900);
  log = await logText(page);
  const sent = await page.evaluate(() => window.__hidDev.sent);
  check('Experiment sends report 3 start then stop and logs both', sent.length === 2 && sent[0].reportId === 3 && sent[0].bytes[0] === 0x51 && sent[1].bytes[0] === 0xf3 && /Sent report 3: 51 00 99 00 99 00 00/.test(log), JSON.stringify(sent));
  await page.click('#ask');
  const ask = await page.textContent('#pane-ask');
  check('Ask the device (WebHID) prints the HID description and the last report', /description \(read from the device\)/.test(ask) && /Hat switch/.test(ask) && /output \(computer to device\) report id 3/.test(ask) && /last input report: id 1, 7 bytes/.test(ask));
  await page.screenshot({ path: `${out}/webhid-ask.png` });
  await ctx.close();
  check('no page errors (WebHID)', errors.length === 0, errors.join(' | '));
}

// ============================================================ 6. no brand or model names in what the page shows
{
  const { ctx, page } = await open(base);
  const words = await page.evaluate(async () => {
    const texts = [document.title, document.body.innerText, document.querySelector('meta[name=description]').content];
    window.demo.showPane('legend'); texts.push(document.querySelector('#pane-legend').innerText);
    return texts.join('\n');
  });
  const banned = /logi|f710|f510|f310|rumblepad|xbox|microsoft|playstation|sony/i;
  check('no brand or model names on the page', !banned.test(words), (words.match(banned) || [])[0] || '');
  await ctx.close();
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
