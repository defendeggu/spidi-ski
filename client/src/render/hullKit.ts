/** Paintwork, windows and joined parts of the helicopter, from Spidi Flight. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { graphics, lowGraphics } from '../renderer';
import { extent, fuselage, section, smoothStations, stationAt, type Station } from './loft';

/** Picture drawn by code. */
export function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const el = document.createElement('canvas');
  [el.width, el.height] = [w, h];
  draw(el.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export type Pt = [number, number];
/** Paints in metres of the machine: `a` along the picture, `b` up. */
export class Brush {
  constructor(readonly c: CanvasRenderingContext2D, readonly w: number, readonly h: number, readonly box: { a0: number; a1: number; b0: number; b1: number }, readonly mirror = false) {}
  x = (a: number) => ((a - this.box.a0) / (this.box.a1 - this.box.a0)) * this.w;
  y = (b: number) => ((this.box.b1 - b) / (this.box.b1 - this.box.b0)) * this.h;
  /** pixels per metre along and across */
  get px() { return this.w / (this.box.a1 - this.box.a0); }
  get py() { return this.h / Math.abs(this.box.b1 - this.box.b0); }

  all(color: string) {
    this.c.fillStyle = color;
    this.c.fillRect(0, 0, this.w, this.h);
  }
  /** outline with round corners (radius in metres) */
  path(pts: Pt[], r = 0) {
    const { c } = this, p = pts.map(([a, b]) => [this.x(a), this.y(b)]), n = p.length, rr = r * this.py;
    c.beginPath();
    if (!r) p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    else {
      c.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2);
      for (let i = 0; i < n; i++) {
        const q = p[(i + 1) % n], o = p[(i + n - 1) % n], half = Math.min(Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), Math.hypot(o[0] - p[i][0], o[1] - p[i][1])) / 2;
        c.arcTo(p[i][0], p[i][1], q[0], q[1], Math.min(rr, half * 0.95));
      }
    }
    c.closePath();
  }
  poly(color: string, pts: Pt[], r = 0) {
    this.path(pts, r);
    this.c.fillStyle = color;
    this.c.fill();
  }
  /** a band with smooth edges: points of the upper edge from the front, and of the lower one */
  band(color: string, upper: Pt[], lower: Pt[]) {
    const { c } = this, go = (l: Pt[], first: boolean) => {
      const p = l.map(([a, b]) => [this.x(a), this.y(b)]);
      if (first) c.moveTo(p[0][0], p[0][1]);
      else c.lineTo(p[0][0], p[0][1]);
      for (let i = 0; i + 1 < p.length; i++) {
        const o = p[Math.max(0, i - 1)], a = p[i], b = p[i + 1], q = p[Math.min(p.length - 1, i + 2)];
        c.bezierCurveTo(a[0] + (b[0] - o[0]) / 6, a[1] + (b[1] - o[1]) / 6, b[0] - (q[0] - a[0]) / 6, b[1] - (q[1] - a[1]) / 6, b[0], b[1]);
      }
    };
    c.beginPath();
    go(upper, true);
    go([...lower].reverse(), false);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  line(color: string, width: number, pts: Pt[], closed = false, r = 0) {
    const { c } = this;
    if (closed) this.path(pts, r);
    else {
      c.beginPath();
      pts.forEach(([a, b], i) => (i ? c.lineTo(this.x(a), this.y(b)) : c.moveTo(this.x(a), this.y(b))));
    }
    c.strokeStyle = color;
    c.lineWidth = Math.max(1, width * this.py);
    c.stroke();
  }
  /** letters of the height `size` (m), starting at `a` as seen on the left side; they read correctly on both sides */
  text(s: string, a: number, b: number, size: number, color: string, font = 'bold', family = 'Arial, sans-serif') {
    const { c } = this;
    c.save();
    c.font = `${font} 100px ${family}`;
    const k = size / 72, wide = c.measureText(s).width * k;
    c.translate(this.x(this.mirror ? a + wide : a), this.y(b));
    c.scale((this.mirror ? -1 : 1) * k * this.px, k * this.py);
    c.fillStyle = color;
    c.fillText(s, 0, 0);
    c.restore();
  }
  /** thin joints of the metal sheets with a light edge */
  joints(at: number[], along: number[] = [], k = 1) {
    const { c } = this, { b0, b1, a0, a1 } = this.box, t = Math.max(1, this.w / 2048);
    for (const [colour, d] of [[`rgba(12,18,30,${0.3 * k})`, 0], [`rgba(255,255,255,${0.16 * k})`, t]] as const) {
      c.fillStyle = colour;
      for (const a of at) if (a > a0 && a < a1) c.fillRect(this.x(a) + d, 0, t, this.h);
      for (const b of along) if ((b - b0) * (b - b1) < 0) c.fillRect(0, this.y(b) + d, this.w, t);
    }
  }
  /** hatch, door or lid: outline only */
  lid(pts: Pt[], r = 0.04, k = 1) {
    this.line(`rgba(12,18,30,${0.42 * k})`, 0.008, pts, true, r);
  }
}

/** Glossy lacquer; phones get the cheaper material. */
function lacquer(o: THREE.MeshStandardMaterialParameters) {
  const p = { roughness: 0.46, side: THREE.DoubleSide, envMapIntensity: 0.55, ...o };
  return lowGraphics ? new THREE.MeshStandardMaterial(p) : new THREE.MeshPhysicalMaterial({ ...p, clearcoat: 0.5, clearcoatRoughness: 0.1 });
}
const glazing = () => new THREE.MeshStandardMaterial({ color: 0x16242f, roughness: 0.03, metalness: 0.3, envMapIntensity: 1.7, transparent: true, opacity: 0.28, depthWrite: false });

export interface Pane {
  pts: Pt[];
  /** radius of the corners */
  r?: number;
}
export interface Shell {
  body: Station[];
  ends?: [number, number];
  paint: (b: Brush) => void;
  /** windows, drawn on the side view: cut out of the skin and glazed */
  glass?: Pane[];
  inside?: string;
  frame?: string;
}

/** Every finish is one material with colours at the corners, so that all fixed parts are a few meshes. */
export type Finish = 'gloss' | 'matt' | 'metal';

/** Collects parts and joins those that never move against each other. */
export class Kit {
  private readonly mats: Record<Finish, THREE.Material>;
  private readonly bins = new Map<THREE.Object3D, Map<Finish, THREE.BufferGeometry[]>>();

  constructor(readonly root: THREE.Object3D) {
    this.mats = {
      gloss: lacquer({ vertexColors: true }),
      matt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.4 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.8, side: THREE.DoubleSide }),
    };
  }

  put(geo: THREE.BufferGeometry | THREE.BufferGeometry[], color: string, finish: Finish = 'gloss', to = this.root) {
    const c = new THREE.Color(color);
    for (const g of [geo].flat()) {
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      this.raw(g, finish, to);
    }
  }
  raw(g: THREE.BufferGeometry, finish: Finish, to = this.root) {
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const own = this.bins.get(to) ?? new Map<Finish, THREE.BufferGeometry[]>();
    this.bins.set(to, own);
    own.set(finish, [...(own.get(finish) ?? []), g]);
  }
  mesh(g: THREE.BufferGeometry, m: THREE.Material, to = this.root) {
    const mesh = new THREE.Mesh(g, m);
    to.add(mesh);
    return mesh;
  }
  /** Turns the collected parts into meshes. */
  flush() {
    for (const [to, own] of this.bins) for (const [finish, list] of own) {
      this.mesh(mergeGeometries(list)!, this.mats[finish], to);
      list.forEach((g) => g.dispose());
    }
    this.bins.clear();
  }

  /** Fuselage with a picture for each side; its windows are holes with glass behind and a dark inside. */
  shell(o: Shell) {
    const ends = o.ends ?? [0.12, 0.04], st = smoothStations(o.body), g = fuselage(st, ends), { z0, z1, lo, hi } = extent(st, ends);
    const at = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute, idx = g.index!.array, panes = o.glass ?? [], size = graphics === 'high' ? 2048 : 1024;
    const zs = panes.flatMap((p) => p.pts.map((q) => q[0])), from = Math.min(...zs) - 0.25, to = Math.max(...zs) + 0.25;
    const part = (list: number[], base: THREE.BufferGeometry) => {
      const p = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(base.attributes)) p.setAttribute(name, a);
      return p.setIndex(list);
    };
    // the glass lies a little deeper than the skin
    const deep = new THREE.BufferGeometry(), sunk = new Float32Array(at.count * 3), k = Math.min(0.02, (hi - lo) * 0.008);
    for (let i = 0; i < at.count; i++) sunk.set([at.getX(i) - nor.getX(i) * k, at.getY(i) - nor.getY(i) * k, at.getZ(i) - nor.getZ(i) * k], i * 3);
    deep.setAttribute('position', new THREE.BufferAttribute(sunk, 3));
    deep.setAttribute('normal', nor);
    const lists: number[][] = [[], []], cabin: number[][] = [[], []], pane: number[] = [];
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i], idx[i + 1], idx[i + 2]], right = at.getX(t[0]) + at.getX(t[1]) + at.getX(t[2]) > 0 ? 1 : 0, z = (at.getZ(t[0]) + at.getZ(t[1]) + at.getZ(t[2])) / 3;
      lists[right].push(...t);
      if (!panes.length || z < from || z > to) continue;
      cabin[right].push(...t);
      const y = Math.max(...t.map((q) => at.getY(q))), y0 = Math.min(...t.map((q) => at.getY(q)));
      if (panes.some((p) => { const a = p.pts.map((q) => q[0]), b = p.pts.map((q) => q[1]); return z > Math.min(...a) - 0.15 && z < Math.max(...a) + 0.15 && y > Math.min(...b) - 0.05 && y0 < Math.max(...b) + 0.05; })) pane.push(...t);
    }
    lists.forEach((list, right) => {
      const map = canvas(size, size / 2, (c, w, h) => {
        const b = new Brush(c, w, h, { a0: z0, a1: z1, b0: lo, b1: hi }, right === 1);
        o.paint(b);
        // a little dirt towards the belly
        const dirt = c.createLinearGradient(0, h * 0.72, 0, h);
        dirt.addColorStop(0, 'rgba(50, 44, 34, 0)');
        dirt.addColorStop(1, 'rgba(50, 44, 34, 0.24)');
        c.fillStyle = dirt;
        c.fillRect(0, h * 0.72, w, h * 0.28);
        for (const p of panes) {
          b.line(o.frame ?? '#20242a', 0.022, p.pts, true, p.r ?? 0.05);
          c.globalCompositeOperation = 'destination-out';
          b.poly('#000000', p.pts, p.r ?? 0.05);
          c.globalCompositeOperation = 'source-over';
        }
      });
      const cut = panes.length ? { alphaTest: 0.5 } : {};
      this.mesh(part(list, g), lacquer({ map, side: THREE.FrontSide, ...cut }));
      if (cabin[right].length) this.mesh(part(cabin[right], g), new THREE.MeshStandardMaterial({ map, color: o.inside ?? '#4c5057', roughness: 0.9, side: THREE.BackSide, ...cut }));
    });
    if (!pane.length) return;
    this.mesh(part(pane, deep), glazing()).renderOrder = 2;
    // bulkheads in front of and behind the cabin
    for (const z of [Math.max(from + 0.02, z0 + 0.1), Math.min(to - 0.02, z1 - 0.1)]) {
      const ring = section(stationAt(st, z), 24, 0.985), wall = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, y)))).translate(0, 0, z);
      this.put(wall, '#2a2d32', 'matt');
    }
  }
}

/** Member of the crew in a seat, with helmet and visor; the head is at `at`. */
export function crew(kit: Kit, at: [number, number, number], seat: string, suit: string) {
  const put = (g: THREE.BufferGeometry, color: string, finish: Finish = 'matt') => kit.put(g.translate(...at), color, finish);
  // body and seat lean back about the neck
  const low = (g: THREE.BufferGeometry, color: string) => put(g.translate(0, 0.12, 0).rotateX(0.08).translate(0, -0.12, 0), color);
  put(new THREE.SphereGeometry(0.1, 14, 10).scale(0.86, 1.14, 1), '#d9a47c');
  put(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8).translate(0, -0.14, 0.01), '#d9a47c');
  put(new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68).scale(0.92, 1.05, 1.05).translate(0, 0.022, 0.012), '#dfe2e4', 'gloss');
  put(new THREE.SphereGeometry(0.139, 14, 6, Math.PI * 1.12, Math.PI * 0.76, Math.PI * 0.33, Math.PI * 0.26).scale(0.92, 1.05, 1.05).translate(0, 0.022, 0.008), '#14171c', 'gloss');
  low(new THREE.CapsuleGeometry(0.135, 0.26, 4, 12).scale(1.28, 1, 0.8).translate(0, -0.42, 0.03), suit);
  for (const s of [-1, 1]) {
    const arm = new THREE.CapsuleGeometry(0.045, 0.24, 3, 8);
    low(arm.clone().rotateX(0.5).translate(s * 0.2, -0.38, -0.05), suit);
    low(arm.rotateX(1.25).translate(s * 0.17, -0.5, -0.22), suit);
  }
  low(new THREE.BoxGeometry(0.4, 0.62, 0.07).rotateX(0.12).translate(0, -0.4, 0.17), seat);
  low(new THREE.BoxGeometry(0.24, 0.16, 0.06).rotateX(0.12).translate(0, 0, 0.2), seat);
  low(new THREE.BoxGeometry(0.42, 0.1, 0.46).translate(0, -0.7, -0.06), seat);
}
