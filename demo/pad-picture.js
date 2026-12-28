// pad-picture.js - a clean top-down drawing of the pad (SVG), with live highlights.
//
// Controls sit where the maker's product photo shows them (front view): D-pad upper left, face buttons upper right
// (Y top, X left, B right, A bottom), BACK / center button / START across the middle, MODE (with its light to its
// right) under BACK, VIBRATION under START, the two sticks low and close together, shoulder buttons on the top
// edge. The triggers are behind the shoulder buttons, so they are drawn dashed above them ("behind").
// The X/D switch is not drawn: the maker's documents disagree on where it is (side, front or top).
// Short labels only; the Legend explains everything. State is shown by highlight and by moving the stick caps.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent = null) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};

export const VIEW = { x: 0, y: -60, w: 690, h: 514 };
export const SPOTS = {
  dpad: { x: 145, y: 180 },
  y: { x: 548, y: 133, r: 21 }, x: { x: 497, y: 183, r: 21 }, b: { x: 600, y: 183, r: 21 }, a: { x: 548, y: 232, r: 21 },
  back: { x: 275, y: 140 }, start: { x: 418, y: 140 }, guide: { x: 345, y: 156 },
  mode: { x: 287, y: 192 }, light: { x: 322, y: 203 }, vibration: { x: 405, y: 192 },
  ls: { x: 245, y: 295, r: 46 }, rs: { x: 447, y: 295, r: 46 },
  lb: { x: 148, y: 12 }, rb: { x: 542, y: 12 }, lt: { x: 148, y: -30 }, rt: { x: 542, y: -30 },
};
const FACE = { y: '#f2a516', x: '#2f6fd6', b: '#d93636', a: '#3fa34d' };
const STICK_TRAVEL = 18;

export function createPadPicture(host) {
  const svg = el('svg', { viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`, class: 'padpic', role: 'img', 'aria-label': 'Top-down drawing of the gamepad; pressed controls light up' });
  host.appendChild(svg);
  const parts = {};
  const tag = (g, id) => { g.dataset.control = id; parts[id] = g; return g; };

  // triggers (behind, dashed) with a fill that rises as they are squeezed
  for (const id of ['lt', 'rt']) {
    const s = SPOTS[id], g = tag(el('g', { class: 'ctl trigger' }, svg), id);
    el('rect', { x: s.x - 42, y: s.y - 22, width: 84, height: 40, rx: 12, class: 'shell dashed' }, g);
    el('rect', { x: s.x - 42, y: s.y + 18, width: 84, height: 0, rx: 10, class: 'fill' }, g);
    el('text', { x: s.x, y: s.y + 4, class: 'lbl' }, g).textContent = id.toUpperCase();
  }
  // shoulder buttons
  for (const id of ['lb', 'rb']) {
    const s = SPOTS[id], g = tag(el('g', { class: 'ctl' }, svg), id);
    el('rect', { x: s.x - 55, y: s.y - 12, width: 110, height: 26, rx: 11, class: 'shell' }, g);
    el('text', { x: s.x, y: s.y + 6, class: 'lbl' }, g).textContent = id.toUpperCase();
  }
  // body
  el('path', { class: 'body', d: 'M150 40 C215 28 280 52 345 52 C410 52 475 28 540 40 C640 58 682 190 686 320 C690 418 646 446 602 432 C560 418 540 372 500 360 C455 348 420 372 345 372 C270 372 235 348 190 360 C150 372 130 418 88 432 C44 446 0 418 4 320 C8 190 50 58 150 40 Z' }, svg);
  el('circle', { cx: 145, cy: 180, r: 78, class: 'well' }, svg);
  el('circle', { cx: 548, cy: 183, r: 82, class: 'well' }, svg);
  // D-pad: four arms of a cross
  const dp = SPOTS.dpad;
  const arm = { up: [dp.x - 17, dp.y - 55, 34, 42], down: [dp.x - 17, dp.y + 13, 34, 42], left: [dp.x - 55, dp.y - 17, 42, 34], right: [dp.x + 13, dp.y - 17, 42, 34] };
  el('rect', { x: dp.x - 17, y: dp.y - 17, width: 34, height: 34, class: 'shell dark' }, svg);
  for (const [id, [x, y, w, h]] of Object.entries(arm)) {
    const g = tag(el('g', { class: 'ctl dpad' }, svg), id);
    el('rect', { x, y, width: w, height: h, rx: 6, class: 'shell dark' }, g);
    const cx = x + w / 2, cy = y + h / 2, t = 7;
    const tri = { up: `${cx},${cy - t} ${cx - t},${cy + t / 2} ${cx + t},${cy + t / 2}`, down: `${cx},${cy + t} ${cx - t},${cy - t / 2} ${cx + t},${cy - t / 2}`, left: `${cx - t},${cy} ${cx + t / 2},${cy - t} ${cx + t / 2},${cy + t}`, right: `${cx + t},${cy} ${cx - t / 2},${cy - t} ${cx - t / 2},${cy + t}` }[id];
    el('polygon', { points: tri, class: 'arrow' }, g);
  }
  // face buttons
  for (const id of ['y', 'x', 'b', 'a']) {
    const s = SPOTS[id], g = tag(el('g', { class: 'ctl face' }, svg), id);
    el('circle', { cx: s.x, cy: s.y, r: s.r, class: 'shell', style: `fill:${FACE[id]}` }, g);
    el('text', { x: s.x, y: s.y + 7, class: 'lbl face-lbl' }, g).textContent = id.toUpperCase();
  }
  // center row
  for (const id of ['back', 'start']) {
    const s = SPOTS[id], g = tag(el('g', { class: 'ctl small' }, svg), id);
    el('rect', { x: s.x - 20, y: s.y - 12, width: 40, height: 24, rx: 10, class: 'shell dark' }, g);
    el('text', { x: s.x, y: s.y + 30, class: 'lbl tiny' }, g).textContent = id.toUpperCase();
  }
  {
    const s = SPOTS.guide, g = tag(el('g', { class: 'ctl' }, svg), 'guide');
    el('ellipse', { cx: s.x, cy: s.y, rx: 34, ry: 24, class: 'shell light' }, g);
  }
  // MODE and VIBRATION: real buttons the computer never hears about (the pad handles them itself)
  for (const id of ['mode', 'vibration']) {
    const s = SPOTS[id], g = tag(el('g', { class: 'ctl small local' }, svg), id);
    el('rect', { x: s.x - 18, y: s.y - 11, width: 36, height: 22, rx: 9, class: 'shell dark' }, g);
    el('text', { x: s.x, y: s.y + 28, class: 'lbl tiny' }, g).textContent = id === 'mode' ? 'MODE' : 'VIB';
  }
  parts.light = el('circle', { cx: SPOTS.light.x, cy: SPOTS.light.y, r: 5, class: 'lamp' }, svg);
  // sticks: a well and a cap that moves with the stick
  for (const id of ['ls', 'rs']) {
    const s = SPOTS[id];
    el('circle', { cx: s.x, cy: s.y, r: s.r + 8, class: 'well deep' }, svg);
    const g = tag(el('g', { class: 'ctl stick' }, svg), id);
    el('circle', { cx: s.x, cy: s.y, r: s.r - 12, class: 'shell dark cap' }, g);
    el('circle', { cx: s.x, cy: s.y, r: s.r - 24, class: 'grip' }, g);
  }

  let shakeUntil = 0;
  return {
    svg, parts,
    /** Draw a pad state ({ axes, buttons }); `extra`: { light: bool, rumbling: bool, local: { mode, vibration } }. */
    update(state, extra = {}) {
      const b = state?.buttons || {}, a = state?.axes || {};
      for (const id of Object.keys(parts)) {
        if (id === 'light') continue;
        const on = id === 'lt' ? a.leftTrigger > 0.02 || b.lt : id === 'rt' ? a.rightTrigger > 0.02 || b.rt : !!b[id];
        parts[id].classList.toggle('on', !!on || !!extra.local?.[id]);
      }
      for (const [id, x, y] of [['ls', a.leftX, a.leftY], ['rs', a.rightX, a.rightY]]) {
        parts[id].setAttribute('transform', `translate(${(x || 0) * STICK_TRAVEL} ${(y || 0) * STICK_TRAVEL})`);
      }
      for (const [id, v] of [['lt', a.leftTrigger], ['rt', a.rightTrigger]]) {
        const s = SPOTS[id], h = Math.max(0, Math.min(1, v || 0)) * 40;
        const f = parts[id].querySelector('.fill');
        f.setAttribute('y', s.y + 18 - h); f.setAttribute('height', h);
      }
      parts.light.classList.toggle('lit', !!extra.light);
      if (extra.rumbling) shakeUntil = Date.now() + 120;
      svg.classList.toggle('shake', Date.now() < shakeUntil);
    },
    /** Which control a page point is on (for the pretend pad's mouse controls). */
    controlAt(clientX, clientY) {
      const hit = document.elementFromPoint(clientX, clientY)?.closest?.('[data-control]');
      return hit && svg.contains(hit) ? hit.dataset.control : null;
    },
    /** Page point -> drawing coordinates. */
    toLocal(clientX, clientY) {
      const r = svg.getBoundingClientRect();
      const scale = Math.min(r.width / VIEW.w, r.height / VIEW.h);
      const ox = r.left + (r.width - VIEW.w * scale) / 2, oy = r.top + (r.height - VIEW.h * scale) / 2;
      return [VIEW.x + (clientX - ox) / scale, VIEW.y + (clientY - oy) / scale];
    },
    /** Drawing coordinates -> page point (tests). */
    toPage(x, y) {
      const r = svg.getBoundingClientRect();
      const scale = Math.min(r.width / VIEW.w, r.height / VIEW.h);
      const ox = r.left + (r.width - VIEW.w * scale) / 2, oy = r.top + (r.height - VIEW.h * scale) / 2;
      return [ox + (x - VIEW.x) * scale, oy + (y - VIEW.y) * scale];
    },
    stickTravel: STICK_TRAVEL,
  };
}
