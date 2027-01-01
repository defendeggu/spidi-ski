export const NAME_LENGTH = 16;

/** A name without control characters and markup, at most NAME_LENGTH long; '' if nothing is left. */
export function cleanName(v: unknown) {
  if (typeof v !== 'string') return '';
  return [...v.slice(0, 200).normalize('NFC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_LENGTH).join('').trim();
}

/** Word stems that do not belong on a family leaderboard (concept 6.3); only whole beginnings of words count. */
const BLOCKED = ['arsch', 'fick', 'fuck', 'hitler', 'nutte', 'penis', 'pimmel', 'porn', 'scheiss', 'schlampe', 'shit', 'wichs', 'wixer', 'bitch', 'cunt', 'nigg', 'fotze', 'vagina'];
/** the same, but only as a whole word: real names start like this (Nazira) */
const BLOCKED_WORDS = new Set(['nazi', 'nazis', 'hure', 'huren']);
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', $: 's', '@': 'a', '!': 'i' };

/** Name for the leaderboard: rude ones become "Gast". */
export function publicName(v: unknown) {
  const name = cleanName(v);
  const words = [...name.toLowerCase().replace(/ß/g, 'ss')].map((c) => LEET[c] ?? c).join('').normalize('NFD').replace(/\p{M}/gu, '').split(/[^a-z]+/);
  return !name || words.some((w) => BLOCKED_WORDS.has(w) || BLOCKED.some((b) => w.startsWith(b))) ? 'Gast' : name;
}

/** Favourite badge of the Spidi Hub: one emoji, chosen there. Undefined for anything else. */
export const parseEmblem = (v: unknown) =>
  typeof v === 'string' && v.length <= 16 && /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u.test(v) ? v : undefined;
/** Name with the favourite badge behind it, only to be shown: lists and the server get the plain name. */
export const withEmblem = (name: string, emblem: string | undefined) => (emblem ? `${name} ${emblem}` : name);
