import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { BOARD_SIZE, PHYSICS, publicName, type ParkEntry, type SubmitResult } from '@spidi-ski/shared';
import { JsonFile } from './jsonFile';

const trickName = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 60) : '–');

function parseEntry(v: unknown): ParkEntry | null {
  const e = v as ParkEntry | null;
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !(typeof e.points === 'number' && Number.isFinite(e.points) && e.points > 0)) return null;
  return { id: e.id.slice(0, 40), name: publicName(e.name), points: Math.round(e.points), trick: trickName(e.trick), date: String(e.date ?? '').slice(0, 10), online: e.online === true, physics: Number(e.physics) || 0 };
}

/** Permanent list of the fun park (concept M21): the best run per name, BOARD_SIZE of them. */
export class ParkBoard {
  private readonly file: JsonFile<{ version: 1; entries: ParkEntry[] }>;

  constructor(dataDir: string) {
    this.file = new JsonFile(join(dataDir, 'park.json'), (raw) => {
      const list = (raw as { entries?: unknown } | null)?.entries;
      return { version: 1, entries: Array.isArray(list) ? list.map(parseEntry).filter((e) => e !== null) : [] };
    });
  }

  /** Most points first; the earlier one leads a tie. */
  top() {
    return [...this.file.value.entries].sort((a, b) => b.points - a.points);
  }

  /** Enters a run whose points the server has worked out itself. */
  add(run: { name: string; points: number; trick?: string; online: boolean }): SubmitResult {
    const none = (error: string): SubmitResult => ({ rank: 0, id: '', error });
    if (!(run.points > 0)) return none('Keine Punkte');
    const board = this.top();
    const old = board.find((e) => e.name.toLowerCase() === run.name.toLowerCase());
    if (old && old.points >= run.points) return none(`Dein bester Lauf bleibt auf Platz ${board.indexOf(old) + 1}`);
    const entry: ParkEntry = { ...run, trick: trickName(run.trick), id: randomUUID(), date: new Date().toISOString().slice(0, 10), physics: PHYSICS };
    const next = [...board.filter((e) => e !== old), entry].sort((a, b) => b.points - a.points).slice(0, BOARD_SIZE);
    const rank = next.indexOf(entry) + 1;
    if (!rank) return none(`Nicht unter den besten ${BOARD_SIZE}`);
    this.file.value.entries = next;
    this.file.save();
    return { rank, id: entry.id };
  }

  flush() {
    this.file.flush();
  }
}
