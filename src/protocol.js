// protocol.js - the facts this library relies on, each marked with where it came from and whether it has been seen
// on a real pad yet. Nothing here has been checked on real hardware: no receiver was available while this was
// written. See the README's "Where the facts come from" for the sources.
//
// The gamepad has a small slide switch marked X and D:
//   X = "XInput" mode: it acts like a wired console-style controller. It is NOT a HID device, so WebHID cannot open
//       it; a browser sees it only through the Gamepad API, and only where the operating system (or the browser) has
//       a driver for it. Chrome on macOS has its own driver for a fixed list of console controllers, and this pad's
//       X-mode id is not on that list, so on a Mac it is expected to be invisible in X mode. NOT YET SEEN.
//   D = "DirectInput" mode: a plain USB HID gamepad. Works with WebHID and with the Gamepad API (Chrome maps it to
//       the standard layout on macOS, Windows and Linux).

export const VENDOR_ID = 0x046d;
/** X (XInput) mode product id. Source: maker's technical specifications; USB ID Repository. NOT YET SEEN. */
export const X_MODE_PRODUCT_ID = 0xc21f;
/** D (DirectInput) mode product id. Source: maker's technical specifications; USB ID Repository. NOT YET SEEN. */
export const D_MODE_PRODUCT_ID = 0xc219;
export const DESKTOP_PAGE = 0x01;
export const GAMEPAD_USAGE = 0x05;
/** WebHID chooser filter: only the D-mode pad (X mode is not HID, so there is nothing to pick). */
export const FILTERS = [{ vendorId: VENDOR_ID, productId: D_MODE_PRODUCT_ID }];
/** Each pad comes with its own receiver; this library handles up to three at once (one per receiver). */
export const MAX_PADS = 3;

export const hex4 = (n) => ((n ?? 0) >>> 0).toString(16).padStart(4, '0');
export const toHex = (bytes) => Array.from(bytes || [], (b) => b.toString(16).padStart(2, '0')).join(' ');

/**
 * The controls, by the names this library uses everywhere (both reading paths produce these).
 * `label` is the short text drawn on the picture; `what` is the Legend's explanation.
 */
export const BUTTONS = [
  { id: 'a', label: 'A', what: 'bottom face button (A)' },
  { id: 'b', label: 'B', what: 'right face button (B)' },
  { id: 'x', label: 'X', what: 'left face button (X)' },
  { id: 'y', label: 'Y', what: 'top face button (Y)' },
  { id: 'lb', label: 'LB', what: 'left shoulder button (the bumper above the left trigger)' },
  { id: 'rb', label: 'RB', what: 'right shoulder button' },
  { id: 'lt', label: 'LT', what: 'left trigger, as a button (pressed past halfway)' },
  { id: 'rt', label: 'RT', what: 'right trigger, as a button' },
  { id: 'back', label: 'BACK', what: 'BACK button (left of center)' },
  { id: 'start', label: 'START', what: 'START button (right of center)' },
  { id: 'ls', label: 'LS', what: 'left stick pressed down (it clicks)' },
  { id: 'rs', label: 'RS', what: 'right stick pressed down' },
  { id: 'up', label: '▲', what: 'D-pad up' },
  { id: 'down', label: '▼', what: 'D-pad down' },
  { id: 'left', label: '◀', what: 'D-pad left' },
  { id: 'right', label: '▶', what: 'D-pad right' },
  { id: 'guide', label: 'G', what: 'center (guide) button: X mode only; D mode has no use for it' },
];
export const BUTTON_IDS = BUTTONS.map((b) => b.id);
export const AXES = [
  { id: 'leftX', what: 'left stick, left (-1) to right (+1)' },
  { id: 'leftY', what: 'left stick, up/pushed (-1) to down/pulled (+1)' },
  { id: 'rightX', what: 'right stick, left (-1) to right (+1)' },
  { id: 'rightY', what: 'right stick, up (-1) to down (+1)' },
  { id: 'leftTrigger', what: 'left trigger, 0 (released) to 1 (squeezed). In D mode it is only 0 or 1' },
  { id: 'rightTrigger', what: 'right trigger, 0 to 1. In D mode it is only 0 or 1' },
];
export const AXIS_IDS = AXES.map((a) => a.id);

/**
 * The W3C "standard gamepad" layout (Gamepad API, mapping === 'standard'): button index -> control.
 * Source: W3C Gamepad specification, "Remapping". Indexes 0-16; axes 0-3 = left X, left Y, right X, right Y.
 */
export const STANDARD_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right', 'guide'];
export const STANDARD_AXES = ['leftX', 'leftY', 'rightX', 'rightY'];

/**
 * D mode, HID button number -> control. Two public sources agree: PCGamingWiki's DirectInput table (1 = X, 2 = A,
 * 3 = B, 4 = Y, 5 = LB, 6 = RB, 7 = LT, 8 = RT, 9 = Back, 10 = Start, 11 = left stick, 12 = right stick) and
 * Chromium's D-mode standard mapping (A = button 2, B = button 3, X = button 1). NOT YET SEEN.
 */
export const D_MODE_BUTTONS = { 1: 'x', 2: 'a', 3: 'b', 4: 'y', 5: 'lb', 6: 'rb', 7: 'lt', 8: 'rt', 9: 'back', 10: 'start', 11: 'ls', 12: 'rs' };
/** D mode, HID axis -> control. PCGamingWiki: left stick = X/Y, right stick = Z / Rz; Chromium agrees. NOT YET SEEN. */
export const D_MODE_AXES = { X: 'leftX', Y: 'leftY', Z: 'rightX', Rz: 'rightY' };
/**
 * D mode through the Gamepad API WITHOUT the standard mapping (a browser that does not map it): Chromium places
 * HID axes by usage (X 0, Y 1, Z 2, Rz 5) and the hat at axes[9]; buttons in HID order. NOT YET SEEN.
 */
export const D_MODE_RAW_GAMEPAD = { axes: { leftX: 0, leftY: 1, rightX: 2, rightY: 5 }, hatAxis: 9 };

/**
 * Rumble through WebHID in D mode: EXPERIMENT ONLY. The pad's public D-mode description lists an output report,
 * id 3, 7 bytes, vendor-defined (no meaning given). A public USB capture of a different gamepad with a very similar
 * description showed rumble sent as [0x51, 0x00, right level, 0x00, left level, 0x00, 0x00] and "stop" as
 * [0xF3, 0, 0, 0, 0, 0, 0]. Whether this pad takes the same bytes is UNKNOWN: the demo's Experiment button tries it
 * and logs what happened. Nothing else is ever sent to the pad.
 */
export const RUMBLE_EXPERIMENT = {
  reportId: 3,
  start: (strong, weak) => [0x51, 0x00, Math.round(clamp01(weak) * 255), 0x00, Math.round(clamp01(strong) * 255), 0x00, 0x00],
  stop: () => [0xf3, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
};
function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }

/** Seconds without any change before the page says the pad may have gone to sleep (it sleeps when idle). */
export const IDLE_HINT_SECONDS = 60;
