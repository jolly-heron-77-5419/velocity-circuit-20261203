// Velocity Circuit — every tuning number, colour and track point in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The whole circuit fits in
// one view, so the track is recognisable from a single screenshot.

export const VIEW = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** How many cars race, player included. */
export const CAR_COUNT = 4;

/** The circuit's centreline, in driving order. Catmull-Rom smooths these into the
 *  racing line; the start/finish straight runs along the bottom, left to right. */
export const TRACK_POINTS = [
  [170, 392], [330, 402], [560, 404], [820, 398], [1010, 380],
  [1130, 330], [1180, 235], [1140, 130], [1020, 78], [830, 66],
  [690, 82], [560, 62], [420, 72], [290, 62], [180, 92],
  [118, 168], [104, 268], [128, 348],
];

/** Half the asphalt width, in pixels. */
export const TRACK_HALF_WIDTH = 46;
/** How far a car may stray past the asphalt edge before it is off track. */
export const TRACK_EDGE = 6;

/** Points are sampled this densely along the spline for progress and rendering. */
export const TRACK_SAMPLES = 720;

export const CAR = {
  /** Car body length and width, in pixels. */
  length: 30,
  width: 16,
  /** Collision radius. */
  radius: 13,
  /** px/s^2 of throttle, braking and reversing. */
  accel: 240,
  brake: 520,
  reverseAccel: 200,
  /** Top speed on asphalt, in px/s (shown as ~240 km/h). */
  topSpeed: 300,
  /** Top speed reversing. */
  topReverse: 110,
  /** Top speed on grass. */
  grassTopSpeed: 130,
  /** Steering: radians per second at full lock, scaled by speed. */
  steerRate: 2.9,
  /** Speed (px/s) below which steering barely bites. */
  steerMinSpeed: 40,
  /** How fast sideways velocity bleeds off (grip); lower = more drift. */
  grip: 7.5,
  /** Grass drag per second. */
  grassDrag: 1.6,
};

/** Boost pads on the straights: progress along the track (0..1) and lateral offset. */
export const BOOST_PADS = [
  { progress: 0.1, lateral: -18 },
  { progress: 0.52, lateral: 18 },
  { progress: 0.78, lateral: -18 },
];
export const BOOST = { speed: 190, cooldown: 2.0, radius: 26 };

export const AI = {
  /** Target speed multipliers per rival (personality: fast, steady, cautious). */
  skill: [0.97, 0.92, 0.86],
  /** Lateral offset from the racing line, per rival. */
  lane: [-16, 14, 0],
  /** Wobble amplitude (px) and how quickly it changes. */
  wobble: 5,
  wobbleRate: 0.6,
  /** Rubber-banding: rivals behind the player gain, ahead lose, this much. */
  rubberBand: 0.05,
};

/** km/h shown per px/s of speed. */
export const KMH_PER_PXS = 0.8;

/** Countdown length, in seconds. */
export const COUNTDOWN = 3;

export const PALETTE = {
  grass: '#3d8b37',
  grassDark: '#357a30',
  grassLight: '#46a03f',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  curbRed: '#d8443c',
  curbWhite: '#f2f2ea',
  startLine: '#f5f5f0',
  line: '#e8e8e0',
  sand: '#d9c27a',
  tree: '#1f6b2a',
  treeDark: '#175320',
  grandstand: '#8a6fb8',
  grandstandRoof: '#6d55a0',
  water: '#3f8fbf',
  hudPanel: 'rgba(12, 16, 24, 0.72)',
  hudText: '#f4f6f8',
  hudMuted: '#aab4c0',
  hudAccent: '#ffc233',
  player: '#ffcf33',
  playerDark: '#e0a800',
  rivalRed: '#e5484d',
  rivalBlue: '#3f8efc',
  rivalGreen: '#2fbf71',
  boost: '#37e0ff',
  sky: '#0e1420',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Segoe UI", system-ui, sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'velocity-circuit.best-lap';

/** The four cars: name, colour and starting grid slot (0 is the player). */
export const CARS = [
  { name: 'YOU', colour: PALETTE.player, dark: PALETTE.playerDark, number: 7 },
  { name: 'NOVA', colour: PALETTE.rivalRed, dark: '#a82e32', number: 12 },
  { name: 'BLITZ', colour: PALETTE.rivalBlue, dark: '#2563c4', number: 23 },
  { name: 'FERN', colour: PALETTE.rivalGreen, dark: '#1f8a52', number: 44 },
];

/** Scenery placed around the circuit (x, y, radius). Trees ring the outside,
 *  tyre stacks guard the corners, grandstands watch the start straight. */
export const TREES = [
  [60, 60, 13], [95, 420, 12], [240, 30, 12], [420, 28, 13], [640, 26, 11],
  [900, 26, 12], [1080, 30, 13], [1230, 90, 12], [1240, 330, 13], [1180, 430, 12],
  [760, 440, 12], [520, 440, 13], [60, 250, 12], [1220, 190, 11], [340, 430, 11],
  [980, 440, 11], [200, 30, 10], [1120, 430, 10],
];
export const TYRE_STACKS = [
  [160, 130], [1090, 90], [1150, 300], [150, 330], [640, 120], [980, 120],
];
export const GRANDSTANDS = [
  { x: 380, y: 428, w: 150, h: 26 },
  { x: 620, y: 428, w: 150, h: 26 },
];
export const LAKE = { x: 640, y: 235, rx: 150, ry: 62 };

/** Race clock display: minutes:seconds.tenths. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

/** Ordinal for a race position: 1st, 2nd, 3rd, 4th. */
export function ordinal(position) {
  return ['1st', '2nd', '3rd', '4th'][position - 1] ?? `${position}th`;
}
