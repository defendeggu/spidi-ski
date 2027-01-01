import { parseEmblem } from './names';

/**
 * Extras from the other Spidi games (github.com/defendeggu/spidi-kit). They have names instead of places in
 * GEAR, because profiles store those places. They are never part of a profile: the server keeps who wears what.
 */
export interface Extra {
  slot: 'suit' | 'ski';
  name: string;
  color: number;
  pattern: 'wings' | 'flag';
}
export const EXTRAS: Readonly<Record<string, Extra>> = {
  'suit-flieger': { slot: 'suit', name: 'Flieger', color: 0x4fb4f2, pattern: 'wings' },
  'ski-zielflagge': { slot: 'ski', name: 'Zielflagge', color: 0xf4f6fa, pattern: 'flag' },
};
/** chosen extra per slot, and the favourite badge that stands next to the name */
export type Extras = Partial<Record<Extra['slot'] | 'emblem', string>>;

/** Reads chosen extras from anywhere; undefined if there are none this game knows. */
export function parseExtras(v: unknown): Extras | undefined {
  const o = v as Extras | null | undefined, out: Extras = {};
  for (const slot of ['suit', 'ski'] as const) {
    const item: unknown = o?.[slot];
    if (typeof item === 'string' && Object.hasOwn(EXTRAS, item) && EXTRAS[item].slot === slot) out[slot] = item;
  }
  const emblem = parseEmblem(o?.emblem);
  if (emblem) out.emblem = emblem;
  return Object.keys(out).length ? out : undefined;
}
