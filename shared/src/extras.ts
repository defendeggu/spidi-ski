import { parseEmblem } from './names';

/**
 * Extras from the other Spidi games (github.com/defendeggu/spidi-kit). They have names instead of places in
 * GEAR, because profiles store those places. They are never part of a profile: the server keeps who wears what.
 */
export interface Extra {
  slot: 'suit';
  name: string;
  color: number;
  pattern: 'wings';
}
export const EXTRAS: Readonly<Record<string, Extra>> = {
  'suit-flieger': { slot: 'suit', name: 'Flieger', color: 0x4fb4f2, pattern: 'wings' },
};
/** chosen extra per slot, and the favourite badge that stands next to the name */
export type Extras = Partial<Record<Extra['slot'] | 'emblem', string>>;

/** Reads chosen extras from anywhere; undefined if there are none this game knows. */
export function parseExtras(v: unknown): Extras | undefined {
  const o = v as Extras | null | undefined, suit = o?.suit, emblem = parseEmblem(o?.emblem);
  const known = typeof suit === 'string' && Object.hasOwn(EXTRAS, suit) && EXTRAS[suit].slot === 'suit';
  return known || emblem ? { ...(known && { suit }), ...(emblem && { emblem }) } : undefined;
}
