import { EXTRAS, parseExtras, type Extras } from './extras';
import type { Medal } from './race/medals';
import { cleanName, withEmblem } from './names';
import { trackById } from './tracks/index';

/** Player profiles (concept 6.4): name, look and medals. Kept in the browser, on request on the server too. */

export interface Look {
  /** index in GEAR.suit, .helmet, .ski */
  suit: number;
  helmet: number;
  ski: number;
  /** smaller figure for children */
  small: boolean;
  /** female figure: own build and a braid, the same riding values */
  female: boolean;
  /** worn instead of the gear above; never stored in a profile */
  extras?: Extras;
}

export interface GearItem {
  name: string;
  color: number;
  /** medal points needed (bronze 1, silver 2, gold 3 per course) */
  need: number;
  /** painted on top of the colour */
  pattern?: 'cheese' | 'wings';
}

const basic: GearItem[] = [
  { name: 'Rot', color: 0xe8202a, need: 0 },
  { name: 'Blau', color: 0x1f6fe0, need: 0 },
  { name: 'Grün', color: 0x1fa64a, need: 0 },
  { name: 'Gelb', color: 0xf5b31a, need: 0 },
  { name: 'Violett', color: 0x9b3fd6, need: 0 },
  { name: 'Orange', color: 0xf07a1a, need: 0 },
  { name: 'Türkis', color: 0x12b5b0, need: 0 },
  { name: 'Pink', color: 0xe85aa8, need: 0 },
];
/** Extras for medals; no purchases (concept 6.4). */
export const GEAR: Record<'suit' | 'helmet' | 'ski', readonly GearItem[]> = {
  suit: [...basic, { name: 'Nachtblau', color: 0x1a2350, need: 6 }, { name: 'Gletscher', color: 0xa9d8ea, need: 14 }, { name: 'Gold', color: 0xd4a017, need: 24 }, { name: 'Käse', color: 0xffc61a, need: 0, pattern: 'cheese' }],
  helmet: [...basic, { name: 'Weiss', color: 0xf2f5fa, need: 2 }, { name: 'Schwarz', color: 0x20242e, need: 8 }, { name: 'Gold', color: 0xd4a017, need: 20 }],
  ski: [...basic, { name: 'Weiss', color: 0xf2f5fa, need: 4 }, { name: 'Neon', color: 0xc6f221, need: 10 }, { name: 'Gold', color: 0xd4a017, need: 27 }],
};

export interface Profile {
  id: string;
  name: string;
  look: Look;
  /** starts with the children's help switched on */
  help: boolean;
  /** best medal per course, key "piste:discipline" */
  medals: Record<string, Medal>;
}

export const DEFAULT_LOOK: Readonly<Look> = Object.freeze({ suit: 0, helmet: 0, ski: 0, small: false, female: false });
export const MAX_PROFILES = 50;

/** Look of a player without a profile: everything in the colour of the seat. */
export const seatLook = (seat: number): Look => ({ suit: seat % basic.length, helmet: seat % basic.length, ski: seat % basic.length, small: false, female: false });

/** The suit somebody wears: an extra, or the one from GEAR. */
export function suitOf(l: Look): Pick<GearItem, 'name' | 'color' | 'pattern'> {
  const x = EXTRAS[l.extras?.suit ?? ''];
  return x?.pattern === 'wings' ? { name: x.name, color: x.color, pattern: x.pattern } : GEAR.suit[l.suit];
}

/** Name as it is shown, with the favourite badge. */
export const shownName = (p: { name: string; look: Look }) => withEmblem(p.name, p.look.extras?.emblem);

export const medalPoints = (p: Pick<Profile, 'medals'>) => Object.values(p.medals).reduce((sum, m) => sum + m, 0);

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Reads a look from anywhere; unknown values become the default. */
export function parseLook(v: unknown): Look {
  const o = obj(v);
  const pick = (k: 'suit' | 'helmet' | 'ski') => (Number.isInteger(o[k]) && GEAR[k][o[k] as number] ? (o[k] as number) : 0);
  const extras = parseExtras(o.extras);
  return { suit: pick('suit'), helmet: pick('helmet'), ski: pick('ski'), small: o.small === true, female: o.female === true, ...(extras && { extras }) };
}

/** Reads a profile from storage or the network, null if it is none. */
export function parseProfile(v: unknown): Profile | null {
  const o = obj(v);
  const name = cleanName(o.name);
  if (typeof o.id !== 'string' || !/^[a-z0-9-]{8,40}$/.test(o.id) || !name) return null;
  const medals: Record<string, Medal> = {};
  for (const [k, m] of Object.entries(obj(o.medals))) {
    const [track, disc] = k.split(':');
    if (trackById(track)?.disciplines.some((d) => d === disc) && (m === 1 || m === 2 || m === 3)) medals[k] = m;
  }
  const p: Profile = { id: o.id, name, look: parseLook(o.look), help: o.help === true, medals };
  delete p.look.extras;
  // gear that is not unlocked goes back to the default
  const points = medalPoints(p);
  for (const k of ['suit', 'helmet', 'ski'] as const) if (GEAR[k][p.look[k]].need > points) p.look[k] = 0;
  return p;
}

/** The better of two states of the medals, for a profile that was used on two devices. */
export function mergeMedals(a: Profile['medals'], b: Profile['medals']): Profile['medals'] {
  const all = { ...a };
  for (const [k, m] of Object.entries(b)) if (m > (all[k] ?? 0)) all[k] = m;
  return all;
}

/** Figures of a profile for the Spidi Hub (spidi-kit): whole numbers that only ever grow. */
export const hubFacts = (p: Pick<Profile, 'medals'>): Record<string, number> => ({
  points: medalPoints(p), medals: Object.keys(p.medals).length, gold: Object.values(p.medals).filter((m) => m === 3).length,
  tracks: new Set(Object.keys(p.medals).map((k) => k.split(':')[0])).size,
});

/** Suit colours for a race: everybody recognisable, so a colour already taken is swapped for a free one. */
export function distinctLooks(looks: readonly Look[]): Look[] {
  const taken = new Set<number | string>();
  const worn = (l: Look) => l.extras?.suit ?? l.suit;
  return looks.map((l) => {
    if (l.extras?.suit && !taken.has(l.extras.suit)) {
      taken.add(l.extras.suit);
      return l;
    }
    // the second one with the same extra wears his normal suit
    const { extras, ...plain } = l, { suit: _, ...rest } = extras ?? {};
    const suit = taken.has(l.suit) ? basic.findIndex((_, i) => !taken.has(i) && !looks.some((o) => worn(o) === i)) : l.suit;
    const free = suit >= 0 ? suit : basic.findIndex((_, i) => !taken.has(i));
    taken.add(free);
    return { ...plain, suit: Math.max(0, free), ...(Object.keys(rest).length && { extras: rest }) };
  });
}
