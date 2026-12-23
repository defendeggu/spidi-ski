/**
 * Compact text form of an input sequence (concept 7.3): run-length coded packed inputs as base64. The
 * same format carries the inputs of a network race and whole replays. Decoding never trusts its source.
 */

/** Longest replay: the longest race (10 min at 60 Hz). */
export const MAX_REPLAY_TICKS = 36_000;
/** a run: length (1 byte) and one packed input (4 bytes) */
const RUN = 5;
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const CODE = new Map([...ABC].map((c, i) => [c, i]));

function toBase64(b: readonly number[]) {
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const v = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += ABC[v >> 18] + ABC[(v >> 12) & 63] + (i + 1 < b.length ? ABC[(v >> 6) & 63] : '') + (i + 2 < b.length ? ABC[v & 63] : '');
  }
  return out;
}

function fromBase64(s: string): number[] | null {
  const out: number[] = [];
  let v = 0, bits = 0;
  for (const c of s) {
    const x = CODE.get(c);
    if (x === undefined) return null;
    v = ((v << 6) | x) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((v >> bits) & 255);
    }
  }
  return out;
}

export function encodeInputs(log: readonly number[]) {
  const b: number[] = [];
  for (let i = 0; i < log.length; ) {
    let n = 1;
    while (n < 255 && i + n < log.length && log[i + n] === log[i]) n++;
    const p = log[i];
    b.push(n, p & 255, (p >>> 8) & 255, (p >>> 16) & 255, p >>> 24);
    i += n;
  }
  return toBase64(b);
}

/** The packed inputs, or null for anything that is not a valid sequence of at most `max` ticks. */
export function decodeInputs(s: unknown, max = MAX_REPLAY_TICKS): number[] | null {
  // worst case: every tick its own run
  if (typeof s !== 'string' || s.length > Math.ceil((max * RUN * 4) / 3) + 4) return null;
  const b = fromBase64(s);
  if (!b || b.length % RUN) return null;
  const out: number[] = [];
  for (let i = 0; i < b.length; i += RUN) {
    if (!b[i] || out.length + b[i] > max) return null;
    const p = (b[i + 1] | (b[i + 2] << 8) | (b[i + 3] << 16) | (b[i + 4] << 24)) >>> 0;
    for (let k = 0; k < b[i]; k++) out.push(p);
  }
  return out;
}
