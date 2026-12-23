import { crash, EV, type SkierState } from './skier';
import type { Track } from '../track/track';
import type { Tuning } from './tuning';

/**
 * Contacts between skiers: a light touch bounces both off, a hard one makes both fall. A contact is
 * worked out once, from the states of both after the same tick, and gives each skier a `Hit` of whole
 * numbers. Whoever rides a skier alone (replay, ghost, network) applies the same hits and gets the same ride.
 */

/** What a contact needs to know about a skier. */
export interface Body {
  s: number;
  d: number;
  y: number;
  vx: number;
  vz: number;
  /** can be hit: racing, not fallen, not just back on the skis */
  solid: boolean;
}

/** Race tick after which it applies, velocity x and z (cm/s), way x and z (mm), turn (1/1000 rad), 1 = fall. */
export type Hit = [tick: number, vx: number, vz: number, x: number, z: number, turn: number, fall: number];

/** most hits kept in a replay; far more than any real ride has */
export const MAX_HITS = 5000;

export const bodyOf = (sk: SkierState, racing: boolean): Body => ({
  s: sk.s, d: sk.d, y: sk.pos.y, vx: sk.vel.x, vz: sk.vel.z, solid: racing && sk.crashTicks === 0 && sk.graceTicks === 0,
});

/** The hits of two skiers after race tick `tick`, null if they do not touch. */
export function contact(a: Body, b: Body, tick: number, track: Track, t: Tuning): [Hit, Hit] | null {
  if (!a.solid || !b.solid || Math.abs(a.y - b.y) > t.bumpHeight) return null;
  const ds = a.s - b.s, dd = a.d - b.d;
  // an ellipse: skis are longer than wide
  const u = ds / t.bumpLength, w = dd / t.bumpWidth, q = Math.hypot(u, w);
  if (q >= 1) return null;
  const tg = track.tangent((a.s + b.s) / 2);
  // direction from b to a: along the piste and to the right; exactly on top of each other: aside
  let ns = u / t.bumpLength, nd = w / t.bumpWidth;
  const l = Math.hypot(ns, nd);
  if (l < 1e-6) [ns, nd] = [0, 1];
  else [ns, nd] = [ns / l, nd / l];
  const nx = tg.x * ns - tg.z * nd, nz = tg.z * ns + tg.x * nd;
  const closing = -((a.vx - b.vx) * nx + (a.vz - b.vz) * nz);
  const fall = closing > t.bumpCrashSpeed;
  // equal weights: each takes half; never slower apart than bumpPush
  const kick = Math.max(0, (closing + Math.max(t.bumpPush, closing * t.bumpBounce)) / 2);
  // half of the way out of each other, in the direction of the push
  const reach = 1 / Math.hypot(ns / t.bumpLength, nd / t.bumpWidth);
  const way = (reach * (1 - q)) / 2;
  const turn = -nd * t.bumpTurn * Math.min(1, Math.max(0.5, closing / t.bumpCrashSpeed));
  const hit = (k: number): Hit => [
    tick, Math.round(nx * kick * k * 100), Math.round(nz * kick * k * 100), Math.round(nx * way * k * 1000), Math.round(nz * way * k * 1000), Math.round(turn * k * 1000), fall ? 1 : 0,
  ];
  return [hit(1), hit(-1)];
}

/** Applies a hit; with the falls switched off (help) even a hard one only bounces. */
export function applyHit(sk: SkierState, h: Hit, track: Track, t: Tuning, dt: number) {
  sk.vel.x += h[1] / 100;
  sk.vel.z += h[2] / 100;
  sk.pos.x += h[3] / 1000;
  sk.pos.z += h[4] / 1000;
  sk.heading += h[5] / 1000;
  const g = track.heightAt(sk.pos.x, sk.pos.z, sk.hint);
  if (sk.grounded || sk.pos.y < g.y) sk.pos.y = g.y;
  sk.s = g.loc.s;
  sk.d = g.loc.d;
  sk.hint = g.loc.i;
  sk.events |= EV.bump;
  if (h[6] && t.crashes >= 0.5 && sk.crashTicks === 0) crash(sk, t, dt);
}

/** Hits of a stored replay, checked. */
export function parseHits(v: unknown): Hit[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, MAX_HITS).filter((h): h is Hit => Array.isArray(h) && h.length === 7 && h.every((x) => Number.isInteger(x)));
}
