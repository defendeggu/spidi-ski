import * as THREE from 'three';
import { BODY, BONES, bindRig, type BoneName } from './skierPose';

/**
 * The body of the skier as one closed, smooth surface: muscles and limbs are soft shapes that melt into
 * each other (signed distance field), the surface is meshed once and bends with the bones. No joints or
 * seams are visible, unlike a figure made of separate cylinders.
 */

type Vec = [number, number, number];
interface Shape {
  bone: number;
  /** rounded cone from a to b, or an ellipsoid at a with radii r */
  a: Vec;
  b?: Vec;
  ra: number;
  rb: number;
  r?: Vec;
}

/** how softly neighbouring shapes melt together (m) */
const BLEND = 0.034;

/** Both builds share the bones (and so the poses and the riding); only the shapes around them differ. */
function shapes(female: boolean): Shape[] {
  const out: Shape[] = [];
  const cone = (bone: BoneName, a: Vec, b: Vec, ra: number, rb: number) => out.push({ bone: BONES.indexOf(bone), a, b, ra, rb });
  const ball = (bone: BoneName, a: Vec, r: Vec) => out.push({ bone: BONES.indexOf(bone), a, r, ra: 0, rb: 0 });
  // slimmer limbs and shoulders, narrower waist, wider hips
  const limb = female ? 0.89 : 1;
  // torso (local: y up the spine, −z front)
  if (female) {
    ball('pelvis', [0, 0, 0.005], [0.17, 0.118, 0.112]);
    ball('belly', [0, 0.06, 0], [0.116, 0.165, 0.09]);
    ball('chest', [0, 0.11, -0.008], [0.135, 0.18, 0.1]);
    ball('chest', [0, 0.17, 0.022], [0.146, 0.115, 0.076]);
    cone('chest', [-0.122, 0.225, 0.008], [0.122, 0.225, 0.008], 0.045, 0.045);
  } else {
    ball('pelvis', [0, 0, 0.005], [0.158, 0.115, 0.108]);
    ball('belly', [0, 0.06, 0], [0.14, 0.165, 0.102]);
    ball('chest', [0, 0.11, -0.012], [0.158, 0.185, 0.113]);
    ball('chest', [0, 0.17, 0.025], [0.165, 0.12, 0.085]);
    cone('chest', [-0.125, 0.225, 0.008], [0.125, 0.225, 0.008], 0.054, 0.054);
  }
  cone('chest', [0, 0.24, 0.008], [0, BODY.neckY + 0.05, -0.012], 0.066, 0.053);
  for (const s of ['L', 'R'] as const) {
    const side = s === 'L' ? -1 : 1;
    ball('pelvis', [side * 0.066, -0.03, 0.036], female ? [0.087, 0.096, 0.083] : [0.08, 0.092, 0.078]);
    if (female) ball('chest', [side * 0.06, 0.14, -0.066], [0.06, 0.058, 0.042]);
    else ball('chest', [side * 0.07, 0.17, -0.066], [0.08, 0.065, 0.04]);
    // legs: quadriceps in front, hamstrings behind, calves
    cone(`thigh${s}`, [0, 0.0, 0], [0, BODY.thigh, 0], 0.09, 0.058);
    ball(`thigh${s}`, [0, 0.19, 0.026], [0.074, 0.17, 0.066]);
    ball(`thigh${s}`, [0, 0.17, -0.03], [0.064, 0.15, 0.058]);
    ball(`shin${s}`, [0, 0.0, 0.01], [0.055, 0.062, 0.055]);
    cone(`shin${s}`, [0, 0.0, 0], [0, BODY.shin - 0.04, 0], 0.054, 0.04);
    ball(`shin${s}`, [0, 0.135, -0.03], [0.05, 0.12, 0.046]);
    // arms: shoulder muscle, upper arm, forearm
    ball(`upperArm${s}`, [0, 0.03, 0], [0.057, 0.085, 0.058]);
    cone(`upperArm${s}`, [0, 0, 0], [0, BODY.upperArm, 0], 0.052, 0.041);
    ball(`upperArm${s}`, [0, 0.15, -0.014], [0.043, 0.095, 0.045]);
    cone(`forearm${s}`, [0, 0, 0], [0, BODY.forearm, 0], 0.042, 0.032);
    ball(`forearm${s}`, [0, 0.07, -0.006], [0.046, 0.085, 0.045]);
    // glove: cuff, fist around the grip, thumb
    cone(`forearm${s}`, [0, BODY.forearm - 0.06, 0], [0, BODY.forearm - 0.01, 0], 0.044, 0.041);
    ball(`hand${s}`, [0, 0.045, 0], [0.043, 0.055, 0.05]);
    cone(`hand${s}`, [-side * 0.03, 0.03, -0.022], [-side * 0.022, 0.07, -0.04], 0.018, 0.016);
  }
  // boots and gloves have one size: limbs get slimmer, their ends stay
  if (female)
    for (const s of out)
      if (/^(thigh|upperArm|forearm|shin)/.test(BONES[s.bone])) {
        s.ra *= limb;
        s.rb *= limb;
        if (s.r) s.r = [s.r[0] * limb, s.r[1], s.r[2] * limb];
      }
  return out;
}

/** Fields that paint the suit (positive = inside the area), interpolated over the surface and cut per pixel. */
export interface BodyGeometry {
  geometry: THREE.BufferGeometry;
  /** inverse bind matrices in the order of BONES */
  inverses: THREE.Matrix4[];
}

/** Builds the surface with cells of `cell` metres. */
export function buildBody(cell: number, female = false): BodyGeometry {
  const rig = bindRig();
  const inverses = BONES.map((n) => new THREE.Matrix4().compose(rig.bones[n].pos, rig.bones[n].quat, new THREE.Vector3(1, 1, 1)).invert());
  const inv = inverses.map((m) => m.elements);
  const list = shapes(female);
  const nb = BONES.length;
  const lp = new Float64Array(nb * 3);
  const boneDist = new Float64Array(nb);

  const toLocal = (x: number, y: number, z: number) => {
    for (let i = 0; i < nb; i++) {
      const e = inv[i];
      lp[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      lp[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      lp[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
  };
  const shapeDist = (s: Shape) => {
    const x = lp[s.bone * 3] - s.a[0], y = lp[s.bone * 3 + 1] - s.a[1], z = lp[s.bone * 3 + 2] - s.a[2];
    if (s.r) {
      const k0 = Math.hypot(x / s.r[0], y / s.r[1], z / s.r[2]);
      const k1 = Math.hypot(x / s.r[0] ** 2, y / s.r[1] ** 2, z / s.r[2] ** 2);
      return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(...s.r);
    }
    const bx = s.b![0] - s.a[0], by = s.b![1] - s.a[1], bz = s.b![2] - s.a[2];
    const h = Math.min(1, Math.max(0, (x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz)));
    return Math.hypot(x - bx * h, y - by * h, z - bz * h) - (s.ra + (s.rb - s.ra) * h);
  };
  /** distance to the melted surface; fills boneDist when asked */
  const field = (x: number, y: number, z: number, perBone = false) => {
    toLocal(x, y, z);
    if (perBone) boneDist.fill(9);
    let d = 9;
    for (const s of list) {
      const e = shapeDist(s);
      if (perBone && e < boneDist[s.bone]) boneDist[s.bone] = e;
      const h = Math.max(0, BLEND - Math.abs(d - e)) / BLEND;
      d = Math.min(d, e) - h * h * BLEND * 0.25;
    }
    return d;
  };

  // ---- sample the field on a grid; blocks far away from the surface are skipped
  const box = new THREE.Box3();
  for (const n of BONES) if (n !== 'head') box.expandByPoint(rig.bones[n].pos);
  for (const s of rig.skis) box.expandByPoint(s.pos);
  box.expandByScalar(0.2);
  const o = box.min;
  const nx = Math.ceil((box.max.x - o.x) / cell) + 1, ny = Math.ceil((box.max.y - o.y) / cell) + 1, nz = Math.ceil((box.max.z - o.z) / cell) + 1;
  const val = new Float32Array(nx * ny * nz).fill(9);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const B = 4, far = B * cell * 1.2;
  for (let k = 0; k < nz; k += B)
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const c = field(o.x + (i + B / 2) * cell, o.y + (j + B / 2) * cell, o.z + (k + B / 2) * cell);
        const skip = Math.abs(c) > far;
        for (let c2 = k; c2 < Math.min(nz, k + B); c2++)
          for (let b = j; b < Math.min(ny, j + B); b++)
            for (let a = i; a < Math.min(nx, i + B); a++) val[at(a, b, c2)] = skip ? c : field(o.x + a * cell, o.y + b * cell, o.z + c2 * cell);
      }

  // ---- surface nets: one vertex per cell the surface passes through, one quad per crossed edge
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let n = 0, sx = 0, sy = 0, sz = 0;
        for (const [a, b] of EDGES) {
          const va = val[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], vb = val[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        if (!n) continue;
        id[at(i, j, k)] = pos.length / 3;
        pos.push(o.x + (i + sx / n) * cell, o.y + (j + sy / n) * cell, o.z + (k + sz / n) * cell);
      }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const inside = val[at(i, j, k)] < 0;
        if (inside !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !inside);
        if (inside !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !inside);
        if (inside !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !inside);
      }

  // ---- per vertex: onto the exact surface, normal from the field, weights of the bones, paint fields
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3), skinI = new Uint16Array(n * 4), skinW = new Float32Array(n * 4);
  const paint = new Float32Array(n * 4), local = new Float32Array(n * 3);
  const g = new THREE.Vector3();
  const grad = (x: number, y: number, z: number) => {
    const e = 0.004;
    return g.set(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)).multiplyScalar(1 / (2 * e));
  };
  const chest = BONES.indexOf('chest'), belly = BONES.indexOf('belly'), pelvis = BONES.indexOf('pelvis');
  for (let i = 0; i < n; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    for (let step = 0; step < 2; step++) {
      const d = field(x, y, z);
      grad(x, y, z);
      const l = Math.max(0.25, g.lengthSq());
      const m = Math.max(-cell, Math.min(cell, d)) / l;
      x -= g.x * m;
      y -= g.y * m;
      z -= g.z * m;
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    grad(x, y, z).normalize();
    nor.set([g.x, g.y, g.z], i * 3);
    field(x, y, z, true);
    // weights: every bone whose shapes are nearly as close as the closest one
    let min = 9;
    for (const d of boneDist) min = Math.min(min, d);
    const w = Array.from(boneDist, (d, b) => ({ b, w: Math.max(0, 1 - (d - min) / 0.075) ** 2 })).sort((p, q) => q.w - p.w).slice(0, 4);
    const sum = w.reduce((s, e) => s + e.w, 0);
    w.forEach((e, k) => {
      skinI[i * 4 + k] = e.b;
      skinW[i * 4 + k] = e.w / sum;
    });
    // paint: [stripe, dark panel, glove and collar, bib]
    let stripe = 0, dark = 0, glove = 0, torso = 0;
    for (const e of w) {
      const name = BONES[e.b], f = e.w / sum;
      const lx = lp[e.b * 3], ly = lp[e.b * 3 + 1], lz = lp[e.b * 3 + 2];
      const side = name.endsWith('L') ? -1 : 1;
      // limb frames have x = y × z: knees bend forwards and elbows backwards, so the outside changes its sign
      const out = lx * side * (name.startsWith('thigh') || name.startsWith('shin') ? 1 : -1);
      if (name.startsWith('thigh') || name.startsWith('shin')) {
        stripe += f * Math.min(0.02 - Math.abs(lz), out);
        dark += f * Math.min(-out - 0.022, 0.04);
        glove -= f * 0.1;
      } else if (name.startsWith('upperArm') || name.startsWith('forearm')) {
        stripe += f * Math.min(0.015 - Math.abs(lz), out);
        dark -= f * 0.05;
        glove += f * (name.startsWith('forearm') ? ly - (BODY.forearm - 0.075) : -0.1);
      } else if (name.startsWith('hand')) {
        stripe -= f * 0.05;
        dark -= f * 0.05;
        glove += f * 0.05;
      } else {
        stripe += f * (name === 'pelvis' ? Math.min(0.02 - Math.abs(lz), Math.abs(lx) - 0.08) : -0.05);
        dark -= f * 0.05;
        glove += f * (name === 'chest' ? Math.max(-0.1, ly - (BODY.neckY - 0.035)) : -0.1);
        torso += f * (name === 'pelvis' ? 0.4 : 1);
      }
    }
    const cx = lp[chest * 3], cy = lp[chest * 3 + 1], cz = lp[chest * 3 + 2];
    local.set([cx, cy, cz], i * 3);
    const neckHole = Math.hypot(cx, (cy - 0.33) * 0.9, cz) - 0.105;
    const onTorso = [chest, belly, pelvis].some((b) => b === w[0].b) ? torso - 0.62 : -0.1;
    paint.set([stripe, dark, glove, Math.min(onTorso * 0.2, cy + 0.17, neckHole)], i * 4);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinI, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinW, 4));
  geometry.setAttribute('paint', new THREE.BufferAttribute(paint, 4));
  geometry.setAttribute('chestPos', new THREE.BufferAttribute(local, 3));
  geometry.setIndex(idx);
  return { geometry, inverses };
}

/** the 12 edges of a cell as pairs of corners (bits: x, y, z) */
const EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];
