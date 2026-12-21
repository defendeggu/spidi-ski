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
  /** take-off when the ground falls away: normal speed above this factor × g × dt */
  liftFactor: number;
  /** steering in the air (fraction of the ground rate) */
  airSteer: number;
  /** nets: bounce (0..1) and speed kept on contact */
  netBounce: number;
  netSpeedKeep: number;
  /** how fast a net turns skis that point into it back along the piste (1/s) */
  netTurn: number;
  /** children's help: pull towards the racing line (0..1, concept 3.3; 0 = off) */
  assist: number;
}

export const DEFAULT_TUNING: Readonly<Tuning> = Object.freeze({
  topSpeedTuck: 120,
  topSpeedUpright: 85,
  refSlopeDeg: 25,
  snowFriction: 0.04,
  deepSnowDecel: 1.2,
  deepSnowDrag: 0.03,
  grip: 0.85,
  gripAccel: 20,
  skidDrag: 1.6,
  steerRate: 2.2,
  steerHighSpeed: 0.42,
  tuckSteerLoss: 0.35,
  tuckGripLoss: 0.25,
  poseRate: 7,
  brakeDecel: 7,
  pushImpulse: 1.1,
  pushMaxSpeed: 22,
  pushIntervalMs: 380,
  liftFactor: 1.4,
  airSteer: 0.3,
  netBounce: 0.3,
  netSpeedKeep: 0.6,
  netTurn: 6,
  assist: 0,
});

export interface TuningSlider {
  key: keyof Tuning;
  label: string;
  min: number;
  max: number;
  step: number;
}

/** Sliders of the debug overlay. */
export const TUNING_SLIDERS: readonly TuningSlider[] = [
  { key: 'topSpeedTuck', label: 'Tempo Hocke km/h', min: 60, max: 180, step: 1 },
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
  { key: 'deepSnowDecel', label: 'Tiefschnee m/s²', min: 0, max: 8, step: 0.1 },
  { key: 'liftFactor', label: 'Abheben', min: 0.5, max: 4, step: 0.05 },
  { key: 'assist', label: 'Lenkhilfe (Kinder)', min: 0, max: 1, step: 0.05 },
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
