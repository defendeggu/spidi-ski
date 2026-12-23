import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { BOARD_SIZE, publicName, roundJump, trackById, type JumpEntry } from '@spidi-ski/shared';
import { JsonFile } from './jsonFile';

function parseEntry(v: unknown): JumpEntry | null {
  const e = v as JumpEntry | null;
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !(typeof e.m === 'number' && e.m > 0) || typeof e.trackId !== 'string' || !trackById(e.trackId)) return null;
  return { id: e.id.slice(0, 40), name: publicName(e.name), trackId: e.trackId, m: roundJump(e.m), date: String(e.date ?? '').slice(0, 10), online: e.online === true };
}

/** Permanent list of the longest landed jumps: the best one per name on every piste, BOARD_SIZE of them. */
export class JumpBoard {
  private readonly file: JsonFile<{ version: 1; entries: JumpEntry[] }>;

  constructor(dataDir: string) {
    this.file = new JsonFile(join(dataDir, 'jumps.json'), (raw) => {
      const list = (raw as { entries?: unknown } | null)?.entries;
      return { version: 1, entries: Array.isArray(list) ? list.map(parseEntry).filter((e) => e !== null) : [] };
    });
  }

  /** Entries of a piste, longest first; the earlier one leads a tie. */
  top(trackId: string) {
    return this.file.value.entries.filter((e) => e.trackId === trackId).sort((a, b) => b.m - a.m);
  }

  /** Enters a jump the server has measured itself. */
  add(jump: Pick<JumpEntry, 'name' | 'trackId' | 'm' | 'online'>): { m: number; rank: number } {
    const m = roundJump(jump.m);
    const board = this.top(jump.trackId);
    const old = board.find((e) => e.name.toLowerCase() === jump.name.toLowerCase());
    if (old && old.m >= m) return { m, rank: 0 };
    const entry: JumpEntry = { ...jump, m, id: randomUUID(), date: new Date().toISOString().slice(0, 10) };
    const next = [...board.filter((e) => e !== old), entry].sort((a, b) => b.m - a.m).slice(0, BOARD_SIZE);
    const rank = next.indexOf(entry) + 1;
    if (!rank) return { m, rank };
    this.file.value.entries = [...this.file.value.entries.filter((e) => e.trackId !== jump.trackId), ...next];
    this.file.save();
    return { m, rank };
  }

  flush() {
    this.file.flush();
  }
}
