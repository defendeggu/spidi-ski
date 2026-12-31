/**
 * Piste format (concept chapter 8). A piste is a 3D spline (centre line) with width, banking and
 * features; the surrounding terrain, nets and decoration are derived from it. One file per piste in
 * shared/src/tracks/. `at` values are fractions 0..1 along the piste (horizontal arc length).
 */

/** `schlitten`: a race on wooden sledges instead of skis, only where a piste offers it */
export type Discipline = 'abfahrt' | 'riesenslalom' | 'superg' | 'schlitten';

export type Vec3Tuple = [number, number, number];

export interface WidthKey {
  at: number;
  /** total width of the groomed piste in metres */
  w: number;
}

export interface BankKey {
  at: number;
  /** banking towards the inside of the curve in degrees (the outer edge is raised) */
  deg: number;
}

export interface TiltKey {
  at: number;
  /** slope across the piste in degrees, straight on, too: positive = it falls away to the right */
  deg: number;
}

export type TrackFeature =
  /** jump ramp (kicker) with its lip at `at`: height and run-up length in metres */
  | { type: 'jump'; at: number; height: number; length: number; /** only this wide, around this lateral offset (m); default: the whole piste */ width?: number; offset?: number }
  /** rolling waves between `from` and `to`: amplitude in metres, wave length in metres */
  | { type: 'waves'; from: number; to: number; amp: number; length?: number };

/** Rail (narrow tube) or box (wide) to slide on, beginning at `at` (fun park); sizes in metres, `offset` right positive. */
export interface RailDef {
  kind: 'rail' | 'box';
  at: number;
  length: number;
  height: number;
  offset: number;
}

export interface GateDef {
  at: number;
  /** lateral offset from the centre line in metres (right positive) */
  offset: number;
  /** distance between the poles (m), default: that of the discipline */
  width?: number;
}

/**
 * Something built at the piste, `length` metres long around `at`; the nets stand close to the edge there.
 * `bridge`: the piste crosses a gully on it; `underpass`: a railway crosses above the piste.
 */
export interface Landmark {
  type: 'bridge' | 'underpass';
  at: number;
  length: number;
}

/** Protective wall of planks behind the net, `length` metres long around `at`; side: −1 left, 1 right. */
export interface Wall {
  at: number;
  length: number;
  side: -1 | 1;
}

/** Name of a part of the piste, from `at` to the next one. */
export interface Section {
  at: number;
  name: string;
}

export interface TrackDecor {
  /** density of the forest beside the piste 0..1 */
  forest: number;
  /** density of rocks 0..1 */
  rocks: number;
  /** forest missing on the map: beside this part of the piste, up to `depth` metres from the net; side: −1 left, 1 right */
  groves?: { from: number; to: number; side: -1 | 1; depth: number }[];
  /** parts of the piste [from, to] where most of the trees are larches, bare and brown in winter */
  larches?: [number, number][];
  spectators?: 'ziel' | 'keine';
  /** the land around: mountains (default) or the wooded ridges of the foothills */
  scenery?: 'berge' | 'huegel';
  time: 'tag' | 'nacht';
}

/** Heights of the real ground around a piste on a square grid (metres above sea level). */
export interface HeightField {
  x0: number;
  z0: number;
  cell: number;
  nx: number;
  nz: number;
  /** row by row from z0, each from x0 */
  h: number[];
}

/** Real forest beside a piste: a grid, one bit per square, a row = hexadecimal digits from x0 on. */
export interface WoodMap {
  x0: number;
  z0: number;
  cell: number;
  rows: string[];
}

/** What scripts/import-track.mjs writes for a real piste (concept M9). x = east, z = south. */
export interface GeoData {
  /** heights of the start and the finish in the terrain model */
  start: number;
  finish: number;
  spline: Vec3Tuple[];
  /** the line in OpenStreetMap (or measured on photos, see the script) [x, z], to compare with */
  line: [number, number][];
  terrain: HeightField;
  /** forest and houses on the map; without them the forest is invented */
  woods?: WoodMap;
  /** middle x, z, length, width (m), direction of the length (radians from x to z) */
  houses?: [number, number, number, number, number][];
  /** chair lift: stations at both ends, pylons in between [x, z] */
  lift?: [number, number][];
}

export interface TrackDef {
  id: string;
  name: string;
  /** short description for the piste choice */
  description?: string;
  /** seed of all random decoration (trees, rocks, terrain noise) */
  seed: number;
  disciplines: Discipline[];
  /** control points [x, y, z], y = height; the piste runs from the first to the last point */
  spline: Vec3Tuple[];
  width: WidthKey[];
  bank?: BankKey[];
  tilt?: TiltKey[];
  features?: TrackFeature[];
  /** fun park: tricks for points instead of a race */
  park?: boolean;
  rails?: RailDef[];
  landmarks?: Landmark[];
  /** well-known parts of a real piste, shown in the HUD */
  sections?: Section[];
  /** the names stand on boards beside the piste, too */
  sectionBoards?: boolean;
  walls?: Wall[];
  /** steep ramp down from the start house: extra height at the start line, faded out over `length` metres */
  startRamp?: { height: number; length: number };
  /** gates per discipline (milestones M2 and M5); 'auto' = generated from the racing line */
  gates?: Partial<Record<Discipline, GateDef[] | 'auto'>>;
  /** steep real piste: no generated gate swings to the side in its tight bends, the bend itself is the task */
  gateBends?: boolean;
  /** own setting of the generated gates: metres from one to the next, how far they stand beside the centre line (m) */
  gateSet?: Partial<Record<Discipline, { spacing: number; offset: number }>>;
  /** gates set by hand at the key places of a piste; the generated ones keep away from them */
  gateKeys?: Partial<Record<Discipline, GateDef[]>>;
  /** the course was set anew with this `PHYSICS` (leaderboard.ts): times from before no longer count */
  timesSince?: Partial<Record<Discipline, number>>;
  /** split times at these fractions (milestone M2) */
  splits?: number[];
  decor: TrackDecor;
  /** real piste: line on the map and the ground around it, instead of invented hills */
  geo?: GeoData;
}

export const DISCIPLINE_NAMES: Record<Discipline, string> = { abfahrt: 'Abfahrt', superg: 'Super-G', riesenslalom: 'Riesenslalom', schlitten: 'Davoser Schlitten' };

export const isSled = (d: Discipline) => d === 'schlitten';

/** Limits checked by the validation (and used by the terrain builder). */
export const TRACK_LIMITS = {
  minWidth: 8,
  maxWidth: 90,
  /** the centre line may rise at most this much over the window below (flat traverses are allowed) */
  maxRise: 1.5,
  riseWindow: 30,
  /** the inner edge must not fold over: curve radius ≥ half width × this */
  radiusFactor: 1.6,
  minLength: 150,
  /** steepest start ramp (grade at the start line, without the slope of the piste itself) */
  maxStartGrade: 0.7,
} as const;

/** Each side of a gate is a panel between two poles; this wide (m), outwards from the inner pole. */
export const GATE_PANEL = 0.75;
/** height of the poles and of the panel at their top (m): lower than the skiers */
export const GATE_POLE_HEIGHT = 1.2;
export const GATE_PANEL_HEIGHT = 0.5;

/** Width between the two poles of a gate per discipline (m): few wide direction gates in the downhill. */
export const GATE_WIDTH: Record<Discipline, number> = { abfahrt: 10, riesenslalom: 6, superg: 8, schlitten: 10 };
