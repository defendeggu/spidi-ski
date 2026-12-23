import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Changes are written at most this often (ms), so a burst does not block running races. */
const SAVE_DELAY = 2000;

/** Small data kept in memory and in a JSON file (written atomically via a temp file). */
export class JsonFile<T> {
  private timer: NodeJS.Timeout | null = null;
  private failed = false;
  value: T;

  constructor(
    private readonly file: string,
    /** reads the stored value; anything broken in it has to be left out */
    parse: (raw: unknown) => T,
  ) {
    let raw: unknown = null;
    if (existsSync(file)) {
      try {
        raw = JSON.parse(readFileSync(file, 'utf8'));
      } catch (e) {
        // keep the unreadable file: the next write must not destroy what may be repaired by hand
        console.error(`[daten] ${file} ist beschädigt und wird als .defekt aufgehoben:`, e);
        try {
          renameSync(file, `${file}.defekt`);
        } catch {
          /* read-only: nothing gets overwritten either */
        }
      }
    }
    this.value = parse(raw);
  }

  /** The value has changed. */
  save() {
    this.timer ??= setTimeout(() => this.flush(), SAVE_DELAY).unref();
  }

  /** Writes pending changes now. */
  flush() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify(this.value));
      renameSync(`${this.file}.tmp`, this.file);
      this.failed = false;
    } catch (e) {
      if (!this.failed) console.error(`[daten] ${this.file} kann NICHT gespeichert werden. Schreibrechte prüfen.`, e);
      this.failed = true;
    }
  }
}
