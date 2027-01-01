import { BOT_LEVELS, DISCIPLINE_NAMES, FAIR, MAX_BOTS, parseConditions, parseProfile, trackById, TRACKS, type BotLevel, type ConditionsChoice, type Discipline, type Profile } from '@spidi-ski/shared';

/** graphics: 'auto' = low on phones and tablets, medium elsewhere (concept 7.4) */
export type GraphicsLevel = 'auto' | 'high' | 'medium' | 'low';

export type CameraMode = 'chase' | 'helmet';

/** race alone against nobody, the own best run or the best one of the leaderboard */
export type GhostMode = 'off' | 'own' | 'best';

export interface Prefs {
  /** names of the four seats in the lobby */
  names: string[];
  /** children's help mode per seat */
  help: boolean[];
  /** player profiles of this browser (concept 6.4), and which one sits on which seat (null: guest) */
  profiles: Profile[];
  seatProfile: (string | null)[];
  /** name and look of the profiles when this device and the server last agreed (profileSync.ts) */
  synced: Record<string, string>;
  /** last choice of discipline and ghost */
  discipline: Discipline;
  ghost: GhostMode;
  /** last piste, and the computer opponents (number and strength) */
  track: string;
  bots: number;
  botLevel: BotLevel;
  /** weather and time of day */
  weather: ConditionsChoice['weather'];
  light: ConditionsChoice['light'];
  graphics: GraphicsLevel;
  /** gamepad stick dead zone (0..0.5) */
  deadZone: number;
  /** camera of player 1 */
  camera: CameraMode;
  /** two players: one above the other (concept 14) or side by side */
  split2: 'stacked' | 'side';
  /** phones and tablets: steering pad or tilting the device */
  touchSteer: 'pad' | 'tilt';
  /** award ceremony after a race */
  ceremony: boolean;
  /** volume 0 (off) .. 1 */
  volume: number;
  /** volume of the music 0 (off) .. 1 */
  music: number;
}

const KEY = 'spidi-ski-prefs';

export const DEFAULT_NAMES = ['Spieler 1', 'Spieler 2', 'Spieler 3', 'Spieler 4'];

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({
  names: DEFAULT_NAMES,
  help: [false, false, false, false],
  profiles: [],
  seatProfile: [null, null, null, null],
  synced: {},
  discipline: 'abfahrt',
  ghost: 'own',
  track: TRACKS[0].id,
  bots: 3,
  botLevel: 'mittel',
  ...FAIR,
  graphics: 'auto',
  deadZone: 0.15,
  camera: 'chase',
  split2: 'stacked',
  touchSteer: 'pad',
  ceremony: true,
  volume: 0.6,
  music: 0.6,
});

/** Reads stored prefs; unknown or broken values fall back to the defaults. */
export function parsePrefs(raw: string | null): Prefs {
  const p: Prefs = { ...DEFAULT_PREFS, names: [...DEFAULT_NAMES], help: [...DEFAULT_PREFS.help], profiles: [], seatProfile: [...DEFAULT_PREFS.seatProfile], synced: {} };
  if (!raw) return p;
  try {
    const o = JSON.parse(raw) as Partial<Prefs> & { name?: unknown };
    if (o.graphics && ['auto', 'high', 'medium', 'low'].includes(o.graphics)) p.graphics = o.graphics;
    if (typeof o.deadZone === 'number' && o.deadZone >= 0 && o.deadZone <= 0.5) p.deadZone = o.deadZone;
    if (o.camera === 'chase' || o.camera === 'helmet') p.camera = o.camera;
    if (o.split2 === 'stacked' || o.split2 === 'side') p.split2 = o.split2;
    if (o.touchSteer === 'pad' || o.touchSteer === 'tilt') p.touchSteer = o.touchSteer;
    if (typeof o.ceremony === 'boolean') p.ceremony = o.ceremony;
    if (typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1) p.volume = o.volume;
    if (typeof o.music === 'number' && o.music >= 0 && o.music <= 1) p.music = o.music;
    if (typeof o.track === 'string' && trackById(o.track)) p.track = o.track;
    if (Number.isInteger(o.bots) && o.bots! >= 0 && o.bots! <= MAX_BOTS) p.bots = o.bots!;
    if (o.botLevel && BOT_LEVELS.includes(o.botLevel)) p.botLevel = o.botLevel;
    Object.assign(p, parseConditions(o));
    if (Array.isArray(o.profiles)) p.profiles = o.profiles.map(parseProfile).filter((x) => x !== null);
    if (o.synced && typeof o.synced === 'object') for (const [id, v] of Object.entries(o.synced)) if (typeof v === 'string') p.synced[id] = v;
    if (Array.isArray(o.seatProfile)) o.seatProfile.slice(0, 4).forEach((id, i) => (p.seatProfile[i] = p.profiles.some((x) => x.id === id) ? id : null));
    if (typeof o.discipline === 'string' && Object.hasOwn(DISCIPLINE_NAMES, o.discipline)) p.discipline = o.discipline;
    if (o.ghost === 'off' || o.ghost === 'own' || o.ghost === 'best') p.ghost = o.ghost;
    if (Array.isArray(o.help)) o.help.slice(0, 4).forEach((h, i) => (p.help[i] = h === true));
    if (Array.isArray(o.names)) o.names.slice(0, 4).forEach((n, i) => typeof n === 'string' && n.trim() && (p.names[i] = n.slice(0, 16)));
    // up to 0.3: one name for the single player
    else if (typeof o.name === 'string' && o.name.trim()) p.names[0] = o.name.slice(0, 16);
  } catch {
    /* broken: defaults */
  }
  return p;
}

export function loadPrefs(): Prefs {
  try {
    return parsePrefs(localStorage.getItem(KEY));
  } catch {
    return parsePrefs(null);
  }
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}
