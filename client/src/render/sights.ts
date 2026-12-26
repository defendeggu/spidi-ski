import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Course, Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { inFinishArea } from './finishArea';
import type { Pad } from './heliPad';
import { bannerTexture } from './textures';

/** name board: size, height of its middle, how far behind the net (m) */
const BOARD = { w: 6, h: 6 / 5.3, y: 3, out: 2 };
/** a house keeps this far from the net and from the landing pad; behind the finish stand the grandstands (m) */
const HOUSE_NET = 3, HOUSE_PAD = 14, HOUSE_FINISH = 32;
/** storeys (m), pitch and overhang of the roof */
const FLOOR = 2.7, PITCH = 0.42, EAVES = 0.9;
/** wall of planks: height, length of a step, distance from the net (m) */
const WALL = { height: 5.2, step: 6, out: 1.2 };

/** Name board on two posts behind the right net, readable for those who come down. */
export function signBoard(t: Track, text: string, s: number, cloth: string, wood: number) {
  const group = new THREE.Group(), p = t.pointAt(s, t.netOffset(s) + BOARD.out), tg = t.tangent(s);
  const tex = bannerTexture(text, cloth), board = new THREE.PlaneGeometry(BOARD.w, BOARD.h);
  const front = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 });
  const face = new THREE.Mesh(board, front);
  face.position.y = BOARD.y;
  const posts = mergeGeometries([-2.6, 2.6].map((x) => new THREE.BoxGeometry(0.16, 5, 0.16).translate(x, 1.2, -0.12)))!, m = new THREE.MeshLambertMaterial({ color: wood });
  const stand = new THREE.Mesh(posts, m);
  stand.castShadow = graphics !== 'low';
  group.add(face, stand);
  group.position.set(p.x, p.y, p.z);
  group.rotation.y = Math.atan2(-tg.x, -tg.z);
  return { group, items: [tex, board, front, posts, m] as { dispose(): void }[] };
}

/** Houses of the map that stand free: not on the piste, in the finish area or on the landing pad. */
export function freeHouses(t: Track, course: Course, pad: Pad) {
  return (t.def.geo?.houses ?? []).filter(([x, z, l, b]) => {
    const r = Math.hypot(l, b) / 2, loc = t.locate(x, z);
    if (Math.hypot(x - pad.x, z - pad.z) < r + HOUSE_PAD) return false;
    const room = Math.hypot(Math.abs(loc.d), loc.beyond) - t.netOffset(loc.s) - r;
    return room > (inFinishArea(course, loc.s) || loc.beyond > 0 ? HOUSE_FINISH : HOUSE_NET);
  });
}

/** What stands beside a real piste: houses from the map, boards with the names of its parts, protective walls. */
export class Sights {
  readonly group = new THREE.Group();
  private readonly items: { dispose(): void }[] = [];

  constructor(private readonly t: Track, course: Course, pad: Pad, private readonly light = 1) {
    this.houses(freeHouses(t, course, pad));
    if (t.def.sectionBoards) for (const x of (t.def.sections ?? []).slice(1)) {
      const b = signBoard(t, x.name.toUpperCase(), x.at * t.length + BOARD.w, '#b5121b', 0xc8202a);
      this.group.add(b.group);
      this.items.push(...b.items);
    }
    for (const w of t.def.walls ?? []) this.wall(w.at * t.length, w.length, w.side);
  }

  private add(parts: THREE.BufferGeometry[], color: number, glow = 0) {
    if (!parts.length) return;
    const g = mergeGeometries(parts)!, m = new THREE.MeshLambertMaterial({ color, emissive: glow });
    m.color.multiplyScalar(this.light);
    parts.forEach((p) => p.dispose());
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = graphics !== 'low';
    this.group.add(mesh);
    this.items.push(g, m);
  }

  /** Tyrolean farmhouses: white ground floor, dark wood above, a wide roof under snow. */
  private houses(list: ReturnType<typeof freeHouses>) {
    const { t } = this, base: THREE.BufferGeometry[] = [], wood: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], snow: THREE.BufferGeometry[] = [];
    for (const [x, z, l, b, a] of list) {
      const c = Math.cos(a), s = Math.sin(a), corners = [-1, 1].flatMap((i) => [-1, 1].map((k) => t.heightAt(x + (i * l * c) / 2 - (k * b * s) / 2, z + (i * l * s) / 2 + (k * b * c) / 2).y));
      const low = Math.min(...corners), y = Math.max(...corners) * 0.6 + low * 0.4;
      const m = new THREE.Matrix4().makeRotationY(-a).setPosition(x, y, z);
      const put = (to: THREE.BufferGeometry[], g: THREE.BufferGeometry) => to.push((g.index ? g.toNonIndexed() : g).applyMatrix4(m));
      const box = (w: number, h: number, d: number, px: number, py: number, pz: number) => new THREE.BoxGeometry(w, h, d).translate(px, py, pz);
      // sheds have one storey
      const upper = l * b > 70 ? FLOOR : 0, deep = y - low + 1, top = FLOOR + upper, rise = (b / 2) * PITCH;
      put(upper ? base : wood, box(l, FLOOR + deep, b, 0, (FLOOR - deep) / 2, 0));
      if (upper) {
        put(wood, box(l + 0.3, upper, b + 0.3, 0, FLOOR + upper / 2, 0));
        for (const side of [-1, 1]) for (let k = 0, n = Math.max(2, Math.floor(l / 3.2)); k < n; k++) for (const f of [0, 1]) put(glass, box(1, 1.1, 0.1, ((k + 0.5) / n - 0.5) * l, FLOOR * (f + 0.55), side * (b / 2 + (f ? 0.17 : 0.03))));
      }
      const gable = new THREE.Shape([new THREE.Vector2(-b / 2 - 0.15, 0), new THREE.Vector2(b / 2 + 0.15, 0), new THREE.Vector2(0, rise)]);
      put(wood, new THREE.ExtrudeGeometry(gable, { depth: l + 0.3, bevelEnabled: false }).translate(0, 0, -l / 2 - 0.15).rotateY(Math.PI / 2).translate(0, top, 0));
      const slope = Math.atan(PITCH), width = (b / 2 + EAVES) / Math.cos(slope);
      for (const side of [-1, 1]) for (const [list2, thick, up] of [[wood, 0.18, 0.05], [snow, 0.42, 0.34]] as const)
        put(list2, new THREE.BoxGeometry(l + 2 * EAVES, thick, width).translate(0, up, side * width / 2).rotateX(side * slope).translate(0, top + rise, 0));
    }
    this.add(base, 0xe9e4d8);
    this.add(wood, 0x9a6438);
    // somebody is at home at night
    this.add(glass, 0x24303f, this.light < 1 ? 0xffb255 : 0);
    this.add(snow, 0xf2f6fc);
  }

  /** Wall of planks in steps that follow the slope, on a frame of beams. */
  private wall(mid: number, length: number, side: number) {
    const { t } = this, planks: THREE.BufferGeometry[] = [], beams: THREE.BufferGeometry[] = [], n = Math.max(1, Math.round(length / WALL.step));
    for (let k = 0; k < n; k++) {
      const s = mid - length / 2 + ((k + 0.5) * length) / n, tg = t.tangent(s), d = side * (t.netOffset(s) + WALL.out);
      const at = (ds: number) => t.pointAt(s + ds, d).y, high = Math.max(at(-WALL.step / 2), at(WALL.step / 2)), low = Math.min(at(-WALL.step / 2), at(WALL.step / 2)) - 0.6;
      const p = t.pointAt(s, d), m = new THREE.Matrix4().makeRotationY(Math.atan2(-tg.x, -tg.z)).setPosition(p.x, 0, p.z);
      const box = (w: number, h: number, l: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, l).translate(x, y, z).applyMatrix4(m);
      const top = high + WALL.height;
      // boards with a gap between them
      const rows = Math.ceil((top - low) / 0.6);
      for (let r = 0; r < rows; r++) planks.push(box(0.12, 0.54, WALL.step + 0.1, 0, top - 0.3 - r * 0.6, 0));
      for (const z of [-WALL.step / 2, 0, WALL.step / 2]) beams.push(box(0.24, top - low + 0.5, 0.24, side * 0.2, (top + low) / 2 + 0.25, z));
    }
    this.add(planks, 0x8f8778);
    this.add(beams, 0x4d3c2c);
  }

  dispose() {
    this.items.forEach((x) => x.dispose());
  }
}
