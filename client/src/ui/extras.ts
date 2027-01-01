import { EXTRAS, parseExtras, type Extra, type Extras } from '@spidi-ski/shared';
// types only, nothing of the server gets into the client
import type { LinkedPlayer, SpidiState } from '../../../server/src/spidiTypes';
import { html, type SafeHtml } from './html';

/**
 * Extras earned in the other Spidi games (github.com/defendeggu/spidi-kit). Only the build for the Docker image
 * has this; in the apps Vite removes everything behind LINK.
 */
const LINK = typeof __SPIDI_LINK__ !== 'undefined' && __SPIDI_LINK__;
const SEEN = 'spidi-ski-extras';
const GAMES: Record<string, { icon: string; name: string }> = {
  flight: { icon: '✈️', name: 'Spidi Flight' }, race: { icon: '🏎️', name: 'Spidi Race' }, run: { icon: '🏃', name: 'Spidi Run' }, islands: { icon: '🏝️', name: 'Spidi Islands' }, ski: { icon: '⛷️', name: 'Spidi Ski' },
};
const iconOf = (from: readonly string[]) => from.map((g) => GAMES[g]?.icon ?? '🎁').join('');

const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

let state: SpidiState = { on: false };

async function ask(path: string, body?: unknown) {
  const res = await fetch(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Das hat nicht geklappt.');
  return (await res.json()) as SpidiState;
}

/** Asks the own server; true if something is different now. */
export async function refreshExtras(): Promise<boolean> {
  if (!LINK) return false;
  const before = JSON.stringify(state);
  try {
    state = await ask('/api/spidi');
  } catch {
    /* not reachable: what is known stays */
  }
  return JSON.stringify(state) !== before;
}

const playerOf = (profile: string): LinkedPlayer | undefined => (state.on ? state.players.find((p) => p.profiles.includes(profile)) : undefined);

/** What a profile wears over its normal gear. */
export function wornExtras(profile: string): Extras | undefined {
  if (!LINK || !state.on) return undefined;
  const p = playerOf(profile), look = state.looks[profile] ?? {};
  const earned = (slot: Extra['slot']) => (p?.items.some((x) => x.item === look[slot]) ? look[slot] : undefined);
  return parseExtras({ suit: earned('suit'), ski: earned('ski'), emblem: p?.emblem?.icon });
}

export async function wearExtra(profile: string, slot: string, item: string | null) {
  if (LINK) state = await ask('/api/spidi/look', { profile, slot, item });
}

/** Up to five points as points, more as numbers. */
export const progress = (steps: readonly { value: number; min: number }[]) =>
  steps.map(({ value, min }) => (min <= 5 ? '●'.repeat(Math.min(value, min)) + '○'.repeat(Math.max(0, min - value)) : `${Math.min(value, min)}/${min}`)).join(' + ');

/** Swatches for the extras of a slot; those still to be earned are grey and show how far it is. */
export function extraSwatches(profile: string, slot: Extra['slot']): SafeHtml | '' {
  const p = LINK && playerOf(profile);
  if (!p) return '';
  const worn = wornExtras(profile)?.[slot], fits = (x: { item: string }) => Object.hasOwn(EXTRAS, x.item) && EXTRAS[x.item].slot === slot;
  return html`${p.items.filter(fits).map((x) => html`<button class="swatch ${EXTRAS[x.item].pattern} ${worn === x.item ? 'sel' : ''}" style="background:${css(EXTRAS[x.item].color)}" data-a="extra" data-slot="${slot}" data-id="${x.item}"
      title="${EXTRAS[x.item].name}: aus ${x.from.map((g) => GAMES[g]?.name ?? g).join(' und ')}, ${x.title}" aria-label="Extra ${EXTRAS[x.item].name}">${iconOf(x.from)}</button>`)}${p.open.filter(fits).map((x) => html`<span class="extra-open" title="${EXTRAS[x.item].name}: ${x.title} in ${x.from.map((g) => GAMES[g]?.name ?? g).join(' und ')}">${iconOf(x.from)} ${progress(x.steps)}</span>`)}`;
}

const LEVELS = ['', 'Bronze', 'Silber', 'Gold'];
/** Badges over all games, in the profile; the favourite one is chosen on the page of the hub. */
export function badgeRow(profile: string): SafeHtml | '' {
  const p = LINK && playerOf(profile);
  if (!p || !p.badges?.length) return '';
  return html`<p>Spidi-Badges: ${p.badges.map((b) => html`<span title="${b.title}, ${LEVELS[b.level]}">${b.icon} ${b.title} <small>${LEVELS[b.level]}</small></span> `)}</p>`;
}

/** Texts for extras that were not announced on this device yet; each one comes once. */
export function newExtras(profiles: readonly { id: string; name: string }[]): string[] {
  if (!LINK || !state.on) return [];
  let seen: unknown;
  try {
    seen = JSON.parse(localStorage.getItem(SEEN) ?? '[]');
  } catch {
    /* broken: everything is announced again */
  }
  const known = new Set(Array.isArray(seen) ? seen : []), texts: string[] = [];
  for (const { id, name } of profiles) {
    for (const b of playerOf(id)?.badges ?? []) {
      if (known.has(`${id}:badge:${b.id}:${b.level}`)) continue;
      known.add(`${id}:badge:${b.id}:${b.level}`);
      texts.push(`${b.icon} ${name} hat den Badge «${b.title}» in ${LEVELS[b.level]}.`);
    }
    for (const x of playerOf(id)?.items ?? []) {
      if (!Object.hasOwn(EXTRAS, x.item) || known.has(`${id}:${x.item}`)) continue;
      known.add(`${id}:${x.item}`);
      texts.push(`🎁 Aus ${x.from.map((g) => GAMES[g]?.name ?? g).join(' und ') || 'den Spidi-Spielen'}: ${x.title}. ${name} hat jetzt ${EXTRAS[x.item].slot === 'ski' ? 'die Ski' : 'den Anzug'} «${EXTRAS[x.item].name}», zu finden unter Profile.`);
    }
  }
  try {
    if (texts.length) localStorage.setItem(SEEN, JSON.stringify([...known]));
  } catch {
    /* forbidden: announced again the next time */
  }
  return texts;
}
