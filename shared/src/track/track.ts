import { clamp, type Vec3 } from '../math';
import type { BankKey, TrackDef, WidthKey } from '../trackSchema';
import { centripetalCatmullRom } from './spline';
import { valueNoise2 } from './noise';

/** Spacing of the resampled centre line in metres. */
export const TRACK_DS = 1;
/** length of the knoll behind a kicker's lip per metre of kicker height */
const KICK_KNOLL = 3;

/**
 * Shape of the terrain beside the piste (concept 4.1: deep snow, hills, forest, softly blended in).
 * Not part of the feel tuning: changing it changes the pistes, so it lives here with the geometry.
 */
export const TERRAIN = {
  /** distance of the safety nets from the piste edge (m); between edge and net lies deep snow */
  netGap: 6,
  netHeight: 1.6,
  /** soft berm right beside the edge: height (m) and width (m) */
  bermHeight: 1.1,
  bermWidth: 9,
  /** further out the terrain climbs with this grade */
  outerGrade: 0.14,
  /** hills: noise amplitude (m) reached `noiseRamp` metres beyond the edge */
  noiseAmp: 7,
  noiseRamp: 30,
  /** behind the start the mountain keeps climbing with this grade */
  startGrade: 0.35,
} as const;

/** Position on the piste: arc length s (m), lateral offset d (m, right positive), nearest sample index. */
export interface TrackLoc {
  s: number;
  d: number;
  /** distance beyond the start (< 0) or the end (> 0) along the end tangents, else 0 */
  beyond: number;
  i: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const smoothstep = (a: number, b: number, x: number) => smooth(clamp((x - a) / (b - a), 0, 1));

/** Piecewise interpolation of `at`-keyed values with smooth transitions between the keys. */
function keyed<T extends { at: number }>(keys: readonly T[], at: number, value: (k: T) => number, fallback: number) {
  if (!keys.length) return fallback;
  if (at <= keys[0].at) return value(keys[0]);
  for (let i = 1; i < keys.length; i++) {
    if (at <= keys[i].at) {
      const a = keys[i - 1], b = keys[i];
      const t = smooth((at - a.at) / Math.max(1e-9, b.at - a.at));
      return value(a) + (value(b) - value(a)) * t;
    }
  }
  return value(keys[keys.length - 1]);
}

/**
 * The geometry of a piste, built once from its TrackDef: the centre line resampled every metre with
 * horizontal tangents, width, banking and features, plus the height of the whole surrounding terrain.
 * Pure and deterministic: the simulation, the server and the renderer all use the same heights.
 */
export class Track {
  readonly length: number;
  /** samples every TRACK_DS metres (horizontal arc length) */
  readonly n: number;
  readonly cx: Float64Array;
  readonly cy: Float64Array;
  readonly cz: Float64Array;
  /** horizontal unit tangent (downhill direction) */
  readonly tx: Float64Array;
  readonly tz: Float64Array;
  readonly width: Float64Array;
  /** height added at the right edge (negative: the left edge is raised), from banking */
  readonly bankSlope: Float64Array;
  /** signed curvature (1/m), positive = turning left; smoothed */
  readonly curvature: Float64Array;
  /** jump ramps (kickers): ramp start, lip, end of the knoll behind it and height, in metres along the piste */
  readonly jumps: { start: number; lip: number; end: number; height: number }[] = [];
  /** height of the kickers on the piste (fades out beside it, so the forest stays untouched) */
  readonly kick: Float64Array;

  constructor(readonly def: TrackDef) {
    const dense = centripetalCatmullRom(def.spline, 64);
    // cumulative horizontal length of the dense polyline
    const acc = [0];
    for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][2] - dense[i - 1][2]));
    this.length = acc[acc.length - 1];
    this.n = Math.floor(this.length / TRACK_DS) + 1;
    const n = this.n;
    this.cx = new Float64Array(n);
    this.cy = new Float64Array(n);
    this.cz = new Float64Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = i * TRACK_DS;
      while (j < dense.length - 2 && acc[j + 1] < s) j++;
      const t = clamp((s - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]), 0, 1);
      const a = dense[j], b = dense[j + 1];
      this.cx[i] = a[0] + (b[0] - a[0]) * t;
      this.cy[i] = a[1] + (b[1] - a[1]) * t;
      this.cz[i] = a[2] + (b[2] - a[2]) * t;
    }
    this.tx = new Float64Array(n);
    this.tz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = this.cx[b] - this.cx[a], dz = this.cz[b] - this.cz[a];
      const l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
    }
    // curvature from the heading change, smoothed over ±10 m
    const raw = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) {
      const cross = this.tx[i - 1] * this.tz[i + 1] - this.tz[i - 1] * this.tx[i + 1];
      const dot = this.tx[i - 1] * this.tx[i + 1] + this.tz[i - 1] * this.tz[i + 1];
      // heading measured from −Z with positive = left: a left turn makes cross (x·z' − z·x') negative
      raw[i] = -Math.atan2(cross, dot) / (2 * TRACK_DS);
    }
    this.curvature = new Float64Array(n);
    const R = 10;
    for (let i = 0; i < n; i++) {
      let sum = 0, cnt = 0;
      for (let k = Math.max(0, i - R); k <= Math.min(n - 1, i + R); k++) {
        sum += raw[k];
        cnt++;
      }
      this.curvature[i] = sum / cnt;
    }
    this.width = new Float64Array(n);
    this.bankSlope = new Float64Array(n);
    const widths: readonly WidthKey[] = def.width;
    const banks: readonly BankKey[] = def.bank ?? [];
    for (let i = 0; i < n; i++) {
      const at = (i * TRACK_DS) / this.length;
      this.width[i] = keyed(widths, at, (k) => k.w, 30);
      const deg = keyed(banks, at, (k) => k.deg, 0);
      const k = this.curvature[i];
      // the outer edge is raised: in a left turn (k > 0) the right edge goes up
      const fade = Math.min(1, Math.abs(k) * 60);
      this.bankSlope[i] = Math.tan((deg * Math.PI) / 180) * Math.sign(k) * fade;
    }
    // the ramp down from the start house: steepest at the top, runs out into the piste
    const ramp = def.startRamp;
    if (ramp) for (let i = 0; i * TRACK_DS < ramp.length; i++) this.cy[i] += ramp.height * (1 - (i * TRACK_DS) / ramp.length) ** 2;
    // waves change the centre height
    for (const f of def.features ?? []) {
      if (f.type !== 'waves') continue;
      const s0 = f.from * this.length, s1 = f.to * this.length;
      const len = f.length ?? 18;
      for (let i = 0; i < n; i++) {
        const s = i * TRACK_DS;
        if (s <= s0 || s >= s1) continue;
        const env = smoothstep(s0, s0 + len, s) * smoothstep(s1, s1 - len, s);
        this.cy[i] += f.amp * env * Math.sin(((s - s0) / len) * 2 * Math.PI);
      }
    }
    // kickers: a ramp that gets steeper towards the lip, behind it a steep knoll back down to the slope
    // (the skier leaves the lip anyway, see lipCrossed)
    this.kick = new Float64Array(n);
    for (const f of def.features ?? []) {
      if (f.type !== 'jump') continue;
      // the lip sits on a sample
      const lip = Math.round((f.at * this.length) / TRACK_DS) * TRACK_DS, start = lip - f.length;
      const end = lip + Math.max(2, f.height * KICK_KNOLL);
      this.jumps.push({ start, lip, end, height: f.height });
      for (let i = 0; i < n; i++) {
        const s = i * TRACK_DS;
        if (s > start && s <= lip) this.kick[i] += f.height * ((s - start) / f.length) ** 2;
        else if (s > lip && s < end) this.kick[i] += f.height * smoothstep(end, lip, s);
      }
    }
  }

  /**
   * Did a skier leave a kicker's lip between two positions? The edge lies half a normal step before the
   * lip, where the ground starts to fall away.
   */
  lipCrossed(from: number, to: number) {
    return this.jumps.some((j) => from < j.lip - 0.5 && to >= j.lip - 0.5 && to < j.lip + 2);
  }

  /** Is the lip of a kicker between s and s + dist? */
  lipAhead(s: number, dist: number) {
    return this.jumps.some((j) => j.lip >= s - 0.5 && j.lip <= s + dist);
  }

  /** Is s on a kicker (ramp or knoll), or this far behind it? */
  inJump(s: number, after = 4) {
    return this.jumps.some((j) => s >= j.start - 1 && s <= j.end + after);
  }

  private idx(s: number) {
    return clamp(Math.round(s / TRACK_DS), 0, this.n - 1);
  }

  /** Interpolated centre line point at arc length s (clamped to the piste). */
  center(s: number): Vec3 {
    const f = clamp(s / TRACK_DS, 0, this.n - 1);
    const i = Math.min(this.n - 2, Math.floor(f));
    const t = f - i;
    return {
      x: this.cx[i] + (this.cx[i + 1] - this.cx[i]) * t,
      y: this.cy[i] + (this.cy[i + 1] - this.cy[i]) * t,
      z: this.cz[i] + (this.cz[i + 1] - this.cz[i]) * t,
    };
  }

  /** Horizontal unit tangent at s. */
  tangent(s: number) {
    const i = this.idx(s);
    return { x: this.tx[i], z: this.tz[i] };
  }

  /** Width of the groomed piste at s. */
  widthAt(s: number) {
    const f = clamp(s / TRACK_DS, 0, this.n - 1);
    const i = Math.min(this.n - 2, Math.floor(f));
    return this.width[i] + (this.width[i + 1] - this.width[i]) * (f - i);
  }

  /** World point at arc length s and lateral offset d (right positive), on the surface. */
  pointAt(s: number, d: number): Vec3 {
    const c = this.center(s);
    const t = this.tangent(s);
    const x = c.x - t.z * d, z = c.z + t.x * d;
    return { x, y: this.surfaceY(s, d, x, z), z };
  }

  /**
   * Nearest centre line position of a world point. `hint` (a sample index from the last query) makes
   * this a short local search; without it the whole line is scanned coarsely first.
   */
  locate(x: number, z: number, hint = -1): TrackLoc {
    const n = this.n;
    const d2 = (i: number) => (this.cx[i] - x) ** 2 + (this.cz[i] - z) ** 2;
    let i: number;
    if (hint < 0 || hint >= n) {
      i = 0;
      let best = Infinity;
      for (let k = 0; k < n; k += 4) {
        const v = d2(k);
        if (v < best) {
          best = v;
          i = k;
        }
      }
    } else i = hint;
    // hill climbing with shrinking steps
    let cur = d2(i);
    for (let step = 16; step >= 1; step >>= 1) {
      for (;;) {
        const a = i - step >= 0 ? d2(i - step) : Infinity;
        const b = i + step < n ? d2(i + step) : Infinity;
        if (a < cur && a <= b) {
          i -= step;
          cur = a;
        } else if (b < cur) {
          i += step;
          cur = b;
        } else break;
      }
    }
    // project onto the neighbouring segment
    let s = i * TRACK_DS;
    const tx = this.tx[i], tz = this.tz[i];
    const along = (x - this.cx[i]) * tx + (z - this.cz[i]) * tz;
    let beyond = 0;
    if (i === 0 && along < 0) beyond = along;
    else if (i === n - 1 && along > 0) beyond = along;
    else s = clamp(s + clamp(along, -TRACK_DS, TRACK_DS), 0, (n - 1) * TRACK_DS);
    const c = this.center(s);
    const t = this.tangent(s);
    const d = (x - c.x) * -t.z + (z - c.z) * t.x;
    return { s, d, beyond, i };
  }

  /** Height of the surface at piste coordinates (s, d); x, z is the same point in the world (for the noise). */
  surfaceY(s: number, d: number, x: number, z: number, beyond = 0) {
    const f = clamp(s / TRACK_DS, 0, this.n - 1);
    const i = Math.min(this.n - 2, Math.floor(f));
    const t = f - i;
    const lerp = (a: Float64Array) => a[i] + (a[i + 1] - a[i]) * t;
    const half = lerp(this.width) / 2;
    let y = lerp(this.cy) + clamp(d, -half, half) * lerp(this.bankSlope);
    const e = Math.abs(d) - half;
    const k = lerp(this.kick);
    if (k) y += k * (e > 0 ? smoothstep(TERRAIN.bermWidth, 0, e) : 1);
    if (e > 0) {
      y += TERRAIN.bermHeight * smoothstep(0, TERRAIN.bermWidth, e) + TERRAIN.outerGrade * Math.max(0, e - TERRAIN.bermWidth);
      y += valueNoise2(this.def.seed, x, z) * TERRAIN.noiseAmp * smoothstep(TERRAIN.bermWidth * 0.5, TERRAIN.noiseRamp, e);
    }
    if (beyond < 0) y += -beyond * TERRAIN.startGrade;
    return y;
  }

  /** Terrain height at a world point; returns the location too, so callers can reuse it as a hint. */
  heightAt(x: number, z: number, hint = -1): { y: number; loc: TrackLoc } {
    const loc = this.locate(x, z, hint);
    return { y: this.surfaceY(loc.s, loc.d, x, z, loc.beyond), loc };
  }

  /** Surface normal at a world point (finite differences, 0.5 m). */
  normalAt(x: number, z: number, hint = -1): Vec3 {
    const h = 0.5;
    const yx0 = this.heightAt(x - h, z, hint).y, yx1 = this.heightAt(x + h, z, hint).y;
    const yz0 = this.heightAt(x, z - h, hint).y, yz1 = this.heightAt(x, z + h, hint).y;
    const nx = -(yx1 - yx0) / (2 * h), nz = -(yz1 - yz0) / (2 * h);
    const l = Math.hypot(nx, 1, nz);
    return { x: nx / l, y: 1 / l, z: nz / l };
  }

  /** Half width at s plus the gap to the safety net: the furthest a skier can get from the centre line. */
  netOffset(s: number) {
    return this.widthAt(s) / 2 + TERRAIN.netGap;
  }

  /** Bounding box of the centre line (for the terrain mesh). */
  bounds() {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < this.n; i++) {
      x0 = Math.min(x0, this.cx[i]);
      x1 = Math.max(x1, this.cx[i]);
      z0 = Math.min(z0, this.cz[i]);
      z1 = Math.max(z1, this.cz[i]);
      y0 = Math.min(y0, this.cy[i]);
      y1 = Math.max(y1, this.cy[i]);
    }
    return { x0, x1, z0, z1, y0, y1 };
  }
}

/** Built tracks are cached: the geometry is immutable and used by the simulation and the renderer. */
const cache = new WeakMap<TrackDef, Track>();
export function buildTrack(def: TrackDef) {
  let t = cache.get(def);
  if (!t) {
    t = new Track(def);
    cache.set(def, t);
  }
  return t;
}
