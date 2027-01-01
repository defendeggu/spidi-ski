import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Equipment of the skier (helmet, goggles, boots, skis, poles): rounded shapes, one mesh per moving part. */

export interface GearColors {
  suit: THREE.Color;
  dark: THREE.Color;
  light: THREE.Color;
}

/** gives a geometry one vertex colour and only the attributes all parts share */
function paint(g: THREE.BufferGeometry, c: THREE.Color) {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'color'].includes(name)) out.deleteAttribute(name);
  if (!out.getAttribute('color')) {
    const n = out.getAttribute('position').count;
    out.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  }
  return out;
}
function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Surface through a grid of points (rows × cols), smooth normals, optional colour per point. */
function sheet(rows: number, cols: number, point: (r: number, c: number) => [number, number, number], color?: (r: number, c: number) => THREE.Color) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      pos.push(...point(r / rows, c / cols));
      if (color) {
        const k = color(r / rows, c / cols);
        col.push(k.r, k.g, k.b);
      }
      if (r < rows && c < cols) {
        const a = r * (cols + 1) + c, b = a + cols + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Shell through superelliptic rings from bottom to top; closed at both ends. */
function loft(rings: { y: number; z: number; rx: number; rz: number }[], power = 2.6, seg = 24) {
  const curve = (key: 'y' | 'z' | 'rx' | 'rz') => {
    const p = rings.map((r) => r[key]);
    // Catmull-Rom through the rings
    return (t: number) => {
      const f = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(f)), u = f - i;
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3);
    };
  };
  const y = curve('y'), z = curve('z'), rx = curve('rx'), rz = curve('rz');
  const se = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  return sheet(rings.length * 4, seg, (r, c) => {
    // the first and last bit close the shell
    const t = Math.min(1, Math.max(0, (r - 0.03) / 0.94));
    const close = Math.min(1, Math.min(r, 1 - r) / 0.03);
    const a = c * Math.PI * 2;
    return [se(Math.sin(a)) * rx(t) * close, y(t), z(t) + se(Math.cos(a)) * rz(t) * close];
  });
}

/** Face with nose and mouth (origin: middle of the head, −z forwards). */
function faceGeometry(skin: THREE.Color) {
  // face: narrower towards the jaw, chin a little forward
  const face = new THREE.SphereGeometry(0.093, 28, 22);
  const fp = face.getAttribute('position');
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i) / 0.093, low = Math.max(0, -y);
    fp.setXYZ(i, fp.getX(i) * (0.9 - low * 0.16), y * 0.112 - 0.012, fp.getZ(i) * (1.02 - low * 0.06) - 0.012 - low * 0.02);
  }
  face.computeVertexNormals();
  const mouth = new THREE.SphereGeometry(0.02, 14, 8).scale(1.05, 0.28, 0.4).translate(0, -0.069, -0.101);
  const nose = new THREE.SphereGeometry(0.017, 12, 10).scale(0.8, 1.2, 1).translate(0, -0.042, -0.112);
  return [paint(face, skin), paint(mouth, new THREE.Color(0xa85f52)), paint(nose, skin)];
}

/** Bare head of the woman who hands over the medals: face, eyes, hair and a woolly hat. */
export function hostHeadGeometry(hair: THREE.Color, hat: THREE.Color, light: THREE.Color) {
  const skin = new THREE.Color(0xe8b592), dark = new THREE.Color(0x2a1c18), white = new THREE.Color(0xf7f7f4);
  const eyes = [-1, 1].flatMap((s) => [
    paint(new THREE.SphereGeometry(0.014, 12, 8).scale(1.15, 0.8, 0.5).translate(s * 0.034, -0.008, -0.0965), white),
    paint(new THREE.SphereGeometry(0.0085, 10, 8).scale(1, 1, 0.5).translate(s * 0.034, -0.008, -0.1025), dark),
    paint(new THREE.BoxGeometry(0.03, 0.004, 0.006).rotateZ(s * -0.12).translate(s * 0.035, 0.014, -0.098), hair),
  ]);
  // hair around the back of the head, down to the shoulders and beside the face
  const back = new THREE.SphereGeometry(0.108, 24, 16).scale(1, 1.12, 0.92).translate(0, -0.012, 0.022);
  const locks = [-1, 1].map((s) => new THREE.SphereGeometry(0.04, 14, 12).scale(0.7, 2.3, 1.15).translate(s * 0.09, -0.075, 0.012));
  const knit = new THREE.SphereGeometry(0.117, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.46).scale(1, 1.12, 1.04).rotateX(0.12).translate(0, 0.022, 0.006);
  const brim = new THREE.TorusGeometry(0.111, 0.017, 10, 32).rotateX(Math.PI / 2 + 0.12).scale(1, 1.25, 1.04).translate(0, 0.034, 0.005);
  const bobble = new THREE.SphereGeometry(0.036, 14, 10).translate(0, 0.165, 0.022);
  return merge([...faceGeometry(skin), ...eyes, paint(back, hair), ...locks.map((l) => paint(l, hair)), paint(knit, hat), paint(brim, light), paint(bobble, light)]);
}

/** Helmet, goggles, face. Origin: middle of the head, −z forwards. */
export function headGeometry(c: GearColors) {
  const skin = new THREE.Color(0xe2ab88);
  const R = { x: 0.112, y: 0.128, z: 0.138 };
  // rim of the helmet as polar angle over the direction (0 = back, 1 = front): high over the eyes, low at ears and neck
  const rim = (a: number) => {
    const front = Math.max(0, Math.cos(a));
    return 2.12 - 0.72 * front ** 0.55 - 0.1 * Math.max(0, -Math.cos(a));
  };
  const onShell = (a: number, th: number, k: number, y = 0.012): [number, number, number] => [
    Math.sin(a) * Math.sin(th) * R.x * k,
    Math.cos(th) * R.y * k + y,
    -Math.cos(a) * Math.sin(th) * R.z * k + 0.006,
  ];
  const shell = sheet(24, 48, (r, q) => onShell(-q * Math.PI * 2, Math.max(1e-3, r * rim(q * Math.PI * 2)), 1));
  // a light band runs over the helmet from the forehead to the neck
  const band = sheet(32, 6, (r, q) => {
    const t = -1.36 + r * 3.3, x = (q - 0.5) * 0.36, k = 1.008 - 0.012 * Math.abs(q * 2 - 1) ** 4;
    return [x * R.x * k, Math.cos(t) * Math.cos(x) * R.y * k + 0.012, Math.sin(t) * Math.cos(x) * R.z * k + 0.006];
  });
  const edge = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(Array.from({ length: 28 }, (_, i) => new THREE.Vector3(...onShell((i / 28) * Math.PI * 2, rim((i / 28) * Math.PI * 2), 0.985))), true),
    56, 0.0075, 6, true,
  );
  // ear pads close the gap between shell and jaw
  const pads = [-1, 1].map((s) => new THREE.SphereGeometry(0.04, 14, 10).scale(0.45, 1.15, 1).translate(s * 0.087, -0.052, 0.018));
  const face = faceGeometry(skin);
  // goggles: a curved lens in a soft frame
  const SPAN = 1.0;
  const lensAt = (u: number, v: number, k: number): [number, number, number] => {
    // superelliptic outline, a notch over the nose
    const w = (1 - Math.abs(u) ** 3.2) ** (1 / 3.2);
    const notch = v < 0 ? 0.014 * Math.exp(-((u / 0.2) ** 2)) * -v : 0;
    const a = u * SPAN;
    return [Math.sin(a) * 0.1125 * k, -0.001 + v * w * 0.036 + notch, -Math.cos(a) * 0.133 * k + 0.008 + Math.abs(v * w) * 0.004];
  };
  const top = new THREE.Color(0x3a1c86), low = new THREE.Color(0xff8a1e), mid = new THREE.Color(0xff3d6a);
  const lens = sheet(10, 28, (r, q) => lensAt(1 - q * 2, 1 - r * 2, 1.04), (r) => (r < 0.5 ? top.clone().lerp(mid, r * 2) : mid.clone().lerp(low, r * 2 - 1)));
  const outline = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const u = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6, v = Math.sign(Math.sin(a)) || 1;
    return new THREE.Vector3(...lensAt(u * 0.999, v, 1.03));
  });
  const frame = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 96, 0.0075, 7, true);
  // strap around the helmet
  const strap = sheet(2, 40, (r, q) => {
    const a = SPAN * 0.96 + q * (Math.PI * 2 - SPAN * 1.92);
    return onShell(-a, 1.46 + r * 0.2, 1.025);
  });
  const matte = merge([
    paint(edge, c.dark), ...pads.map((p) => paint(p, c.dark)), ...face, paint(frame, c.dark), paint(strap, c.light),
  ]);
  return { shell: merge([paint(shell, c.suit), paint(band, c.light)]), matte, lens: paint(lens, mid) };
}

/** A braid from under the helmet down the back (origin: middle of the head, −z forwards). */
export function braidGeometry(hair: THREE.Color, band: THREE.Color) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0.1), new THREE.Vector3(0, -0.12, 0.165), new THREE.Vector3(0.004, -0.2, 0.21), new THREE.Vector3(0, -0.29, 0.235), new THREE.Vector3(0.006, -0.37, 0.24),
  ]);
  // three strands wind around each other: knots, one after the other from left and right
  const parts: THREE.BufferGeometry[] = [];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const p = curve.getPoint(i / (N - 1)), size = 0.03 - (i / N) * 0.011;
    for (const side of [-1, 1])
      parts.push(paint(new THREE.SphereGeometry(size, 9, 7).scale(0.85, 1.25, 0.9).rotateZ(side * 0.55).translate(p.x + side * size * 0.45, p.y - (side > 0 ? 0.018 : 0), p.z), hair));
  }
  const end = curve.getPoint(1);
  parts.push(paint(new THREE.CylinderGeometry(0.017, 0.017, 0.022, 9).translate(end.x, end.y - 0.03, end.z), band));
  parts.push(paint(new THREE.ConeGeometry(0.02, 0.07, 9).rotateX(Math.PI).translate(end.x, end.y - 0.07, end.z), hair));
  return merge(parts);
}

/** Skirt of the host's coat, hanging from the hips (origin: pelvis). */
export function coatGeometry(cloth: THREE.Color, trim: THREE.Color) {
  const skirt = new THREE.CylinderGeometry(0.15, 0.235, 0.46, 28, 4, true).scale(1, 1, 0.84).translate(0, -0.2, 0);
  const inside = skirt.clone().scale(0.97, 1, 0.97);
  inside.setIndex(Array.from(inside.index!.array).reverse());
  inside.computeVertexNormals();
  const hem = new THREE.TorusGeometry(0.235, 0.013, 8, 36).rotateX(Math.PI / 2).scale(1, 1, 0.84).translate(0, -0.43, 0);
  const belt = new THREE.TorusGeometry(0.15, 0.014, 8, 32).rotateX(Math.PI / 2).scale(1, 1.4, 0.82).translate(0, 0.05, 0);
  return merge([paint(skirt, cloth), paint(inside, cloth), paint(hem, trim), paint(belt, trim)]);
}

/** Lower part of the boot, fixed to the ski (origin: ski sole under the foot); `onSki`: with the binding. */
export function footGeometry(c: GearColors, bright: THREE.Color, onSki = true) {
  const shell = loft([
    { y: 0.05, z: -0.02, rx: 0.046, rz: 0.15 },
    { y: 0.062, z: -0.02, rx: 0.051, rz: 0.158 },
    { y: 0.095, z: -0.016, rx: 0.052, rz: 0.15 },
    { y: 0.125, z: 0.002, rx: 0.05, rz: 0.12 },
    { y: 0.16, z: 0.014, rx: 0.05, rz: 0.088 },
    { y: 0.2, z: 0.01, rx: 0.05, rz: 0.074 },
  ]);
  const buckles = [-0.085, -0.035].map((z, i) => new RoundedBoxGeometry(0.1, 0.012, 0.02, 2, 0.005).rotateX(0.45).translate(0, 0.118 + i * 0.026, z));
  const binding = !onSki ? [] : [
    new RoundedBoxGeometry(0.07, 0.022, 0.5, 2, 0.008).translate(0, 0.035, 0),
    new RoundedBoxGeometry(0.062, 0.05, 0.07, 3, 0.014).translate(0, 0.062, -0.2),
    new RoundedBoxGeometry(0.066, 0.065, 0.08, 3, 0.016).translate(0, 0.068, 0.165),
  ];
  return merge([paint(shell, bright), ...buckles.map((b) => paint(b, c.light)), ...binding.map((b) => paint(b, c.dark))]);
}

/** Cuff of the boot, moves with the shin (origin: knee, +y down the shin, +z front). */
export function cuffGeometry(c: GearColors, bright: THREE.Color, shin: number) {
  const top = loft([
    { y: shin - 0.21, z: 0.0, rx: 0.056, rz: 0.062 },
    { y: shin - 0.2, z: 0.0, rx: 0.059, rz: 0.066 },
    { y: shin - 0.12, z: 0.0, rx: 0.056, rz: 0.064 },
    { y: shin - 0.02, z: -0.006, rx: 0.056, rz: 0.068 },
    { y: shin + 0.03, z: -0.012, rx: 0.053, rz: 0.066 },
  ]);
  const liner = loft([
    { y: shin - 0.235, z: 0.0, rx: 0.048, rz: 0.054 },
    { y: shin - 0.19, z: 0.0, rx: 0.053, rz: 0.06 },
  ]);
  const buckles = [0.165, 0.085].map((d) => new RoundedBoxGeometry(0.09, 0.02, 0.014, 2, 0.005).translate(0, shin - d, 0.064));
  // lofts run from low to high y, which points down the shin: the winding is already outwards
  return merge([paint(top, bright), paint(liner, c.dark), ...buckles.map((b) => paint(b, c.light))]);
}

/** Racing ski with sidecut, tapered thickness and a raised shovel (origin under the boot, −z forwards); flag: chequered top (from Spidi Race). */
export function skiGeometry(c: GearColors, flag = false) {
  const FRONT = -1.08, BACK = 0.86;
  const half = (z: number) => {
    const f = Math.abs(z) / (z < 0 ? -FRONT : BACK);
    // waist 66 mm, shovel 98 mm, tail 84 mm, round ends
    const body = 0.033 + (z < 0 ? 0.016 : 0.009) * Math.min(1, f / 0.86) ** 2;
    const end = Math.max(0, (f - 0.86) / 0.14);
    return body * Math.sqrt(Math.max(0.0004, 1 - end ** (z < 0 ? 2 : 4)));
  };
  const lift = (z: number) => (z < -0.82 ? ((-0.82 - z) / 0.26) ** 2 * 0.085 : z > 0.8 ? ((z - 0.8) / 0.06) ** 2 * 0.006 : 0);
  const thick = (z: number) => 0.007 + 0.013 * Math.max(0, 1 - (Math.abs(z) / 0.95) ** 2);
  // profile around the ski: base left → edge → top → edge → base right
  const prof: [number, number][] = [[0, 0], [-1, 0], [-1, 0.45], [-0.8, 1], [0, 1], [0.8, 1], [1, 0.45], [1, 0], [0, 0]];
  const cols = prof.length - 1;
  const body = sheet(60, cols, (r, q) => {
    const z = FRONT + r * (BACK - FRONT), [px, py] = prof[Math.round(q * (prof.length - 1))];
    return [px * half(z), lift(z) + py * thick(z), z];
  }, (r, q) => {
    const k = Math.round(q * (prof.length - 1));
    if (k < 2 || k > 6) return c.dark;
    const z = FRONT + r * (BACK - FRONT);
    return (z > -0.7 && z < -0.6) || (z > 0.5 && z < 0.6) ? c.light : z > 0.6 ? c.dark : c.suit;
  });
  const ski = paint(body, c.light);
  if (flag) {
    // now every cell of the grid has six points of its own: squares with sharp edges, two cells wide and two rows long
    const col = ski.getAttribute('color');
    for (let i = 0; i < col.count; i++) {
      const cell = Math.floor(i / 6), q = cell % cols, row = Math.floor(cell / cols);
      const k = q === 3 || q === 4 ? ((q + (row >> 1)) % 2 ? c.light : c.dark) : c.dark;
      col.setXYZ(i, k.r, k.g, k.b);
    }
  }
  return ski;
}

/** Curved downhill pole (origin: hand, +y towards the tip). */
/**
 * Davos sledge (about 1.1 m long): two bent wooden runners with a steel band, three pairs of legs with
 * cross bars, seat of slats. Origin on the snow in the middle, −z forwards.
 */
export function sledGeometry(slat: THREE.Color, seat: number) {
  const ash = new THREE.Color(0xc98f4e), dark = new THREE.Color(0x9a6432), steel = new THREE.Color(0x8b939c);
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, l: number, x: number, y: number, z: number, c: THREE.Color, pitch = 0, roll = 0) =>
    parts.push(paint(new RoundedBoxGeometry(w, h, l, 1, Math.min(w, h, l) * 0.25).rotateZ(roll).rotateX(pitch).translate(x, y, z), c));
  // runner: flat on the snow, bent up in front to the height of the seat
  const run: [number, number][] = [[0.5, 0.045], [0.44, 0.02], [0.2, 0.015], [-0.2, 0.015], [-0.36, 0.022], [-0.46, 0.055], [-0.53, 0.115], [-0.565, 0.19], [-0.56, 0.255], [-0.52, seat - 0.02]];
  for (const side of [-1, 1]) {
    const x = side * 0.17;
    for (let i = 1; i < run.length; i++) {
      const [z0, y0] = run[i - 1], [z1, y1] = run[i], l = Math.hypot(z1 - z0, y1 - y0), pitch = Math.atan2(y1 - y0, z0 - z1);
      box(0.024, 0.032, l + 0.012, x, (y0 + y1) / 2 + 0.012, (z0 + z1) / 2, ash, pitch);
      if (i < 8) box(0.02, 0.006, l + 0.006, x, (y0 + y1) / 2 - 0.006, (z0 + z1) / 2, steel, pitch);
    }
    // legs lean inwards a little; the rail below the seat
    for (const z of [0.36, 0.04, -0.28]) box(0.026, seat - 0.06, 0.036, side * 0.158, seat / 2, z, dark, 0, side * 0.09);
  }
  for (const z of [0.36, 0.04, -0.28]) box(0.35, 0.026, 0.034, 0, seat - 0.045, z, dark);
  box(0.36, 0.024, 0.024, 0, seat - 0.02, -0.52, dark);
  // seat: slats along the sledge, the outer ones in the colour of the rider
  [-0.15, -0.09, -0.03, 0.03, 0.09, 0.15].forEach((x, i) => box(0.042, 0.016, 0.98, x, seat - 0.022, -0.04, i === 0 || i === 5 ? slat : ash));
  return merge(parts);
}

export function poleGeometry(c: GearColors) {
  const metal = new THREE.Color(0xaeb6c4);
  // the bend leads the shaft around the body in a tuck
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, 0.22, -0.005), new THREE.Vector3(0, 0.45, -0.045), new THREE.Vector3(0, 0.7, -0.05), new THREE.Vector3(0, 1.08, -0.012),
  ]);
  const shaft = new THREE.TubeGeometry(curve, 24, 0.0085, 8);
  const grip = new THREE.CapsuleGeometry(0.0165, 0.12, 4, 10).translate(0, -0.005, 0);
  const pommel = new THREE.SphereGeometry(0.023, 12, 8).scale(1, 0.6, 1).translate(0, -0.08, 0);
  const basket = new THREE.ConeGeometry(0.034, 0.045, 14).translate(0, 1.0, -0.02);
  return merge([paint(shaft, metal), paint(grip, c.dark), paint(pommel, c.dark), paint(basket, c.suit)]);
}
