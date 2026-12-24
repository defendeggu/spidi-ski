import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOARD_SIZE, GHOSTS_KEPT, isLane, parseHits, PHYSICS, publicName, timesSince, trackById,
  type BoardEntry, type Discipline, type Replay, type SubmitResult,
} from '@spidi-ski/shared';
import { JsonFile } from './jsonFile';

/** A ride whose time the server has worked out itself. */
export interface VerifiedRun {
  name: string;
  trackId: string;
  discipline: Discipline;
  ms: number;
  splits: number[];
  missed: number;
  online: boolean;
  replay: Replay;
}

const ID = /^[0-9a-f-]{36}$/;

function parseEntry(v: unknown): BoardEntry | null {
  const e = v as BoardEntry | null;
  if (!e || typeof e !== 'object' || !ID.test(String(e.id)) || !(typeof e.ms === 'number' && e.ms > 0)) return null;
  if (typeof e.trackId !== 'string' || !trackById(e.trackId)?.disciplines.includes(e.discipline)) return null;
  return {
    id: e.id, name: publicName(e.name), trackId: e.trackId, discipline: e.discipline, ms: e.ms,
    splits: Array.isArray(e.splits) ? e.splits.filter((s) => typeof s === 'number') : [], missed: Number(e.missed) || 0,
    date: String(e.date ?? '').slice(0, 10), online: e.online === true, physics: Number(e.physics) || 0,
    // replays from other physics would not end up where they did
    ghost: e.ghost === true && e.physics === PHYSICS,
  };
}

/**
 * Permanent leaderboard (concept 6.3): the best ride per name on every course, the best BOARD_SIZE of
 * them. The replays of the first GHOSTS_KEPT lie as single files beside it.
 */
export class Leaderboard {
  private readonly file: JsonFile<{ version: 1; entries: BoardEntry[] }>;
  private readonly dir: string;

  constructor(dataDir: string) {
    this.dir = join(dataDir, 'replays');
    this.file = new JsonFile(join(dataDir, 'leaderboard.json'), (raw) => {
      const list = (raw as { entries?: unknown } | null)?.entries;
      return { version: 1, entries: Array.isArray(list) ? list.map(parseEntry).filter((e) => e !== null) : [] };
    });
  }

  /** Entries of a course, fastest first. Those from before it was set anew stay in the file, but do not count. */
  top(trackId: string, discipline: Discipline) {
    return this.file.value.entries.filter((e) => e.trackId === trackId && e.discipline === discipline && e.physics >= timesSince(trackId, discipline)).sort((a, b) => a.ms - b.ms || a.date.localeCompare(b.date));
  }

  add(run: VerifiedRun): SubmitResult {
    const { replay, ...rest } = run;
    const same = (e: BoardEntry) => e.name.toLowerCase() === run.name.toLowerCase();
    const board = this.top(run.trackId, run.discipline);
    const old = board.find(same);
    if (old && old.ms <= run.ms) return { rank: 0, id: '', error: `Deine Bestzeit bleibt auf Platz ${board.indexOf(old) + 1}` };
    const entry: BoardEntry = { ...rest, id: randomUUID(), date: new Date().toISOString().slice(0, 10), physics: PHYSICS, ghost: false };
    const next = [...board.filter((e) => e !== old), entry].sort((a, b) => a.ms - b.ms);
    const rank = next.indexOf(entry) + 1;
    if (rank > BOARD_SIZE) return { rank: 0, id: '', error: `Nicht unter den besten ${BOARD_SIZE}` };
    if (rank <= GHOSTS_KEPT) entry.ghost = this.write(entry.id, replay);
    const kept = next.slice(0, BOARD_SIZE);
    for (const e of [...board, ...next]) {
      const place = kept.indexOf(e);
      if (e.ghost && (place < 0 || place >= GHOSTS_KEPT)) {
        e.ghost = false;
        rmSync(join(this.dir, `${e.id}.json`), { force: true });
      }
    }
    const others = this.file.value.entries.filter((e) => !board.includes(e));
    this.file.value.entries = [...others, ...kept];
    this.file.save();
    return { rank, id: entry.id };
  }

  private write(id: string, replay: Replay) {
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(join(this.dir, `${id}.json`), JSON.stringify(replay));
      return true;
    } catch (e) {
      console.error('[rangliste] Ghost kann nicht gespeichert werden:', e);
      return false;
    }
  }

  /** Entry with its replay, null if there is none. */
  ghost(id: string): (BoardEntry & Replay) | null {
    const entry = this.file.value.entries.find((e) => e.id === id && e.ghost);
    if (!entry) return null;
    try {
      const r = JSON.parse(readFileSync(join(this.dir, `${entry.id}.json`), 'utf8')) as Replay;
      return isLane(r.lane) && typeof r.inputs === 'string' ? { ...entry, lane: r.lane, inputs: r.inputs, hits: parseHits(r.hits) } : null;
    } catch {
      return null;
    }
  }

  flush() {
    this.file.flush();
  }
}
