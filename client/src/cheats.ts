import type { Look } from '@spidi-ski/shared';

/** Codes typed in the main menu, like in the old days. Active until the page is reloaded. */
export const cheats = { odi: false };

const CODES: Record<string, keyof typeof cheats> = { magicpass: 'odi' };
const MAX = Math.max(...Object.keys(CODES).map((c) => c.length));
let typed = '';

/** Feed a typed key; returns the cheat that was just entered, if any. */
export function typeCheat(key: string): keyof typeof cheats | null {
  if (!/^[a-z]$/i.test(key)) return null;
  typed = (typed + key.toLowerCase()).slice(-MAX);
  for (const [code, cheat] of Object.entries(CODES)) {
    if (typed.endsWith(code) && !cheats[cheat]) {
      cheats[cheat] = true;
      typed = '';
      return cheat;
    }
  }
  return null;
}

/** The unlocked rider: sits in the lobby like a profile, but is never stored. */
export const ODI = { id: 'odi', name: 'Odi', look: { suit: 10, helmet: 10, ski: 10, small: false, female: false } satisfies Look };
