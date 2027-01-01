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
/** chosen extra per slot */
export type Extras = Partial<Record<Extra['slot'], string>>;

/** Reads chosen extras from anywhere; undefined if there are none this game knows. */
export function parseExtras(v: unknown): Extras | undefined {
  const suit = (v as Extras | null | undefined)?.suit;
  return typeof suit === 'string' && Object.hasOwn(EXTRAS, suit) && EXTRAS[suit].slot === 'suit' ? { suit } : undefined;
}
