import { angleDiff, clamp, lerp } from '../math';
import type { NetSkier } from '../protocol';

/** Shown this many ticks behind the newest state, so there is nearly always a next one to move to (~110 ms). */
export const INTERP_TICKS = 6;
/** without news a skier glides on for at most this many ticks */
const MAX_EXTRAPOLATE = 12;
/** the measured delay shrinks this slowly (ticks per state), it grows at once */
const LAG_DECAY = 0.05;

/**
 * Skier of another device (concept 6.2): keeps the last states from the server and gives the one for the
 * moment shown, a little in the past. The delay adapts to the connection of that player.
 */
export class RemoteSkier {
  private buf: NetSkier[] = [];
  private lag = 0;
  private shown = 0;

  push(n: NetSkier, localTick: number) {
    const last = this.buf[this.buf.length - 1];
    if (last && n.tick <= last.tick) return;
    this.buf.push(n);
    if (this.buf.length > 40) this.buf.shift();
    const lag = Math.max(0, localTick - n.tick);
    this.lag = last ? Math.max(lag, this.lag - LAG_DECAY) : lag;
  }

  get latest(): NetSkier | null {
    return this.buf[this.buf.length - 1] ?? null;
  }

  /** delay behind the own skiers in ticks (debug overlay) */
  get delay() {
    return this.lag + INTERP_TICKS;
  }

  /** The state to show at a (fractional) local race tick; never runs backwards. */
  sample(localTick: number): NetSkier | null {
    const b = this.buf;
    if (!b.length) return null;
    const newest = b[b.length - 1];
    const t = Math.min(newest.tick + MAX_EXTRAPOLATE, Math.max(this.shown, localTick - this.delay));
    this.shown = t;
    if (t <= b[0].tick) return b[0];
    if (t >= newest.tick) {
      const dt = newest.out ? 0 : (t - newest.tick) / 60;
      return { ...newest, x: newest.x + newest.vx * dt, y: newest.y + newest.vy * dt, z: newest.z + newest.vz * dt };
    }
    let i = b.length - 1;
    while (b[i - 1].tick > t) i--;
    const a = b[i - 1], c = b[i];
    const u = clamp((t - a.tick) / (c.tick - a.tick), 0, 1);
    const mix = (k: 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 's' | 'd' | 'tuck' | 'brake' | 'lean' | 'slip' | 'crash') => lerp(a[k], c[k], u);
    return {
      ...a,
      x: mix('x'), y: mix('y'), z: mix('z'), vx: mix('vx'), vy: mix('vy'), vz: mix('vz'), s: mix('s'), d: mix('d'),
      tuck: mix('tuck'), brake: mix('brake'), lean: mix('lean'), slip: mix('slip'),
      // a fall that starts or ends between two states does not blend
      crash: a.crash > 0 && c.crash > 0 ? mix('crash') : a.crash,
      heading: a.heading + angleDiff(a.heading, c.heading) * u,
    };
  }
}
