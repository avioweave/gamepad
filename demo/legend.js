// legend.js - the Legend: every explanation the drawing leaves out, plus the current mapping as a table.
import { BUTTONS, SWITCH_HELP, ACTIONS, ACTION_TEXT, actionActive, bindingText } from '../src/index.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function legendHtml(profile) {
  const rows = ACTIONS.map((a) => `<li>${esc(ACTION_TEXT[a])}: <b>${esc(bindingText(profile.bindings[a]))}</b>${actionActive(profile, a) ? '' : ' <i>(off: the triggers are set to ' + esc(profile.triggers) + ')</i>'}</li>`).join('');
  return `
<h4>The drawing</h4>
<ul>
  <li>Seen from above, as you hold it. A control turns <b>yellow</b> while it is held; the stick caps move with the sticks.</li>
  <li><b>LT / RT</b> (dashed) are the triggers on the back, under your index fingers; they fill as you squeeze. In D mode they are only on or off.</li>
  <li><b>LB / RB</b> are the shoulder buttons on the top edge, above the triggers.</li>
  <li>The plain oval in the middle is the center (guide) button: it does something only in X mode.</li>
  <li><b>MODE</b> and <b>VIB</b> are real buttons that the computer never hears about: the pad handles them itself.
      MODE swaps the left stick and the D-pad (the small light beside it is on while swapped). VIB turns rumble on or off.
      On the pretend pad, click them to try that.</li>
  <li>The X/D switch is not drawn: the maker's papers disagree on where it sits (side, front or top). The mode line under the drawing says what the browser sees.</li>
</ul>
<h4>The X/D switch</h4>
<p>${esc(SWITCH_HELP)}</p>
<h4>Buttons</h4>
<ul>${BUTTONS.map((b) => `<li><b>${esc(b.label)}</b>: ${esc(b.what)}</li>`).join('')}</ul>
<h4>Flight view</h4>
<ul>
  <li>The horizon tilts with <b>roll</b> and moves with <b>pitch</b> (pull the stick back: the nose rises).</li>
  <li>The marker on the bottom line is the <b>rudder</b>; the side bars are the left and right <b>wheel brakes</b>; the ring at the top right is where the pilot <b>looks</b>.</li>
  <li>Trim, flaps, gear and lights are listed beside it.</li>
</ul>
<h4>What the controls do (profile "${esc(profile.name)}")</h4>
<ul>${rows}</ul>
<p>Teach: press Teach on a row, then move or press the control you want. Changing the preset saves a copy ("My flight").</p>
<h4>Pretend pad</h4>
<ul>
  <li>Click a button to press it, drag a stick cap to move it, hold a trigger to squeeze it.</li>
  <li>The pretend switch acts like the real one: D makes the triggers on/off and the center button dead.</li>
</ul>
<h4>Good to know</h4>
<ul>
  <li>Browsers hide a pad until a button is pressed on it.</li>
  <li>The pad goes to sleep when left alone; press a button to wake it. Its tab turns amber after a minute without a change.</li>
  <li>Each pad pairs with its own receiver: three pads need three receivers.</li>
  <li>None of this has been checked on a real pad yet.</li>
</ul>`;
}
