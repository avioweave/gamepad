# Audit (2027-01-01)

Scope: verify the live Pages demo, real test coverage, and whether other AvioWeave repos
(sim, automobiles, watercraft) actually consume this library. Fresh clone, fresh checkout,
nothing taken on trust from prior session notes.

## What was verified live

- **Live demo** (https://avioweave.github.io/gamepad/): loaded with a CDP console/error hook
  attached *before* first paint, reloaded clean — zero console errors, zero uncaught exceptions.
  Pretend pad connects automatically, drawing and flight view render, all panels (Profile,
  Mapping/Teach, Raw log, Legend) present.
- **Unit tests**: `npm test` — 48/48 pass on a fresh `npm install`.
- **Browser demo tests**: `NODE_PATH=.../anywhere-store/node_modules node test/browser-demo.mjs
  http://127.0.0.1:8765/ /tmp/gamepad_shots` — 64/64 pass (pretend pad interactions, mocked
  Gamepad API in Chrome/Firefox id formats, mocked WebHID D-mode device, rumble + experiment,
  calibration, Teach + profile persistence across reload, idle hint, multi-pad slot reuse,
  no-scroll layout at both target resolutions, no console errors in any of 5 page states).
- No `TODO`/`FIXME`/`HACK` markers in `src/` or `demo/`.

No bugs found. Nothing was changed in `src/` or `demo/` — there was nothing broken to fix.

## Consumer audit: does sim / automobiles / watercraft use this library?

**No, and that's correct, not a gap.** Checked each:

- **automobiles** and **watercraft** are pure 3D-asset repos (vehicle models only, per their own
  README "scope boundary" sections) with no input-handling code at all — no `getGamepads` call,
  no vendored controls library, nothing to wire up. There is no consumer role for a gamepad
  library in either repo.
- **sim** vendors `avioweave-controls`, which has its own generic Gamepad API adapter
  (`web/vendor/avioweave-controls/src/devices/generic.js`) that reads any standard-mapping pad
  directly through the browser's Gamepad API and maps raw axes/buttons into its own
  vehicle-type action-binding DSL (`ground.steer`, `flight.pitch`, `water.throttle`, etc., each
  with its own per-action dead zone). `avioweave/controls`' own README is explicit about this
  design choice: "Any other joystick or game controller" is handled by the generic Gamepad-API /
  usb-tester path, not by a dedicated family library — unlike HOTAS, yoke, rudder pedals,
  throttle quadrant, power levers and knob, which controls *does* vendor as dedicated families
  because those peripherals have non-standard, irregular axis layouts that need real parsing.
  An ordinary gamepad doesn't: the Gamepad API's `mapping: "standard"` is already a universal,
  browser-normalized layout, so a generic adapter is the right amount of code, not a shortcut.
- This library's own README never claims sim/automobiles/watercraft as a target consumer. It's
  framed throughout as a standalone hardware-verification project for Lewis's own F710 pads
  ("written before any real pad was available... nothing here has been seen on a real pad yet"),
  with its own demo and its own flight-specific `FLIGHT_PRESET`/Teach/profile system that doesn't
  fit sim's generic, vehicle-type-spanning binding DSL anyway (this library is pitch/roll/rudder/
  trim/flaps/gear, hardwired to one aircraft-flying role; sim needs the same raw pad to drive a
  car, fly a plane, or steer a boat depending on which vehicle you're in).

**Conclusion:** the task brief's premise that sim/automobiles/watercraft "should" be consuming
this library doesn't hold up under a real look at each repo. No migration work was done because
there is no real gap to migrate.

## For Lewis's decision

1. **No real hardware has touched this code yet.** Every fact in the README is still marked "not
   yet seen on a real pad" — X/D switch location, rumble report bytes, calibration, idle/sleep
   behavior, MODE swap, and whether D mode is really invisible-free on a Mac. The README's
   "First test with a real pad" checklist is ready to run whenever a receiver is in hand; nothing
   in this audit required or attempted that (white-room rule: no driver-source reverse
   engineering, no guessing results).
2. **No GitHub remote gate was touched** — the skill's standing rule ("NO GitHub remote until
   Lewis tests real hardware and says go") is moot here since `avioweave/gamepad` already has a
   public GitHub repo and Pages site; that decision already appears to have been made elsewhere.
   Flagging only so it isn't assumed this audit made that call.
3. If Lewis ever *does* want gamepads folded into `sim`'s generic vehicle-action binding instead
   of staying a separate flight-specific demo, that's a bigger design conversation (whose
   dead-zone/calibration wins, whether Teach/profiles make sense per-vehicle-type) rather than a
   bug fix — flagging it here as a possible future direction, not a recommendation.
