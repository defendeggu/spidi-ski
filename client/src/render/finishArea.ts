import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GEAR, rng, type Course, type Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';

/**
 * Finish area (concept 4.1 and M8): grandstands on both sides, spectators on them and behind the nets,
 * fantasy flags in the colours of the race suits. Jumping, raised arms and waving flags are moved in the
 * vertex shader, so hundreds of people cost two draw calls and no work per person and frame.
 */

/** grandstand: modules per side and their length (m), rows, step height and depth */
const MODULES = 3;
const MODULE_LENGTH = 12;
const STEP_UP = 0.55;
const STEP_BACK = 0.95;
/** the stand begins this far before the finish line, this far behind the net (m) */
const STAND_FROM = 28;
const STAND_GAP = 2.2;
/** spectators standing at the net reach from … to … around the finish line (m) */
const CROWD_FROM = -62;
const CROWD_TO = 24;
/** one of so many spectators waves a flag */
const FLAG_EVERY = 13;

const rows = { low: 4, medium: 5, high: 6 }[graphics as string] ?? 5;
/** one spectator per this many metres of a row */
const SEAT = graphics === 'high' ? 0.62 : 0.76;
/** Room the grandstands need behind the nets (m): no trees there. */
export const STAND_DEPTH = STAND_GAP + rows * STEP_BACK + 2;
export const inFinishArea = (course: Course, s: number) => s > course.finishS + CROWD_FROM - 4 && s < course.finishS + CROWD_TO + 4;

interface Place {
  pos: THREE.Vector3;
  yaw: number;
}

/** colours every vertex and gives it its place with raised arms */
function part(out: THREE.BufferGeometry, id: number, up?: (v: THREE.Vector3) => THREE.Vector3) {
  out.deleteAttribute('uv');
  const p = out.getAttribute('position'), n = p.count, a = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i);
    a.set((up ? up(v) : v).toArray(), i * 3);
  }
  out.setAttribute('raised', new THREE.BufferAttribute(a, 3));
  out.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n).fill(id), 1));
  return out;
}

export class FinishArea {
  readonly group = new THREE.Group();
  private readonly uniforms = { uTime: { value: 0 }, uCheer: { value: 0 } };
  private readonly items: { dispose(): void }[] = [];
  private cheer = 0;

  constructor(t: Track, course: Course, seed: number) {
    const r = rng(seed + 4242);
    const people: Place[] = [], roofFlags: Place[] = [];
    this.stands(t, course, r, people, roofFlags);
    this.atTheNet(t, course, r, people);
    this.spectators(people, r);
    const waving = people.filter((_, i) => i % FLAG_EVERY === 5).map((p) => ({ pos: p.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), yaw: p.yaw }));
    this.flags([...waving, ...roofFlags], r);
  }

  private add(mesh: THREE.Mesh, shadow = graphics !== 'low') {
    mesh.castShadow = shadow;
    this.group.add(mesh);
  }

  // ---------------------------------------------------------------- grandstands

  private stands(t: Track, course: Course, r: () => number, people: Place[], flags: Place[]) {
    const steps: THREE.BufferGeometry[] = [], frame: THREE.BufferGeometry[] = [], roof: THREE.BufferGeometry[] = [];
    const L = MODULE_LENGTH, depth = rows * STEP_BACK;
    for (const side of [-1, 1])
      for (let k = 0; k < MODULES; k++) {
        const s = course.finishS - STAND_FROM + (k + 0.5) * L;
        const tg = t.tangent(s);
        const front = t.pointAt(s, side * (t.netOffset(s) + STAND_GAP));
        // local x along the piste (downhill), z away from it
        const out = new THREE.Vector3(-tg.z * side, 0, tg.x * side), along = new THREE.Vector3(tg.x, 0, tg.z);
        let y0 = -Infinity;
        for (const a of [-L / 2, 0, L / 2]) for (const b of [0, depth]) y0 = Math.max(y0, t.heightAt(front.x + along.x * a + out.x * b, front.z + along.z * a + out.z * b).y - (b / STEP_BACK) * STEP_UP);
        const at = (x: number, y: number, z: number) => new THREE.Vector3(front.x + along.x * x + out.x * z, y0 + y, front.z + along.z * x + out.z * z);
        // a box in this frame; turned by the yaw of the piste
        const yaw = Math.atan2(-tg.x, -tg.z);
        const box = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) =>
          new THREE.BoxGeometry(d, h, w).rotateZ(tilt * side).rotateY(yaw).translate(...at(x, y, z).toArray());
        for (let row = 0; row < rows; row++) {
          const h = 3 + (row + 1) * STEP_UP;
          steps.push(box(L - 0.15, h, STEP_BACK, 0, (row + 1) * STEP_UP - h / 2, (row + 0.5) * STEP_BACK));
          for (let x = -L / 2 + 0.5; x < L / 2 - 0.3; x += SEAT) {
            if (r() < 0.12) continue;
            people.push({ pos: at(x + (r() - 0.5) * 0.15, (row + 1) * STEP_UP, (row + 0.45) * STEP_BACK), yaw: Math.atan2(out.x, out.z) + (r() - 0.5) * 0.5 });
          }
        }
        const top = rows * STEP_UP;
        for (const x of [-L / 2 + 0.2, L / 2 - 0.2]) {
          frame.push(box(0.16, top + 4.2, 0.16, x, (top + 4.2) / 2 - 1, depth - 0.1));
          frame.push(box(0.16, 0.9, 0.16, x, 0.9, 0.05));
          flags.push({ pos: at(x, top + 3.1, depth - 0.1), yaw });
        }
        frame.push(box(L, 0.1, 0.1, 0, 1.35, 0.05));
        roof.push(box(L, 0.14, depth + 0.6, 0, top + 2.8, depth / 2, 0.1));
      }
    const mesh = (parts: THREE.BufferGeometry[], color: number) => {
      const g = mergeGeometries(parts)!;
      parts.forEach((p) => p.dispose());
      const m = new THREE.MeshLambertMaterial({ color });
      this.items.push(g, m);
      const x = new THREE.Mesh(g, m);
      x.receiveShadow = graphics !== 'low';
      this.add(x);
    };
    mesh(steps, 0x8d97a8);
    mesh(frame, 0x2b3242);
    mesh(roof, 0x1f4fb8);
  }

  // ---------------------------------------------------------------- people

  /** in rows behind the nets, where there is no stand */
  private atTheNet(t: Track, course: Course, r: () => number, people: Place[]) {
    const deep = graphics === 'low' ? 1 : 2;
    const from = -STAND_FROM - 1, to = -STAND_FROM + MODULES * MODULE_LENGTH + 1;
    for (let x = CROWD_FROM; x <= CROWD_TO; x += 1.1) {
      if (x > from && x < to) continue;
      const s = course.finishS + x, tg = t.tangent(s);
      for (const side of [-1, 1])
        for (let row = 0; row < deep; row++) {
          if (r() < 0.22) continue;
          const p = t.pointAt(s + (r() - 0.5) * 0.6, side * (t.netOffset(s) + 1.6 + row * 1.2 + r() * 0.4));
          people.push({ pos: new THREE.Vector3(p.x, t.heightAt(p.x, p.z).y, p.z), yaw: Math.atan2(-tg.z * side, tg.x * side) + (r() - 0.5) * 0.6 });
        }
    }
  }

  private spectators(people: Place[], r: () => number) {
    const jackets = [0xe8202a, 0x1f6fe0, 0x1fa64a, 0xf5b31a, 0xff7a1a, 0x8b3fd9, 0xf4f6fa, 0x1b1f2a, 0xe83f8c];
    const skins = [0xf1c7a5, 0xe0ac86, 0xc68a62, 0x8d5a3b];
    const arm = (side: number) => {
      const g = new THREE.CylinderGeometry(0.055, 0.05, 0.6, 4, 1, true).translate(0, -0.3, 0);
      // hanging down, raised: over the head, a little outwards
      const place = (angle: number) => new THREE.Matrix4().makeRotationZ(angle).setPosition(side * 0.25, 1.5, 0);
      const down = place(side * 0.2), up = place(side * 2.75).multiply(down.clone().invert());
      return part(g.applyMatrix4(down), 0, (v) => v.clone().applyMatrix4(up));
    };
    // hundreds of them, a few pixels each: as few corners as still look round
    const fine = graphics === 'high' ? 7 : 5;
    const parts = [
      part(new THREE.CylinderGeometry(0.17, 0.24, 0.98, fine, 1, true).translate(0, 1.09, 0), 0),
      part(new THREE.CylinderGeometry(0.16, 0.14, 0.62, 4, 1, true).translate(0, 0.31, 0), 3),
      part(new THREE.SphereGeometry(0.14, fine, 3).translate(0, 1.76, 0), 1),
      part(new THREE.SphereGeometry(0.155, fine, 2, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.78, 0), 2),
      arm(-1), arm(1),
    ];
    const g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    const n = people.length, c = new THREE.Color();
    const colors = { jacket: jackets, skin: skins, cap: jackets };
    for (const [name, list] of Object.entries(colors)) {
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set(c.set(list[Math.floor(r() * list.length)]).toArray(), i * 3);
      g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 3));
    }
    // when to jump, and who gets carried away
    g.setAttribute('mood', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? r() : r() * 6.283)), 2));
    const m = this.moving('crowd', `
attribute vec3 raised, jacket, skin, cap;
attribute float part;
attribute vec2 mood;`, `
vTint = part < 0.5 ? jacket : part < 1.5 ? skin : part < 2.5 ? cap : vec3(0.05, 0.06, 0.09);
float lift = smoothstep(mood.y * 0.8, mood.y * 0.8 + 0.25, uCheer);
transformed = mix(transformed, raised, lift * (0.75 + 0.25 * sin(uTime * 9.0 + mood.x)));
transformed.y += (0.03 + 0.24 * uCheer * lift) * max(0.0, sin(uTime * (2.0 + 6.0 * lift) + mood.x));`, 'vTint');
    this.instanced(g, m, people);
  }

  // ---------------------------------------------------------------- flags

  private flags(places: Place[], r: () => number) {
    const pole = new THREE.CylinderGeometry(0.02, 0.025, 2.4, 3, 1, true).translate(0, 1.2, 0);
    const cloth = new THREE.PlaneGeometry(1.35, 0.9, graphics === 'low' ? 5 : 8, 1).translate(0.675, 1.93, 0);
    const mark = (g: THREE.BufferGeometry, v: number) => g.setAttribute('cloth', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(v), 1));
    const g = mergeGeometries([mark(pole, 0), mark(cloth, 1)])!;
    pole.dispose();
    cloth.dispose();
    const suits = GEAR.suit.slice(0, 8).map((x) => x.color), n = places.length, c = new THREE.Color();
    const a = new Float32Array(n * 3), b = new Float32Array(n * 3), look = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(r() * suits.length);
      a.set(c.set(suits[k]).toArray(), i * 3);
      b.set(c.set(r() < 0.5 ? 0xf6f8fc : suits[(k + 3) % suits.length]).toArray(), i * 3);
      look.set([Math.floor(r() * 4), r() * 6.283], i * 2);
    }
    g.setAttribute('colorA', new THREE.InstancedBufferAttribute(a, 3));
    g.setAttribute('colorB', new THREE.InstancedBufferAttribute(b, 3));
    g.setAttribute('look', new THREE.InstancedBufferAttribute(look, 2));
    const m = this.moving('flag', `
attribute float cloth;
attribute vec3 colorA, colorB;
attribute vec2 look;
varying vec3 vB;
varying vec3 vFlag;`, `
vTint = colorA;
vB = colorB;
vFlag = vec3(uv, cloth > 0.5 ? look.x : -1.0);
float wind = uTime * 5.0 + look.y;
transformed.z += cloth * sin(uv.x * 6.0 - wind) * 0.16 * uv.x;
transformed.y -= cloth * uv.x * uv.x * 0.12;
// swung from side to side, the wilder the louder
transformed.x += sin(uTime * (1.6 + 2.0 * uCheer) + look.y) * (0.08 + 0.3 * uCheer) * transformed.y;`, `
flagColor(vTint, vB, vFlag)`, `
varying vec3 vB;
varying vec3 vFlag;
vec3 flagColor(vec3 a, vec3 b, vec3 f) {
  if (f.z < -0.5) return vec3(0.75);
  float k = f.z < 0.5 ? step(0.5, f.y) : f.z < 1.5 ? step(1.0 / 3.0, f.x) * step(f.x, 2.0 / 3.0) : f.z < 2.5 ? step(f.x, f.y) : step(length((f.xy - 0.5) * vec2(1.5, 1.0)), 0.28);
  return mix(a, b, k);
}`, THREE.DoubleSide);
    this.instanced(g, m, places);
  }

  // ---------------------------------------------------------------- helpers

  /** Lambert material whose vertices move with the time and the cheering; `vTint` or `color` paints it. */
  private moving(key: string, attributes: string, move: string, color: string, fragment = '', side: THREE.Side = THREE.FrontSide) {
    const m = new THREE.MeshLambertMaterial({ side });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uTime, uCheer;\nvarying vec3 vTint;${attributes}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vTint;${fragment}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = ${color};`)
        // light from the snow all around
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.18;');
    };
    m.defines = { USE_UV: '' };
    m.customProgramCacheKey = () => `finish-${key}`;
    return m;
  }

  private instanced(g: THREE.BufferGeometry, m: THREE.Material, places: Place[]) {
    const mesh = new THREE.InstancedMesh(g, m, places.length);
    mesh.name = m.customProgramCacheKey();
    const mtx = new THREE.Matrix4();
    places.forEach((p, i) => mesh.setMatrixAt(i, mtx.makeRotationY(p.yaw).setPosition(p.pos)));
    mesh.computeBoundingSphere();
    // the shadow pass does not know the movement: people cast none, their stand does
    this.add(mesh, false);
    this.items.push(g, m);
  }

  /**
   * Once per frame. `cheer`: 1 when somebody comes in, 2 for a best time (lasts longer), else 0;
   * `near` 0..1: how close the next skier is to the finish.
   */
  animate(dt: number, cheer: number, near: number) {
    this.uniforms.uTime.value += dt;
    this.cheer = Math.max(cheer, this.cheer - dt * 0.3);
    const target = Math.max(Math.min(1, this.cheer), near * 0.7);
    this.uniforms.uCheer.value += (target - this.uniforms.uCheer.value) * Math.min(1, dt * 3);
  }

  dispose() {
    this.items.forEach((x) => x.dispose());
  }
}
