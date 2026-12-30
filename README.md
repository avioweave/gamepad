# AvioWeave Gamepad

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


AvioWeave Gamepad. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

This library reads a **wireless gamepad** (the hand-held kind of game controller, with two thumb sticks, two triggers,
a D-pad, shoulder and face buttons, a small **X/D mode switch**, and a tiny USB **receiver** that plugs into the
computer) straight from a web page, and turns it into flight controls: pitch and roll on the left stick, rudder or
wheel brakes on the triggers, looking around on the right stick, trim on the D-pad, flaps on the shoulder buttons, and
gear and lights on the face buttons. Plain JavaScript modules, no dependencies, no build step.

What is in the box:

- a **Gamepad API reader** that works in either switch position and uses the browser's standard layout when it has one;
- an optional **WebHID reader** for D mode that reads the pad's report layout **from the pad's own description**;
- a **pretend pad**, so the demo and the tests work with no hardware at all;
- **dead zones and calibration**;
- **mode detection** that says which switch position the pad is in, and explains the switch in plain words;
- **up to three pads** at once (each with its own receiver);
- **rumble**, where the browser allows it, plus a clearly marked **experiment** for D mode;
- a **flight preset**, **Teach** (press a control to bind it) and **saved profiles**.

> **Status: 0.1.0, written before any real pad was available.** Nothing here has been seen on a real pad yet. Every
> fact below says where it came from and is marked **not yet seen on a real pad**. The first session with a real
> receiver should follow "First test with a real pad" and copy the results back here.

## What a gamepad is

A gamepad is the controller you hold in both hands, the kind that comes with a game console. Your thumbs rest on the
top, your index fingers on the top edge.

- **Thumb sticks** (two): small joysticks for your thumbs. Each reports how far it is pushed left/right and up/down,
  from -1 to +1. Let go and a spring brings it back to the middle. Each one also clicks when you press it straight
  down (that counts as a button).
- **D-pad** ("direction pad"): the plus-shaped rocker on the left. It only knows eight directions and "nothing".
- **Face buttons**: the four round buttons on the right, lettered **A** (bottom), **B** (right), **X** (left) and
  **Y** (top).
- **Shoulder buttons** (**LB**, **RB**): on the top edge, under your index fingers.
- **Triggers** (**LT**, **RT**): behind the shoulder buttons, squeezed with your index fingers. In X mode they report
  how far they are squeezed (0 to 1); in D mode they are only on or off.
- **BACK** and **START**: two small buttons in the middle; a **center button** between them (it only does something
  in X mode).
- **MODE** and **VIBRATION**: two small buttons the computer never hears about. The pad handles them itself (see
  below).

A pad knows nothing about airplanes. It reports numbers; the page decides what they mean. In a flight simulator:

| Control | What it flies (flight preset) | Meaning, for a newcomer |
| --- | --- | --- |
| Left stick left / right | **Roll** (ailerons) | tilts the wings, which is how an airplane starts a turn |
| Left stick up / down | **Pitch** (elevator) | pull back (toward you) = nose up, push = nose down |
| Right trigger minus left trigger | **Rudder** | swings the nose left or right; used on the ground and to keep turns tidy |
| Left / right trigger (other setting) | **Wheel brakes**, each side | slows one wheel, which steers on the ground |
| Right stick | **Look around** | turns the pilot's head; the right stick press looks straight ahead again |
| D-pad up / down | **Elevator trim** | "holds" a little nose-down / nose-up so you need not keep holding the stick |
| D-pad left / right | **Rudder trim** | the same for the rudder |
| LB / RB | **Flaps** up / down one notch (0-3) | flaps make the wing slower and steadier for landing |
| Y | **Landing gear** up / down | |
| X | **Lights** on / off | |

You can change any of these with **Teach** (see "Mapping, Teach and profiles").

## The X/D switch, in plain words

The pad has a small slide switch marked **X** and **D**. It decides how the pad talks to the computer. The maker's
own documents disagree about where it sits (one says the side, one the front, one the top), so look along the pad's
edges for the two letters.

- **D** ("DirectInput"): the pad acts as an ordinary USB gamepad. **Every browser can read it** through the Gamepad API,
  and **"Connect (WebHID)"** can open it and read its raw reports. The triggers are only on or off in this mode, and
  the **MODE** button swaps the left stick and the D-pad (a small light next to MODE is on while they are swapped).
  The center button does nothing in D mode. **This is the position to use on a Mac.**
- **X** ("XInput"): the pad acts like a console controller of the kind Windows games expect. The triggers report how
  far they are squeezed, and the center button works. But in this mode the pad is **not** an ordinary USB gamepad, so
  **WebHID can never open it**, and a browser sees it only if the operating system or the browser has a driver for
  it. Chrome on Windows does. On a **Mac**, Chrome has its own driver for a short list of console controllers, and
  this pad's X-mode id is **not** on that list, so expect the pad to be **invisible on a Mac in X mode** (not yet seen
  on a real pad).

The library tells you which position the pad is in (from the USB ids the browser reports) and repeats this
explanation under the drawing.

## What you need

- The pad, two AA batteries, and **its receiver** (the tiny USB plug). Each pad pairs with one receiver, so three pads
  need three receivers. The maker's reconnect tool for pairing a pad to a receiver is Windows software.
- The receiver is a USB-A plug. On a Mac with only USB-C ports, use a USB-C hub or adapter. The maker's guide says a
  USB hub should have **its own power supply**.
- Chrome or Edge for WebHID (D mode). The Gamepad API works in any current browser.
- The pad goes to sleep when nobody touches it. Press any button to wake it.

## Seen on real hardware

**Nothing yet.** No receiver was available when 0.1.0 was written. The table below lists every fact the code relies
on, where it came from, and whether it has been seen on a real pad. The sources are listed in full under "Where the
facts come from".

| Fact | Source | Seen on a real pad? |
| --- | --- | --- |
| X mode USB id 046D:C21F, D mode 046D:C219 | maker's technical specifications [4]; USB ID Repository [6] | not yet |
| X mode is not a HID device (vendor-specific USB class), so WebHID cannot open it | public USB capture [7]; Chromium treats C21F as an XInput controller [9] | not yet |
| Chrome on macOS does not list C21F among the console controllers it drives itself, so X mode is expected to be invisible on a Mac | Chromium source [9]; user reports [15] | not yet |
| D mode works with no driver on a Mac | user reports [15] | not yet |
| Chrome maps D mode to the standard gamepad layout (macOS, Windows, Linux), 16 buttons (no center button), 4 axes | Chromium source [9] | not yet |
| D-mode HID layout: report id 1 = X, Y, Z, Rz (8 bits each), hat (4 bits), buttons 1-12, one vendor byte; report id 2 = 7 vendor bytes; output report id 3 = 7 bytes | public USB capture [7] | not yet |
| D-mode button numbers: 1 X, 2 A, 3 B, 4 Y, 5 LB, 6 RB, 7 LT, 8 RT, 9 BACK, 10 START, 11 left stick press, 12 right stick press; left stick X/Y, right stick Z/Rz, D-pad = hat | PCGamingWiki [8]; Chromium's D-mode mapping agrees on A/B/X [9] | not yet |
| In D mode the triggers are digital (on/off); in X mode analog | maker's guides [1][2] | not yet |
| MODE button: swaps the left stick and the D-pad ("sports mode"), light on while swapped | maker's guides [1][2] (they do not say whether this applies in both switch positions) | not yet |
| VIBRATION button turns rumble on / off | maker's guides [1][2] | not yet |
| Center button: X mode only ("no function" in D mode) | maker's guides [1][2]; Chromium [9] | not yet |
| Two rumble motors; Gamepad API `playEffect('dual-rumble')` where the browser supports it | maker's specs [4]; W3C Gamepad [10] | not yet |
| Chrome has no rumble support for D mode through the Gamepad API (its HID rumble list does not include C219) | Chromium source [9] | not yet |
| D-mode rumble needed the maker's software on Windows | PCGamingWiki [8] | not yet |
| D-mode rumble report guess: report 3 = `51 00 <weak> 00 <strong> 00 00`, stop = `f3 00 00 00 00 00 00` | a capture of a **different** pad with a similar description [13] | **not yet: an experiment only** |
| The pad sleeps when idle; one pad per receiver | user reports [14]; maker's reconnect article [5] | not yet |
| Receiver: USB 1.1 full speed; the pad runs on 2 AA batteries, about 10 m range | maker's specifications [4] | not yet |
| X/D switch location | maker's documents disagree: side [1][2], front [3], top [4] | not yet |

## First test with a real pad

A short checklist for the first session with a receiver (macOS, Chrome, receiver in a powered USB-C hub):

1. **Switch to D first.** Fresh batteries, receiver plugged in, switch on **D**.
2. Open the demo (see "Try the demo") and **press any button on the pad**: browsers hide a pad until a button is
   pressed. The log should say `Pad N connected: Gamepad API, id "... (STANDARD GAMEPAD Vendor: 046d Product: c219)",
   mapping "standard"` and the mode line should say **D mode, USB 046d:c219**.
3. Press **Ask the device**. Expected: the id string above, `mapping: "standard"`, **16 buttons and 4 axes**, and
   `rumble: no vibrationActuator` (Chrome is not expected to offer rumble for D mode). Press **Copy** and keep the text.
4. Press **Connect (WebHID)** and pick the pad. The log should list `Output reports: id 3 (7 bytes)` and a first raw
   report like `report 1 (7 bytes): 80 80 80 80 08 00 00` (sticks centered, D-pad centered, nothing pressed). Press
   **Ask the device** again: the description should show report id 1 with X, Y, Z, Rz, a hat switch, buttons 1-12 and
   one vendor byte, report id 2 (7 vendor bytes) and output report id 3 (7 bytes). Copy it. Anything different is worth
   noting: the library reads whatever the pad describes.
5. Move every control and watch the drawing. Press **MODE** once: its light should come on and the left stick should
   start acting as the D-pad (the page may show a hint). Press MODE again to go back.
6. **Rumble.** Press **Rumble test** (expected in D mode on a Mac: "not available"). Then, with the pad open through
   WebHID, hold the pad and press **Experiment**: it sends the guessed rumble report for 0.6 s and then "stop". Note
   whether it buzzed. If not, press the pad's **VIBRATION** button and try once more. Copy the log either way.
7. Slide the switch to **X** and press a button. On a Mac, expect nothing to appear (Ask the device: "lists no
   gamepads"). Write down what it says.
8. Leave the pad alone for a few minutes, then note whether it disconnected or just went quiet (the tab turns amber
   after a minute), and whether one button press wakes it.
9. Second and third pads (each with its own receiver): they should appear as Pad 2 and Pad 3.

## Using the library

```js
import { Pads, createFlightControls, createProfileStore } from '@lewismoten/avioweave-gamepad';

const store = createProfileStore();                          // saved profiles and calibrations (localStorage)
const pads = new Pads({ calibrationFor: (slot) => store.calibration(slot) });
const flight = new Map();

pads.addEventListener('connect', (e) => {
  const pad = e.detail.pad;                                  // pad.slot is 1..3, pad.source 'gamepad' | 'webhid'
  console.log(pad.label, pad.mode.title, pad.mode.text);     // "Pad 1", "D mode", plain-words explanation
  flight.set(pad.slot, createFlightControls(store.active(pad.slot)));
});
pads.addEventListener('change', (e) => console.log(e.detail.pad.label, 'pressed', e.detail.pressed));

function frame() {
  pads.poll();                                               // the Gamepad API has no events for moves: poll it
  for (const pad of pads.list) {
    const { out, events } = flight.get(pad.slot).update(pad.state, 1 / 60);
    // out.roll, out.pitch, out.rudder, out.brakeLeft, out.brakeRight, out.lookX, out.lookY,
    // out.trim.elevator, out.trim.rudder, out.flaps (0-3), out.gear ('up' | 'down'), out.lights
    for (const e of events) console.log(e);                  // "Gear up", "Flaps 2", "Elevator trim -2%"
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

### The pad's state

`pad.state` is the same shape whichever way the pad is read:

```js
{ axes: { leftX, leftY, rightX, rightY, leftTrigger, rightTrigger },   // sticks -1..1 (up/left = -1), triggers 0..1
  buttons: { a, b, x, y, lb, rb, lt, rt, back, start, ls, rs, up, down, left, right, guide } }   // true while held
```

`pad.raw` is the same before calibration and dead zones. Through the Gamepad API, the library uses the browser's
standard layout when `mapping === 'standard'`; when the browser has no layout for a D-mode pad, it uses the D-mode
button order and Chromium's axis placement instead.

### Mode detection

```js
import { detectMode, parseGamepadId } from '@lewismoten/avioweave-gamepad';
detectMode(gamepad)     // { mode: 'X' | 'D' | 'xinput-unknown' | null, title, text, switchHelp, ids: '046d:c219', ... }
parseGamepadId('Wireless pad (STANDARD GAMEPAD Vendor: 046d Product: c219)')   // { vendorId, productId, name, xinput }
```

It understands the id formats Chrome / Edge (`name (Vendor: 046d Product: c219)`), Firefox (`046d-c219-name`) and
Safari (`46d-c219-name`) use, and the id-less XInput form some browsers give on Windows. `pad.swapHint` guesses
whether MODE is on (a left stick that only ever reads full or nothing).

### Dead zones and calibration

A stick never rests at exactly zero. Each pad applies a **radial dead zone** to each stick (default 12%: a circle, so
diagonals are not cut more than straight pushes, rescaled so there is no jump at its edge), an **outer dead zone**
(the last 3% counts as full) and a **trigger dead zone** (5%). Change them with `pad.deadzones = { stick, outer,
trigger }`. Calibration fixes a stick that rests off center or does not reach the ends:

```js
const cal = createCalibration();          // step 1: 'center' - leave the sticks alone, feed samples
cal.sample(pad.raw.axes); cal.next();     // step 2: 'range'  - roll each stick around its edge
cal.sample(pad.raw.axes); cal.next();     // done
pad.calibration = cal.result();           // { leftX: { center, min, max }, ... }
store.saveCalibration(pad.slot, pad.calibration);
```

### Mapping, Teach and profiles

`FLIGHT_PRESET` is the built-in mapping (table above). `profile.triggers` is `'rudder'` (right trigger minus left
trigger) or `'brakes'` (each trigger brakes its own side). The rudder moves at most 3 units per second toward where
the triggers say, so on/off triggers in D mode still swing it smoothly. Trim buttons step 2% per press and repeat
while held.

```js
const teacher = createTeacher('gear', pad.state);   // then, every frame:
const binding = teacher.feed(pad.state);            // { button: 'b' } once a button is pressed, or { axis, invert }
const mine = copyProfile(FLIGHT_PRESET, 'My flight');
mine.bindings.gear = binding;
store.save(mine); store.setActive(pad.slot, 'My flight');   // kept across reloads; per pad
```

### Rumble

```js
await pad.rumble({ strong: 0.8, weak: 0.5, duration: 500 })   // Gamepad API: { ok, result } or { ok: false, reason }
await pad.rumbleExperiment()                                   // D mode over WebHID only: { ok, steps: [...log lines] }
```

`rumble()` uses `vibrationActuator.playEffect('dual-rumble')` (strong = the heavy motor, weak = the light one). It
never throws; when the browser offers no rumble for the pad it says so. `rumbleExperiment()` sends the guessed report
described under "Seen on real hardware", waits, sends "stop", and returns every step for the log. It is an
experiment: it may do nothing. It is the only thing this library ever sends to a pad.

### WebHID (D mode)

```js
const pad = await pads.connectHid();      // the browser's chooser, filtered to the D-mode id; then open
await pads.reconnectHid();                // pads this page may already use (after a reload)
pads.watchHid();                          // notice the receiver being pulled out
```

The report layout comes from the pad's own description (`device.collections`), as in the other AvioWeave libraries,
so a pad whose layout differs from the public one still works. `checkDModeLayout()` compares it with the public layout
and logs plain notes. While any pad is open through WebHID, D-mode pads from the Gamepad API are left out so nothing is
counted twice (with three identical pads the page cannot tell which Gamepad entry is which device).

### Pretend pad

```js
const pp = createPretendGamepad({ mode: 'D' });            // looks like a Gamepad: id, mapping, buttons, axes, rumble
pp.press('a'); pp.stick('left', 0.5, 0); pp.trigger('right', 1); pp.dpad('up'); pp.swapped = true;
const pads = new Pads({ navigator: createPretendNavigator({ gamepads: [pp], hidDevices: [createPretendHidDevice()] }) });
```

The pretend pad behaves like the real one as far as the sources describe it: D-mode triggers are on/off, the center
button is dead in D mode, `swapped` imitates the MODE light, and `vibrationOn` imitates the VIBRATION button. The
pretend WebHID device carries the public D-mode description and builds its reports from it.

## Try the demo

Serve the folder and open it in Chrome or Edge:

```sh
python3 -m http.server 8765 --bind 127.0.0.1      # then open http://127.0.0.1:8765/
```

With no pad, a pretend pad appears: click buttons on the drawing, drag the stick caps, hold the triggers, click MODE
and VIB. Real pads appear when you press a button on them. `?pads=3` starts with three pretend pads; `?pretend=0`
starts with none.

- **The drawing** is the pad seen from above. Controls turn yellow while held; triggers (dashed, they are on the back)
  fill as you squeeze. The **Legend** tab explains everything; the drawing only carries short labels.
- **The mode line** under it says X or D and what that means.
- **Ask the device** prints what the browser sees: the id string, mapping, buttons and axes (Gamepad API), or the full
  HID description and the last raw report (WebHID).
- **Rumble test** buzzes both motors for half a second where the browser allows it. **Experiment** (WebHID only) tries
  the guessed D-mode rumble report and logs each step.
- **Calibrate** walks through the two calibration steps.
- **The flight view** shows the horizon (roll and pitch), a rudder marker, the two brake bars and where the pilot
  looks. Its numbers are beside it, never drawn on it.
- **Profile / Triggers / Teach**: pick or save a profile, switch the triggers between rudder and brakes, and press
  Teach on a row to bind it to the next control you touch. Changing the preset saves a copy called "My flight".
- **Raw log** with **Copy**: connects, button presses, flight events and, for WebHID pads, every changed raw report.

The page fits on one screen at 1440 x 760 and 1280 x 700 (only the panels scroll).

## The D-mode report, byte by byte

From the public capture [7]. WebHID strips the report id, so the page sees 7 bytes.

| Byte (bits) | What | Values |
| --- | --- | --- |
| 0 | X: left stick left / right | 0 (left) .. 255 (right), 128 = center |
| 1 | Y: left stick up / down | 0 (up) .. 255 (down) |
| 2 | Z: right stick left / right | 0 .. 255 |
| 3 | Rz: right stick up / down | 0 .. 255 |
| 4 (bits 0-3) | hat: the D-pad | 0 = up, then clockwise to 7 = up-left; 8 = nothing pressed |
| 4 (bits 4-7), 5 | buttons 1-12 | button n at bit 35 + n |
| 6 | vendor-defined | meaning unknown; ignored |

Report id 2 (7 vendor-defined bytes) is ignored. Output report id 3 (7 bytes) is only used by the rumble experiment.
An 8-bit axis has no exact middle; the library reads 128 as exactly 0 so a resting stick does not drift.

## Files

| File | What it does |
| --- | --- |
| `src/index.js` | `VERSION` and every export |
| `src/protocol.js` | the facts: USB ids, control names, the standard and D-mode layouts, the rumble experiment |
| `src/descriptors.js` | the public D-mode description as WebHID objects; the layout check |
| `src/hid-layout.js` | reads any HID description into a layout; decodes and encodes reports; "Ask the device" text (shared with AvioWeave HOTAS) |
| `src/read.js` | one reading from the Gamepad API or a WebHID report, in the common shape |
| `src/pad.js` | `Pad`: one pad's state, calibration and dead zones, changes, idle time, rumble |
| `src/pads.js` | `Pads`: up to three pads; polling, WebHID connect / reconnect / unplug, slots |
| `src/mode.js` | id parsing, mode detection, the plain-words switch explanation, the MODE hint |
| `src/axes.js` | dead zones and calibration |
| `src/mapping.js` | flight preset, flight controls (trim, flaps, gear, lights), Teach |
| `src/profiles.js` | saved profiles and calibrations |
| `src/rumble.js` | Gamepad API rumble and the WebHID experiment |
| `src/pretend.js` | pretend gamepad, pretend WebHID device, pretend navigator |
| `src/report-text.js` | "Ask the device" text |
| `index.html`, `demo/` | the demo: `main.js`, `pad-picture.js` (the drawing), `flight-view.js`, `legend.js`, `style.css` |

## Tests

```sh
npm test                                        # unit tests: node --test test/*.test.mjs
exec python3 -m http.server 8765 --bind 127.0.0.1    # in the background; stop it by its process id
NODE_PATH=<node_modules with playwright> node test/browser-demo.mjs http://127.0.0.1:8765/ shots/
```

The unit tests cover the D-mode report parser with reports built **by hand** from the public description (every
button, every hat direction, stick ends, the vendor byte, short and unknown reports), the layout check, dead zones and
calibration, the flight preset and its controls (rudder slew, brakes, trim repeat, flaps, gear, lights), Teach,
profile persistence, mode detection from every browser's id format, the pretend pads, multi-pad slots, the WebHID path,
rumble and the rumble experiment, "Ask the device", and the package rules (version, no brand names on the page). The
browser test drives the demo with the pretend pad, then with the **Gamepad API mocked** (a D-mode pad in Chrome's id
format with a mocked rumble motor; a pad with no standard layout in Firefox's format; an X-mode pad; three pads plus a
refused fourth; no WebHID), then with WebHID mocked by the pretend D-mode device. It checks the drawing, the flight
view, Teach across a reload, calibration, the idle hint, rumble, the experiment, Ask the device, Copy, the Legend, and
that the page does not scroll at 1440 x 760 and 1280 x 700 with nothing laid over the drawing or the flight view.

## Where the facts come from

Written from public documents only ("white room"): no code was copied from anywhere, nothing was reverse engineered,
and no driver source code was read. Brand and model names appear only in this section.

1. Logitech, "Getting started with Logitech Wireless Gamepad F710" (PDF): the control table for XInput and
   DirectInput games (digital triggers in D mode, the Mode button and status light, the Vibration button, the Logitech
   button's role), the X/D switch "on the side". https://www.logitech.com/assets/34885/3/f710620-002923003403gswamr.pdf
2. Logitech, F710 quick-start guide (PDF): the same table; "if you use a USB hub, it must have its own power supply".
   https://www.logitech.com/assets/48300/f710-wireless-gamepad-quick-start-guide.pdf
3. Logitech Support, "Using the input mode switch on the F710 to select DirectInput or XInput" (switch "on the front").
   https://support.logi.com/hc/en-us/articles/360023400073
4. Logitech Support, "Logitech Wireless Gamepad F710 Technical Specifications": USB VID_PID 046D_C21F (XInput mode)
   and 046D_C219 (DirectInput mode), input mode switch "located on top of unit", vibration feedback, 2 AA batteries,
   10 m range, receiver full speed USB 1.1. https://support.logi.com/hc/en-us/articles/360023465553
5. Logitech Support, "Reconnecting the Wireless Gamepad F710" (pairing a pad to its receiver with the Connect
   Utility). https://support.logi.com/hc/en-us/articles/360023236054
6. The USB ID Repository: 046d:c21f "F710 Wireless Gamepad [XInput Mode]", 046d:c219 "F710 Gamepad [DirectInput
   Mode]". https://usb-ids.gowdy.us/read/UD/046d/c21f and https://usb-ids.gowdy.us/read/UD/046d/c219
7. A public USB capture (USBlyzer) of the F710 in both modes: the D-mode report descriptor (report ids 1, 2 and output
   3, 119 bytes), endpoints, and the X-mode device's vendor-specific class. CSDN, January 2020.
   https://damodev.csdn.net/6a437daa10ee7a33f284e14d.html
8. PCGamingWiki, "Controller:Logitech Wireless Gamepad F710": DirectInput button numbers and axes, D mode presenting
   itself as the older Cordless Rumblepad 2, vibration in DirectInput mode needing the maker's software.
   https://www.pcgamingwiki.com/wiki/Controller:Logitech_Wireless_Gamepad_F710
9. Chromium source (BSD license), `device/gamepad/`: `gamepad_standard_mappings_mac.mm`, `_win.cc` and `_linux.cc`
   (the F710 D mode, 046d:c219, mapped to the standard layout; right stick Y from axis 5, the D-pad from the hat axis,
   no center button), `gamepad_id_list.cc` (046d:c21f listed as an Xbox 360-type XInput device),
   `xbox_data_fetcher_mac.cc` (the console controllers Chrome drives itself on macOS; c21f is not among them),
   `hid_haptic_gamepad.cc` (HID gamepads Chrome can rumble; c219 is not among them), `gamepad_data_fetcher.cc` (the
   id string format). https://chromium.googlesource.com/chromium/src/+/main/device/gamepad/
10. W3C, Gamepad specification (standard layout, `mapping`, `vibrationActuator`, `playEffect('dual-rumble')`).
    https://www.w3.org/TR/gamepad/ and MDN: https://developer.mozilla.org/en-US/docs/Web/API/Gamepad/id,
    https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect
11. WebHID: the specification https://wicg.github.io/webhid/ and "Connect to uncommon HID devices"
    https://developer.chrome.com/docs/capabilities/hid
12. A public list of Gamepad API id strings across browsers (Chrome, Firefox, Safari, Edge formats; Xbox 360 XInput
    ids). https://gist.github.com/Enichan/de1618d2c481523bd0c1123800bfe747
13. PJRC forum, "USB Joystick Rumble/Force Feedback on Teensy 3.1": a USB capture of a **different** gamepad with a
    similar description sending rumble as `51 00 <level> 00 <level> 00 00` and stop as `f3 00 ...`. Basis of the
    rumble **experiment** only. https://forum.pjrc.com/index.php?threads/usb-joystick-rumble-force-feedback-on-teensy-3-1.33246/
14. User reports (hints only): the pad entering a low-power state when inactive,
    https://www.reddit.com/r/LogitechG/comments/189c4g4/ ; one receiver per pad,
    https://reddit.com/r/logitech/comments/q1szy0/ and https://reddit.com/r/RetroPie/comments/520vzg/best_wireless_controller
15. User reports (hints only) on macOS: X mode not seen by SDL until switched to D,
    https://stackoverflow.com/questions/27050663/how-to-use-a-joystick-from-sdl-on-a-mac ; D mode working without a
    driver, https://inputconfig.com/questions/how-to-connect-a-logitech-controller-to-a-mac
16. USB-IF, "Device Class Definition for HID 1.11" and "HID Usage Tables": how descriptors, usages, hats and bit
    packing work.
17. The pad drawing follows the control positions in the maker's product photo (front view),
    https://secure.logitech.com/assets/34808/f710frontimage.jpg (positions only; no artwork copied).

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## License

MIT. See [LICENSE](LICENSE). Not made, endorsed or supported by the hardware's maker.
