// AvioWeave Gamepad (avioweave-gamepad), part of the AvioWeave family of browser-based flight simulator peripherals:
// read a wireless gamepad (two thumb sticks, two triggers, a D-pad, shoulder and face buttons, an X/D mode switch and
// a small USB receiver) from a web page and fly with it. Gamepad API in either switch position, WebHID in D mode (read
// by the pad's own description), a pretend pad for trying it with no hardware, dead zones and calibration, mode
// detection, up to three pads, rumble where the browser allows it, and a flight preset with Teach and saved profiles.
// No dependencies, no build step. NOT YET TESTED on a real pad: see the README's "Seen on real hardware".
export const VERSION = '0.1.0';
export {
  VENDOR_ID, X_MODE_PRODUCT_ID, D_MODE_PRODUCT_ID, FILTERS, MAX_PADS, BUTTONS, BUTTON_IDS, AXES, AXIS_IDS,
  STANDARD_BUTTONS, STANDARD_AXES, D_MODE_BUTTONS, D_MODE_AXES, D_MODE_RAW_GAMEPAD, RUMBLE_EXPERIMENT, IDLE_HINT_SECONDS,
  hex4, toHex,
} from './protocol.js';
export { Pads } from './pads.js';
export { Pad } from './pad.js';
export { readGamepad, readHidReport, emptyReading, gamepadHat, gamepadHatValue, hidAxis, setDpad, dpadDirection } from './read.js';
export { parseGamepadId, modeFromIds, detectMode, describeMode, looksSwapped, SWITCH_HELP } from './mode.js';
export { radialDeadzone, triggerDeadzone, calibrateAxis, identityAxis, createCalibration, DEFAULT_DEADZONES } from './axes.js';
export { rumbleGamepad, stopRumble, rumbleExperimentHid } from './rumble.js';
export {
  FLIGHT_PRESET, ACTIONS, AXIS_ACTIONS, BUTTON_ACTIONS, ACTION_TEXT, copyProfile, actionActive, axisValue, buttonHeld,
  createFlightControls, createTeacher, actionsFor, bindingText,
} from './mapping.js';
export { createProfileStore, memoryStorage, STORAGE_KEY } from './profiles.js';
export { createPretendGamepad, createPretendHidDevice, createPretendNavigator } from './pretend.js';
export { dModeCollections, D_MODE_IDENTITY, checkDModeLayout, controlReport, hasGamepadCollection } from './descriptors.js';
export {
  inputLayout, decodeReport, encodeReport, readBits, writeBits, hatDirection, hatValue, describeDevice, outputReportsOf,
  changedBits, changedText, usageName,
} from './hid-layout.js';
export { askTheDevice, gamepadText, hidText } from './report-text.js';
