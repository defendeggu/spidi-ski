import type { Track } from './track';
import { TERRAIN } from './track';
import { rng, valueNoise2 } from './noise';
import type { WoodMap } from '../trackSchema';

export interface DecorItem {
  kind: 'tree' | 'rock';
  /** tree: a larch instead of a spruce */
  larch?: boolean;
  x: number;
  y: number;
  z: number;
  /** size factor */
  scale: number;
  /** rotation about the vertical axis (radians) */
  rot: number;
  /** collision radius in metres (trees: the trunk area; used for crashes from milestone M2) */
  radius: number;
}

/** Trees and rocks keep at least this distance beyond the safety nets. */
const CLEARANCE = 3;
/** no trees this close to a bridge or an underpass, along the piste */
const LANDMARK_ROOM = 8;
/** real pistes: share of lone trees outside the forest of the map; share of larches where they grow */
const LONE = 0.012, LARCHES = 0.65;
/** trees keep this far from a wall and from a house (m) */
const WALL_ROOM = 5, HOUSE_ROOM = 4;
/** lane of a chair lift: no trees this close to the rope (m) */
const LIFT_ROOM = 6;
/** furthest lateral distance of decoration beyond the piste edge */
const REACH = 110;

/** Is there forest on the map at this place? */
export function inWoods(w: WoodMap, x: number, z: number) {
  const i = Math.floor((x - w.x0) / w.cell), digit = w.rows[Math.floor((z - w.z0) / w.cell)]?.[i >> 2];
  return i >= 0 && !!digit && ((parseInt(digit, 16) >> (3 - (i & 3))) & 1) === 1;
}

/** Is this place in the lane of the chair lift? */
export function underLift(lift: readonly (readonly [number, number])[], x: number, z: number, room: number) {
  return lift.slice(1).some(([bx, bz], i) => {
    const [ax, az] = lift[i], dx = bx - ax, dz = bz - az, u = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(ax + dx * u - x, az + dz * u - z) < room;
  });
}

/**
 * Deterministic placement of trees and rocks beside the piste (concept 4.1, step 3). Lives in shared/
 * because crashes into trees (M2) need the same positions on every client and on the server.
 */
export function placeDecor(track: Track): DecorItem[] {
  const { forest, rocks, larches, groves } = track.def.decor, { woods, houses, lift } = track.def.geo ?? {};
  const rand = rng(track.def.seed * 7919 + 13);
  const out: DecorItem[] = [];
  const grove = (at: number, side: number, e: number) => groves?.some((g) => g.side === side && at >= g.from && at <= g.to && e < TERRAIN.netGap + g.depth);
  const step = 3;
  for (let s = 0; s <= track.length; s += step) {
    for (const side of [-1, 1]) {
      const tries = woods ? 6 : 4;
      for (let k = 0; k < tries; k++) {
        const r = rand(), r2 = rand(), r3 = rand(), r4 = rand();
        const kind: DecorItem['kind'] = r4 < rocks * 0.18 ? 'rock' : 'tree';
        const density = kind === 'rock' ? 1 : forest;
        // more trees close to the piste, thinning out further away
        const e = TERRAIN.netGap + CLEARANCE + Math.pow(r, 1.6) * REACH;
        const half = track.widthAt(s) / 2;
        const p = track.pointAt(s + (r2 - 0.5) * step, side * (half + e));
        // clearings: forest noise
        const cluster = 0.5 + 0.5 * valueNoise2(track.def.seed + 7, p.x * 1.7, p.z * 1.7);
        const share = woods && kind === 'tree' ? (inWoods(woods, p.x, p.z) || grove(s / track.length, side, e) ? 1 : LONE) : 0.25 + 0.95 * cluster;
        if (r3 > density * share) continue;
        // keep away from other parts of the piste (curves, hairpins)
        const loc = track.locate(p.x, p.z);
        if (track.atLandmark(loc.s, LANDMARK_ROOM)) continue;
        if (track.def.walls?.some((w) => w.side === Math.sign(loc.d) && Math.abs(loc.s - w.at * track.length) < w.length / 2 + WALL_ROOM && Math.abs(loc.d) < track.netOffset(loc.s) + WALL_ROOM)) continue;
        if (lift && underLift(lift, p.x, p.z, LIFT_ROOM)) continue;
        if (houses?.some(([x, z, l, b]) => Math.hypot(p.x - x, p.z - z) < Math.hypot(l, b) / 2 + HOUSE_ROOM)) continue;
        if (Math.abs(loc.d) < track.widthAt(loc.s) / 2 + TERRAIN.netGap + CLEARANCE && loc.beyond === 0) continue;
        const scale = kind === 'tree' ? 0.75 + rand() * 0.7 : 0.6 + rand() * 1.4;
        const larch = kind === 'tree' && !!larches?.some(([a, b]) => loc.s >= a * track.length && loc.s <= b * track.length) && (r4 * 97) % 1 < LARCHES;
        out.push({ kind, ...(larch ? { larch } : {}), x: p.x, y: track.heightAt(p.x, p.z, loc.i).y, z: p.z, scale, rot: rand() * Math.PI * 2, radius: kind === 'tree' ? 0.6 * scale : 1.1 * scale });
      }
    }
  }
  return out;
}
