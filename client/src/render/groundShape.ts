import type { Track } from '@spidi-ski/shared';

/** the ground under the piste keeps at least this far below it (m) */
export const GROUND_GAP = 0.04;
/** the piste is compared with the ground at points this far apart (m) */
const STEP = 1;

/** The ground mesh: a grid of nx × nz points, `cell` metres apart, y in pos[3k + 1]. */
export interface GroundGrid {
  pos: Float32Array;
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  cell: number;
}

/** The three points of the ground triangle at x/z and their weights (triangles as in TrackView.buildTerrain). */
function corners(g: GroundGrid, x: number, z: number) {
  const fx = (x - g.x0) / g.cell, fz = (z - g.z0) / g.cell;
  const i = Math.min(g.nx - 2, Math.max(0, Math.floor(fx))), j = Math.min(g.nz - 2, Math.max(0, Math.floor(fz)));
  const u = fx - i, v = fz - j, a = j * g.nx + i;
  return u + v <= 1
    ? ([[a, 1 - u - v], [a + 1, u], [a + g.nx, v]] as const)
    : ([[a + g.nx + 1, u + v - 1], [a + g.nx, 1 - u], [a + 1, 1 - v]] as const);
}

/**
 * The coarse ground around a piste, `margin` metres beyond it. `each` is called with the height at every point, row by row.
 * It still has to be pressed under the piste (pressGround).
 */
export function groundGrid(t: Track, cell: number, margin: number, each?: (at: ReturnType<Track['heightAt']>) => void): GroundGrid {
  const b = t.bounds();
  const x0 = b.x0 - margin, z0 = b.z0 - margin;
  const nx = Math.ceil((b.x1 - b.x0 + 2 * margin) / cell) + 1;
  const nz = Math.ceil((b.z1 - b.z0 + 2 * margin) / cell) + 1;
  const pos = new Float32Array(nx * nz * 3);
  // nearest sample of the centre line per coarse square: a real piste may bend back towards itself
  const coarse = 24, bx = Math.ceil(((nx - 1) * cell) / coarse) + 1;
  const near = Array.from({ length: bx * (Math.ceil(((nz - 1) * cell) / coarse) + 1) }, (_, k) => t.locate(x0 + ((k % bx) + 0.5) * coarse, z0 + (Math.floor(k / bx) + 0.5) * coarse).i);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell, z = z0 + j * cell;
      const h = t.heightAt(x, z, near[Math.floor((j * cell) / coarse) * bx + Math.floor((i * cell) / coarse)]);
      // under the groomed piste the coarse ground stays out of the way
      const under = !h.loc.beyond && Math.abs(h.loc.d) < t.widthAt(h.loc.s) / 2 - cell * 1.5;
      // … a kicker that covers only a part of the width is not in it: between two points it would stick out
      const k = j * nx + i;
      pos.set([x, under ? h.y - t.narrowKick(h.loc.s, h.loc.d) - 0.5 : h.y, z], k * 3);
      each?.(h);
    }
  return { pos, x0, z0, nx, nz, cell };
}

/** Height of the drawn ground at x/z. */
export const groundAt = (g: GroundGrid, x: number, z: number) => corners(g, x, z).reduce((y, [k, w]) => y + w * g.pos[k * 3 + 1], 0);

/**
 * The coarse ground cuts corners: near the edges of the piste and on the start ramp its flat triangles would
 * stick out of the snow and swallow the skis. Presses it down wherever the piste mesh (rows of `row` points) lies on top.
 */
export function pressGround(g: GroundGrid, piste: ArrayLike<number>, row: number) {
  const rows = piste.length / 3 / row;
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < row - 1; k++) {
      const a = (r * row + k) * 3, b = a + 3;
      const n = Math.max(1, Math.ceil(Math.hypot(piste[b] - piste[a], piste[b + 2] - piste[a + 2]) / STEP));
      for (let i = 0; i <= n; i++) {
        const at = (c: number) => piste[a + c] + ((piste[b + c] - piste[a + c]) * i) / n;
        const tri = corners(g, at(0), at(2));
        const over = tri.reduce((y, [q, w]) => y + w * g.pos[q * 3 + 1], 0) - at(1) + GROUND_GAP;
        if (over > 0) for (const [q] of tri) g.pos[q * 3 + 1] -= over;
      }
    }
}

/** half length of a ski and distance of the points where it is compared with the snow (m) */
const SKI_HALF = 0.9;
const SKI_STEP = 0.3;
/** a ski is never lifted more than this: behind an edge its tail may cut into the snow (m) */
const MAX_LIFT = 0.12;

/**
 * A ski is straight, the snow is not: how far a skier at `pos` has to stand higher so that neither tip nor
 * tail sink into a hollow (m). `n` is the normal of the ground at `pos`.
 */
export function skiLift(t: Track, pos: { x: number; y: number; z: number }, heading: number, n: { x: number; y: number; z: number }, hint = -1) {
  const dx = -Math.sin(heading), dz = -Math.cos(heading);
  const grade = -(n.x * dx + n.z * dz) / n.y;
  const y0 = t.heightAt(pos.x, pos.z, hint).y;
  // `a` is measured along the slope
  const flat = 1 / Math.hypot(1, grade);
  let up = 0;
  for (let a = -SKI_HALF; a <= SKI_HALF + 1e-6; a += SKI_STEP) {
    const h = a * flat;
    up = Math.max(up, t.heightAt(pos.x + dx * h, pos.z + dz * h, hint).y - y0 - grade * h);
  }
  return Math.min(MAX_LIFT, up);
}
