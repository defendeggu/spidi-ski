import { underLift, type Course, type Track } from '@spidi-ski/shared';
import { inFinishArea, STAND_DEPTH } from './finishArea';
import { PAD_RADIUS, type Pad } from './heliPad';
import { smooth } from './landscapeShape';

/** distance of the masts along the piste, how far behind the net they stand, their height (m) */
const STEP = 45;
const BEHIND = 2.4;
export const MAST = 11;
/** first mast (m from the start): clear of the start house */
const FROM = 45;
/** light along the piste: how far a lamp reaches, share of the light between two lamps */
const REACH = 19;
const BETWEEN = 0.46;
/** the light fades out behind the nets over this distance (m) */
const FADE = 17;
/** what the moon leaves of the light far away from the lamps */
const MOON = 0.045;
/** beside the finish the grandstands are lit, too (m); the light widens over this distance before it */
const STADIUM = 18;
const WIDEN = 40;

export interface Lamp {
  x: number;
  y: number;
  z: number;
  s: number;
  side: number;
}

/** Masts of the floodlight: in turn left and right behind the nets, not where something else stands. */
export function floodLamps(t: Track, course: Course, pad: Pad): Lamp[] {
  const lamps: Lamp[] = [];
  for (let k = 0; FROM + k * STEP < course.finishS; k++) {
    const s = FROM + k * STEP;
    if (t.atLandmark(s, 25)) continue;
    // beside the finish behind the grandstands
    const behind = inFinishArea(course, s) ? STAND_DEPTH + 1 : BEHIND;
    const first = k % 2 ? 1 : -1;
    for (const side of [first, -first]) {
      const c = t.center(s), tg = t.tangent(s), d = side * (t.netOffset(s) + behind);
      const x = c.x - tg.z * d, z = c.z + tg.x * d, own = t.locate(x, z);
      // a bend may bring another part of the piste close
      if (Math.abs(own.d) < t.netOffset(own.s) + BEHIND - 1 || Math.hypot(x - pad.x, z - pad.z) < PAD_RADIUS + 4) continue;
      if (t.def.geo?.lift && underLift(t.def.geo.lift, x, z, 5)) continue;
      if ((t.def.geo?.houses ?? []).some(([hx, hz, l, b]) => Math.hypot(x - hx, z - hz) < Math.hypot(l, b) / 2 + 2)) continue;
      if ((t.def.walls ?? []).some((w) => w.side === side && Math.abs(s - w.at * t.length) < w.length / 2 + 3)) continue;
      lamps.push({ x, y: t.heightAt(x, z).y, z, s, side });
      break;
    }
  }
  return lamps;
}

/**
 * Light of the lamps on the snow, 0..1, `d` metres beside the centre line and `beyond` metres behind its end.
 * It is painted into the colours of the snow and the trees: dozens of real lamps would cost far too much.
 */
export function floodLight(t: Track, course: Course, s: number, d: number, beyond = 0) {
  const finish = beyond > 0 ? 1 : smooth((s - course.finishS + WIDEN + STAND_DEPTH) / WIDEN);
  const out = Math.max(0, Math.hypot(d, beyond > 0 ? Math.max(0, beyond - t.runout.centre) : 0) - t.netOffset(s) - finish * STADIUM);
  const off = Math.abs(((((s - FROM) % STEP) + STEP * 1.5) % STEP) - STEP / 2);
  const lamp = BETWEEN + (1 - BETWEEN) * Math.exp(-((off / REACH) ** 2) * 1.6);
  const pool = lamp + (1 - lamp) * Math.max(finish, smooth(1 - s / FROM));
  return MOON + (1 - MOON) * pool * Math.exp(-((out / FADE) ** 2));
}
