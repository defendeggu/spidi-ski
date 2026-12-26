import type { Discipline, Medal, TrackDef } from '@spidi-ski/shared';
import { cupStandings, DISCIPLINE_NAMES, medalFor, MEDAL_NAMES } from '@spidi-ski/shared';
import type { RunResult } from '../game';
import type { Honour } from '../game/ceremony';

type Rider = Pick<RunResult, 'name' | 'look' | 'seat' | 'ms' | 'dnf' | 'help' | 'bot'>;
const person = (r: Rider) => ({ name: r.name, look: r.look, number: r.seat + 1 });

/**
 * Who is honoured after a race (concept M17), null for nobody. Among several the three fastest, if somebody who
 * plays is one of them. Alone whoever has reached the time for a medal.
 */
export function raceHonour(track: TrackDef, discipline: Discipline, results: readonly Rider[]): Honour | null {
  const title = `${track.name} · ${DISCIPLINE_NAMES[discipline]}`;
  const ranked = results.filter((r) => !r.dnf && r.ms > 0).sort((a, b) => a.ms - b.ms);
  if (results.length === 1) {
    const medal = ranked[0] ? medalFor(track, discipline, ranked[0].ms, ranked[0].help) : null;
    return medal && { title, text: `${MEDAL_NAMES[medal]} für ${ranked[0].name}!`, medal, people: [person(ranked[0])] };
  }
  const best = ranked.slice(0, 3);
  if (!best.some((r) => !r.bot)) return null;
  return { title, text: `${best[0].name} gewinnt!`, medal: 3 as Medal, people: best.map(person) };
}

/** After the last race of the World Cup: the three best overall. */
export function cupHonour(discipline: Discipline, races: readonly (readonly Rider[])[]): Honour | null {
  const names = races[0] ?? [];
  const best = cupStandings(races).filter((r) => r.points > 0).slice(0, 3).map((r) => names[r.i]);
  if (!best.some((r) => !r.bot)) return null;
  return { title: `Weltcup · ${DISCIPLINE_NAMES[discipline]}`, text: names.length > 1 ? `${best[0].name} gewinnt den Weltcup!` : `${best[0].name} hat den Weltcup geschafft!`, medal: 3, people: best.map(person) };
}
