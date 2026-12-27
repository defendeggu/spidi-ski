import { angleDiff, clamp, lerp } from '../math';
import type { NetSkier } from '../protocol';

/** Shown this many ticks behind the newest state, so there is nearly always a next one to move to (~110 ms). */
export const INTERP_TICKS = 6;
/** without news a skier glides on for at most this many ticks */
const MAX_EXTRAPOLATE = 12;
/** … and is moved ahead by at most this many ticks to where he is by now */
const MAX_AHEAD = 30;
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

  /**
   * Where the skier is at a local race tick: the smooth state of a moment ago, moved on with its speed. A
   * tenth of a second in a straight line is some centimetres off, without it he would be metres behind.
   */
  present(localTick: number): NetSkier | null {
    const n = this.sample(localTick), newest = this.latest;
    if (!n || !newest) return null;
    const to = newest.out ? Math.min(localTick, newest.tick) : localTick;
    const dt = clamp(to - this.shown, 0, MAX_AHEAD) / 60;
    const along = Math.hypot(n.vx, n.vz) * dt;
    return { ...n, x: n.x + n.vx * dt, y: n.y + n.vy * dt, z: n.z + n.vz * dt, s: n.s + along };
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
      yaw: a.yaw + angleDiff(a.yaw, c.yaw) * u,
      flip: a.flip + angleDiff(a.flip, c.flip) * u,
    };
  }
}
