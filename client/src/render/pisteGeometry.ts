import * as THREE from 'three';
import { TRACK_DS, type Track } from '@spidi-ski/shared';

/** the piste reaches this far out and down beside its edges, so no gap opens above the ground (m) */
const SKIRT_OUT = 0.5;
const SKIRT_DOWN = 1.2;

/** the mesh lies this much above the simulated surface, clear of the ground beside it (m) */
export const PISTE_LIFT = 0.01;

/** Triangles of a grid of points with `cols` + 1 per row: across to the right, rows downhill. Front side up. */
function gridIndex(rows: number, cols: number) {
  const idx: number[] = [];
  for (let r = 0; r < rows - 1; r++)
    for (let k = 0; k < cols; k++) {
      const a = r * (cols + 1) + k, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  return idx;
}

/**
 * The groomed piste as a mesh. uv = metres across and along (for the grooves, see snowMaterial.ts),
 * `across` = unit vector to the right. `light`: brightness per place, kept in the vertex colours.
 */
export function pisteGeometry(t: Track, light?: (s: number, d: number) => number) {
  // a row at every sample: in a hollow longer triangles would lie above the simulated snow and cover the skis
  // narrow kickers need a finer grid across, too
  const ds = TRACK_DS, cols = t.jumps.some((j) => j.half < Infinity) ? 60 : 10;
  const rowS: number[] = [];
  // no row right before the last one: triangles without area
  for (let s = 0; s < t.length - TRACK_DS; s += ds) rowS.push(s);
  for (const j of t.jumps) for (let s = Math.ceil(j.start); s <= j.end + TRACK_DS; s += TRACK_DS) rowS.push(s);
  rowS.push(t.length);
  const sorted = [...new Set(rowS.map((s) => Math.round(s * 1000) / 1000))].sort((a, b) => a - b);
  const pos: number[] = [], uv: number[] = [], across: number[] = [], col: number[] = [];
  const right = new THREE.Vector3();
  for (const s of sorted) {
    const w = t.widthAt(s);
    const l = t.pointAt(s, -1), q = t.pointAt(s, 1);
    right.set(q.x - l.x, q.y - l.y, q.z - l.z).normalize();
    for (let k = 0; k <= cols; k++) {
      const d = (k / cols - 0.5) * w;
      const p = t.pointAt(s, d);
      pos.push(p.x, p.y + PISTE_LIFT, p.z);
      uv.push(d, s);
      across.push(right.x, right.y, right.z);
      if (light) col.push(...new Array<number>(3).fill(light(s, d)));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('across', new THREE.Float32BufferAttribute(across, 3));
  if (light) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(gridIndex(sorted.length, cols));
  g.computeVertexNormals();
  g.userData.row = cols + 1;
  return skirt(g, sorted.length, cols + 1);
}

/** The points of the piste itself, without its skirts: rows of `userData.row` points. */
export const pisteSurface = (g: THREE.BufferGeometry) => (g.getAttribute('position').array as Float32Array).subarray(0, (g.userData.skirt as number) * 3);

/** Adds the skirts at both edges, lit like the edge itself. */
function skirt(g: THREE.BufferGeometry, rows: number, row: number) {
  const idx = Array.from(g.getIndex()!.array);
  g.userData.skirt = rows * row;
  const data = Object.entries(g.attributes).map(([name, a]) => ({ name, size: a.itemSize, v: Array.from(a.array) }));
  const across = data.find((x) => x.name === 'across')!.v;
  let next = rows * row;
  for (const side of [-1, 1])
    for (let r = 0; r < rows; r++) {
      const k = r * row + (side < 0 ? 0 : row - 1);
      for (const out of [0, 1])
        for (const { name, size, v } of data) {
          const p = v.slice(k * size, (k + 1) * size);
          if (out && name === 'position') {
            p[0] += side * SKIRT_OUT * across[k * 3];
            p[1] -= SKIRT_DOWN;
            p[2] += side * SKIRT_OUT * across[k * 3 + 2];
          }
          v.push(...p);
        }
      next += 2;
      if (r === 0) continue;
      const a = next - 4, b = a + 1, c = a + 2, d = a + 3;
      idx.push(...(side > 0 ? [a, b, c, b, d, c] : [b, a, d, a, c, d]));
    }
  for (const { name, size, v } of data) g.setAttribute(name, new THREE.Float32BufferAttribute(v, size));
  g.setIndex(idx);
  return g;
}

/** A strip of dye from s to s + len: across the whole piste, or `half` metres to both sides of `d`. */
export function crossStrip(t: Track, s: number, len: number, d = 0, half = Infinity) {
  const cols = 10;
  const pos: number[] = [];
  for (const ds of [0, len])
    for (let k = 0; k <= cols; k++) {
      const p = t.pointAt(s + ds, d + (k / cols - 0.5) * Math.min(2 * half, t.widthAt(s)));
      pos.push(p.x, p.y + 0.05, p.z);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(gridIndex(2, cols));
  return g;
}
