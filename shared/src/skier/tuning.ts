import { isSled, type Discipline, type TrackDef } from '../trackSchema';

/**
 * All values of the riding feel (concept 3.3). Live adjustable in the debug overlay (`?debug=1`).
 * Speeds are given in km/h as shown on the HUD; the physics works in m/s.
 */
export interface Tuning {
  /** top speed in a tuck / upright, reached on a slope of `refSlopeDeg` (km/h) */
  topSpeedTuck: number;
  topSpeedUpright: number;
  refSlopeDeg: number;
  /** sliding friction of the skis on groomed snow */
  snowFriction: number;
  /** extra deceleration in deep snow beside the piste (m/s²) and its drag factor */
  deepSnowDecel: number;
  deepSnowDrag: number;
  /** edge grip 0 (ice) .. 1 (rail) */
  grip: number;
  /** lateral acceleration the edges hold at grip 1 (m/s²) */
  gripAccel: number;
  /** speed loss while skidding (1/s at a fully sideways slide) */
  skidDrag: number;
  /** steering rate at standstill (rad/s), and the factor left at top speed */
  steerRate: number;
  steerHighSpeed: number;
  /** a full tuck steers this much slower and holds this much less grip */
  tuckSteerLoss: number;
  tuckGripLoss: number;
  /** how fast tuck and brake follow the input (1/s) */
  poseRate: number;
  /** snowplough: deceleration at full brake (m/s²) */
  brakeDecel: number;
  /** push off with the poles: speed per push (m/s), only up to this speed (km/h), pause between pushes (ms) */
  pushImpulse: number;
  pushMaxSpeed: number;
  pushIntervalMs: number;
  /** … and only while the skier is less deep in the tuck than this (0..1; 1 = always) */
  pushTuckMax: number;
  /** push off right at the start signal (m/s); fades until this long after it (ms); a press this long before it is too early (ms) */
  startPush: number;
  startPushMs: number;
  startEarlyMs: number;
  /** take-off when the ground falls away: normal speed above this factor × g × dt */
  liftFactor: number;
  /** … and only if the skis are this far above the snow (m) this long after it (ms); smaller waves are swallowed by the legs */
  liftGap: number;
  liftLookMs: number;
  /** steering in the air (fraction of the ground rate) */
  airSteer: number;
  /** nets: bounce (0..1) and speed kept on contact */
  netBounce: number;
  netSpeedKeep: number;
  /** how fast a net turns skis that point into it back along the piste (1/s) */
  netTurn: number;
  /** jump button: a press this long before a kicker's lip jumps higher (pre-jump, concept 3.3) */
  preJumpMs: number;
  /** extra speed away from the ground for a pre-jump, and for a small hop anywhere else (m/s) */
  preJumpBoost: number;
  hopSpeed: number;
  /** landing: speed into the ground (m/s) that makes the skier fall */
  crashImpact: number;
  /** landing with the skis this far across the direction of flight: speed loss from `landLossDeg`, crash from `crashAngleDeg` */
  landLossDeg: number;
  crashAngleDeg: number;
  /** speed lost at a landing just short of a fall (fraction) */
  landLossMax: number;
  /** a net hit faster than this (m/s across the net) makes the skier fall */
  netCrashSpeed: number;
  /** gate poles: passing one closer than this (m, middle of the skier) is a fall, up to `poleBrush` it costs speed */
  poleHit: number;
  poleBrush: number;
  /** speed kept after brushing a pole (fraction) */
  poleSpeedKeep: number;
  /** higher than this above the snow the skier flies over the poles (m) */
  poleHeight: number;
  /** two skiers touch closer than this along and across the piste (m, middle to middle), and in height */
  bumpLength: number;
  bumpWidth: number;
  bumpHeight: number;
  /** meeting faster than this (m/s towards each other) makes both fall, slower they bounce off … */
  bumpCrashSpeed: number;
  /** … with this part of the speed (0..1), and at least this fast (m/s) */
  bumpBounce: number;
  bumpPush: number;
  /** the skis turn away from each other by up to this angle (radians) */
  bumpTurn: number;
  /** after a fall nobody can be hit for this long (ms) */
  bumpGraceMs: number;
  /** a fall lasts this long, then the skier restarts on the piste with this speed (m/s) */
  crashMs: number;
  /** deceleration while sliding on the body (m/s²) */
  crashDecel: number;
  restartSpeed: number;
  /** 1 = falls on, 0 = off (children's mode, concept 1) */
  crashes: number;
  /** children's help: pull towards the racing line (0..1, concept 3.3; 0 = off) */
  assist: number;
  /** it aims this far ahead (m) and turns the skis there this fast (1/s at full help) */
  assistLook: number;
  assistRate: number;
  /** slipstream (concept 3.2): this much less air drag right behind another skier */
  draftDrag: number;
  /** it reaches this far back (m) and to each side (m), only above this speed (km/h) */
  draftLength: number;
  draftWidth: number;
  draftMinSpeed: number;
  /** how fast it builds up and fades (1/s) */
  draftRate: number;
  /** fun park: turning speed of spins and flips (rad/s), and how fast they settle for the landing when let go */
  spinRate: number;
  flipRate: number;
  trickSettle: number;
  /** landing this far from straight (degrees) is not clean any more, further is a fall */
  trickCleanDeg: number;
  trickFallDeg: number;
  /** … but not after a hop shorter than this (ms) */
  trickMinMs: number;
  /** a rail catches a skier this far beside it (m); its friction; jump off it (m/s) */
  railCatch: number;
  railFriction: number;
  railPop: number;
}

export const DEFAULT_TUNING: Readonly<Tuning> = Object.freeze({
  topSpeedTuck: 150,
  topSpeedUpright: 103,
  refSlopeDeg: 25,
  snowFriction: 0.015,
  deepSnowDecel: 1.2,
  deepSnowDrag: 0.03,
  grip: 0.85,
  gripAccel: 20,
  skidDrag: 1.6,
  steerRate: 2.2,
  steerHighSpeed: 0.42,
  tuckSteerLoss: 0.55,
  tuckGripLoss: 0.6,
  poseRate: 7,
  brakeDecel: 7,
  pushImpulse: 1.1,
  pushMaxSpeed: 22,
  pushIntervalMs: 380,
  pushTuckMax: 0.5,
  startPush: 4,
  startPushMs: 500,
  startEarlyMs: 400,
  liftFactor: 1.4,
  liftGap: 0.15,
  liftLookMs: 250,
  airSteer: 0.3,
  netBounce: 0.3,
  netSpeedKeep: 0.6,
  netTurn: 6,
  preJumpMs: 150,
  preJumpBoost: 2,
  hopSpeed: 1.8,
  crashImpact: 12,
  landLossDeg: 15,
  crashAngleDeg: 35,
  landLossMax: 0.4,
  netCrashSpeed: 6,
  poleHit: 0.3,
  poleBrush: 0.6,
  poleSpeedKeep: 0.85,
  poleHeight: 1.2,
  bumpLength: 1.5,
  bumpWidth: 0.9,
  bumpHeight: 1.5,
  bumpCrashSpeed: 4.5,
  bumpBounce: 0.4,
  bumpPush: 0.8,
  bumpTurn: 0.2,
  bumpGraceMs: 3000,
  crashMs: 1500,
  crashDecel: 6,
  restartSpeed: 4,
  crashes: 1,
  assist: 0,
  assistLook: 25,
  assistRate: 2.5,
  draftDrag: 0.25,
  draftLength: 14,
  draftWidth: 1.8,
  draftMinSpeed: 30,
  draftRate: 3,
  spinRate: 7.5,
  flipRate: 7,
  trickSettle: 5.5,
  trickCleanDeg: 20,
  trickFallDeg: 50,
  trickMinMs: 500,
  railCatch: 0.8,
  railFriction: 0.06,
  railPop: 3.2,
});

/** Other values in the fun park: higher hops, softer landings; soft snow and an agile tuck, the kickers are built for that speed. */
export const PARK_TUNING: Readonly<Partial<Tuning>> = Object.freeze({
  hopSpeed: 3.4, crashImpact: 17,
  topSpeedTuck: 120, topSpeedUpright: 85, snowFriction: 0.04, tuckSteerLoss: 0.35, tuckGripLoss: 0.25,
});

/**
 * Wooden sledge: slower than skis, steered with the feet, so it turns lazily and drifts early. "Tuck" is
 * leaning back, "brake" both heels in the snow. No poles to push at speed and no hopping.
 */
export const SLED_TUNING: Readonly<Partial<Tuning>> = Object.freeze({
  topSpeedTuck: 82, topSpeedUpright: 64, snowFriction: 0.05,
  grip: 0.75, gripAccel: 7.5, skidDrag: 0.9, steerRate: 1.8, steerHighSpeed: 0.55, tuckSteerLoss: 0.45, tuckGripLoss: 0.2, poseRate: 5,
  brakeDecel: 4.5, pushImpulse: 0.9, pushMaxSpeed: 15, pushIntervalMs: 520, pushTuckMax: 1, startPush: 3,
  preJumpBoost: 0, hopSpeed: 0, crashImpact: 10, netCrashSpeed: 5, restartSpeed: 3, draftDrag: 0.1,
});

/** Close gates: the children's help must not look past the next one and turns quicker. */
const CLOSE_GATES: Partial<Record<Discipline, Partial<Tuning>>> = { riesenslalom: { assistLook: 13, assistRate: 6 }, superg: { assistLook: 18, assistRate: 5 } };

/** The values a race starts with. */
export const tuningFor = (def: Pick<TrackDef, 'park'>, discipline: Discipline): Tuning => ({ ...DEFAULT_TUNING, ...(def.park ? PARK_TUNING : {}), ...(isSled(discipline) ? SLED_TUNING : {}), ...(def.park ? {} : CLOSE_GATES[discipline]) });

/** Children's help mode (concept 1 and 3.3), a switch per player in the lobby: no falls, 40 % pull to the racing line. */
export const HELP_TUNING: Readonly<Partial<Tuning>> = Object.freeze({ crashes: 0, assist: 0.4 });

/** A faster and more agile rider; his rides count for no list. */
export const ACE_TUNING: Readonly<Partial<Tuning>> = Object.freeze({ topSpeedTuck: 172, topSpeedUpright: 120, steerRate: 2.8, steerHighSpeed: 0.55, grip: 1 });
export const ACE_SLED_TUNING: Readonly<Partial<Tuning>> = Object.freeze({ topSpeedTuck: 96, topSpeedUpright: 75, steerRate: 2.1, steerHighSpeed: 0.65, grip: 0.9 });

export interface TuningSlider {
  key: keyof Tuning;
  label: string;
  min: number;
  max: number;
  step: number;
}

/** Sliders of the debug overlay. */
export const TUNING_SLIDERS: readonly TuningSlider[] = [
  { key: 'topSpeedTuck', label: 'Tempo Hocke km/h', min: 60, max: 200, step: 1 },
  { key: 'topSpeedUpright', label: 'Tempo aufrecht km/h', min: 40, max: 140, step: 1 },
  { key: 'snowFriction', label: 'Schneereibung', min: 0, max: 0.15, step: 0.005 },
  { key: 'grip', label: 'Kantengriff', min: 0, max: 1, step: 0.01 },
  { key: 'gripAccel', label: 'Griff m/s²', min: 5, max: 60, step: 1 },
  { key: 'skidDrag', label: 'Rutsch-Verlust', min: 0, max: 5, step: 0.05 },
  { key: 'steerRate', label: 'Lenkrate rad/s', min: 0.5, max: 5, step: 0.05 },
  { key: 'steerHighSpeed', label: 'Lenken bei Vmax', min: 0.1, max: 1, step: 0.01 },
  { key: 'tuckSteerLoss', label: 'Hocke: Lenkverlust', min: 0, max: 1, step: 0.01 },
  { key: 'tuckGripLoss', label: 'Hocke: Griffverlust', min: 0, max: 1, step: 0.01 },
  { key: 'brakeDecel', label: 'Bremsen m/s²', min: 1, max: 20, step: 0.5 },
  { key: 'pushImpulse', label: 'Abstossen m/s', min: 0, max: 3, step: 0.05 },
  { key: 'startPush', label: 'Startstoss m/s', min: 0, max: 8, step: 0.5 },
  { key: 'deepSnowDecel', label: 'Tiefschnee m/s²', min: 0, max: 8, step: 0.1 },
  { key: 'liftFactor', label: 'Abheben', min: 0.5, max: 4, step: 0.05 },
  { key: 'liftGap', label: 'Abheben ab m Luft', min: 0, max: 1, step: 0.01 },
  { key: 'preJumpMs', label: 'Pre-Jump-Fenster ms', min: 0, max: 400, step: 10 },
  { key: 'preJumpBoost', label: 'Pre-Jump m/s', min: 0, max: 8, step: 0.1 },
  { key: 'hopSpeed', label: 'Hüpfer m/s', min: 0, max: 5, step: 0.1 },
  { key: 'crashImpact', label: 'Sturz: Aufprall m/s', min: 3, max: 25, step: 0.5 },
  { key: 'crashAngleDeg', label: 'Sturz: Landewinkel °', min: 10, max: 90, step: 1 },
  { key: 'netCrashSpeed', label: 'Sturz: Netz m/s', min: 3, max: 30, step: 0.5 },
  { key: 'poleHit', label: 'Sturz: Torstange m', min: 0, max: 1, step: 0.05 },
  { key: 'poleBrush', label: 'Stange streifen m', min: 0, max: 1.5, step: 0.05 },
  { key: 'bumpCrashSpeed', label: 'Sturz: Fahrer m/s', min: 0.5, max: 20, step: 0.5 },
  { key: 'bumpBounce', label: 'Abprallen Fahrer', min: 0, max: 1, step: 0.05 },
  { key: 'bumpTurn', label: 'Abdrehen Fahrer rad', min: 0, max: 0.5, step: 0.01 },
  { key: 'crashes', label: 'Stürze an (1) / aus (0)', min: 0, max: 1, step: 1 },
  { key: 'assist', label: 'Lenkhilfe (Kinder)', min: 0, max: 1, step: 0.05 },
  { key: 'draftDrag', label: 'Windschatten', min: 0, max: 0.8, step: 0.05 },
  { key: 'draftLength', label: 'Windschatten Länge m', min: 0, max: 40, step: 1 },
  { key: 'spinRate', label: 'Trick: Drehen rad/s', min: 2, max: 14, step: 0.1 },
  { key: 'flipRate', label: 'Trick: Salto rad/s', min: 2, max: 14, step: 0.1 },
  { key: 'trickSettle', label: 'Trick: Ausrichten rad/s', min: 0, max: 12, step: 0.1 },
  { key: 'trickFallDeg', label: 'Sturz: Tricklandung °', min: 10, max: 90, step: 1 },
  { key: 'railCatch', label: 'Rail fängt m', min: 0, max: 2, step: 0.05 },
];

export const KMH = 1 / 3.6;
export const GRAVITY = 9.81;

/**
 * Air drag coefficient (1/m) so that the given top speed is the terminal speed on the reference slope:
 * g·(sin θ − μ·cos θ) = k·v².
 */
export function dragFor(topKmh: number, t: Tuning) {
  const th = (t.refSlopeDeg * Math.PI) / 180;
  const v = topKmh * KMH;
  return (GRAVITY * Math.max(0.01, Math.sin(th) - t.snowFriction * Math.cos(th))) / (v * v);
}
