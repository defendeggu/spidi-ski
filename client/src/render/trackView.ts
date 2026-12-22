import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCourse, buildTrack, lineOffset, placeDecor, rng, TERRAIN, TRACK_DS, valueNoise2, type Course, type Track, type TrackDef, type Vec3 } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { addGlitter } from './snowMaterial';
import { bannerTexture, flagTexture, grooveTexture, netTexture, snowTexture } from './textures';

/** Trees and rocks are grouped in square blocks of this size (m) for frustum culling. */
const DECOR_BLOCK = 120;
/** How far the terrain mesh reaches beyond the centre line's bounding box (m). */
const MARGIN = 170;
/** direction towards the sun (for the sky, the light and the shadows) */
const SUN = new THREE.Vector3(0.45, 0.62, 0.35).normalize();

/**
 * The 3D world of a piste (concept 4.1 and 9): terrain mesh from the shared height function, the
 * groomed piste on top, safety nets and edge markers, instanced forest and rocks, start and finish
 * arch, gates and kicker markings, sky and distant mountains. One scene for all viewports (splitscreen draws it per camera).
 */
export class TrackView {
  readonly scene = new THREE.Scene();
  readonly track: Track;
  readonly course: Course;
  private sun: THREE.DirectionalLight;
  private disposables: { dispose(): void }[] = [];
  private racingLine: THREE.Line | null = null;
  private trees: THREE.InstancedMesh[] = [];
  /** spectators at the finish: base matrices and phase for the jumping */
  private crowd: { meshes: THREE.InstancedMesh[]; base: THREE.Matrix4[]; phase: number[]; offsets: number[] } | null = null;
  private crowdTime = 0;
  private cheer = 0;

  constructor(
    readonly def: TrackDef,
    course?: Course,
  ) {
    this.track = buildTrack(def);
    const t = this.track;
    this.course = course ?? buildCourse(t, def.disciplines[0] ?? 'abfahrt');
    this.scene.fog = new THREE.Fog(0xd6e6f5, 260, 1500);

    const sky = new Sky();
    sky.scale.setScalar(9000);
    const u = sky.material.uniforms;
    u.turbidity.value = 2.2;
    u.rayleigh.value = 1.1;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.85;
    u.sunPosition.value.copy(SUN);
    this.scene.add(sky);
    this.own(sky.geometry, sky.material);

    this.scene.add(new THREE.HemisphereLight(0xdcecff, 0x7f93b8, 1.25));
    this.sun = new THREE.DirectionalLight(0xfff3df, 2.6);
    this.sun.castShadow = graphics !== 'low';
    const sm = graphics === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -45;
    sc.right = sc.top = 45;
    sc.near = 1;
    sc.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);

    this.buildTerrain(t);
    this.buildPiste(t);
    this.buildNets(t);
    this.buildDecor(t);
    this.buildArches(t);
    this.buildGates(t, this.course);
    if (def.decor.spectators !== 'keine') this.buildFinishArea(t, this.course);
    this.buildKickers(t);
    this.buildMountains(t);
  }

  private own(...items: { dispose(): void }[]) {
    this.disposables.push(...items);
  }

  // ---------------------------------------------------------------- terrain

  private buildTerrain(t: Track) {
    const b = t.bounds();
    const cell = graphics === 'low' ? 6 : graphics === 'medium' ? 4 : 3;
    const x0 = b.x0 - MARGIN, z0 = b.z0 - MARGIN;
    const nx = Math.ceil((b.x1 - b.x0 + 2 * MARGIN) / cell) + 1;
    const nz = Math.ceil((b.z1 - b.z0 + 2 * MARGIN) / cell) + 1;
    const pos = new Float32Array(nx * nz * 3);
    const uv = new Float32Array(nx * nz * 2);
    const col = new Float32Array(nx * nz * 3);
    let rowHint = -1;
    const snow = new THREE.Color(0xffffff), shade = new THREE.Color(0xc9d8ef);
    const c = new THREE.Color();
    for (let j = 0; j < nz; j++) {
      let hint = rowHint;
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * cell, z = z0 + j * cell;
        const h = t.heightAt(x, z, hint);
        hint = h.loc.i;
        if (i === 0) rowHint = hint;
        const k = j * nx + i;
        pos[k * 3] = x;
        pos[k * 3 + 1] = h.y;
        pos[k * 3 + 2] = z;
        uv[k * 2] = x / 14;
        uv[k * 2 + 1] = z / 14;
        // hollows a bit bluer: compare with the piste height at the same place
        const rel = h.y - t.center(h.loc.s).y;
        c.copy(shade).lerp(snow, THREE.MathUtils.clamp(0.55 + rel / 14, 0, 1));
        col.set([c.r, c.g, c.b], k * 3);
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b2 = a + 1, c2 = a + nx, d = c2 + 1;
        idx.push(a, c2, b2, b2, c2, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tex = snowTexture();
    const m = addGlitter(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, vertexColors: true, roughness: 0.92, metalness: 0 }));
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = graphics !== 'low';
    this.scene.add(mesh);
    this.own(g, m, tex);
  }

  // ---------------------------------------------------------------- groomed piste

  private buildPiste(t: Track) {
    // rows every 2 m, every sample on a kicker so the lip stays sharp
    const ds = 2, cols = 10;
    const rowS: number[] = [];
    for (let s = 0; s < t.length; s += ds) rowS.push(s);
    for (const j of t.jumps) for (let s = Math.ceil(j.start); s <= j.end + TRACK_DS; s += TRACK_DS) rowS.push(s);
    rowS.push(t.length);
    const sorted = [...new Set(rowS.map((s) => Math.round(s * 1000) / 1000))].sort((a, b) => a - b);
    const rows = sorted.length;
    const pos = new Float32Array(rows * (cols + 1) * 3);
    const uv = new Float32Array(rows * (cols + 1) * 2);
    for (let r = 0; r < rows; r++) {
      const s = sorted[r];
      const w = t.widthAt(s);
      for (let k = 0; k <= cols; k++) {
        const d = (k / cols - 0.5) * w;
        const p = t.pointAt(s, d);
        const i = r * (cols + 1) + k;
        pos.set([p.x, p.y + 0.03, p.z], i * 3);
        uv.set([d / 5, s / 5], i * 2);
      }
    }
    const idx: number[] = [];
    for (let r = 0; r < rows - 1; r++)
      for (let k = 0; k < cols; k++) {
        const a = r * (cols + 1) + k, b = a + 1, c = a + cols + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tex = grooveTexture();
    const m = addGlitter(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0.6);
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = graphics !== 'low';
    this.scene.add(mesh);
    this.own(g, m, tex);

    // edge markers every 25 m: blue on the right, red on the left (like on real slopes, in the colour of the run)
    const pole = new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5);
    pole.translate(0, 0.8, 0);
    const count = Math.floor(t.length / 25) + 1;
    const mat = new THREE.MeshLambertMaterial({ color: 0x2f6fe0 });
    const inst = new THREE.InstancedMesh(pole, mat, count * 2);
    const mtx = new THREE.Matrix4();
    let n = 0;
    for (let s = 0; s <= t.length; s += 25)
      for (const side of [-1, 1]) {
        const p = t.pointAt(s, (side * t.widthAt(s)) / 2 + side * 0.6);
        mtx.makeTranslation(p.x, p.y, p.z);
        inst.setMatrixAt(n++, mtx);
      }
    inst.count = n;
    this.scene.add(inst);
    this.own(pole, mat);
  }

  // ---------------------------------------------------------------- safety nets

  private buildNets(t: Track) {
    const ds = 4;
    const rows = Math.floor(t.length / ds) + 1;
    const tex = netTexture();
    const m = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
    const postGeo = new THREE.CylinderGeometry(0.06, 0.06, TERRAIN.netHeight + 0.2, 5);
    postGeo.translate(0, (TERRAIN.netHeight + 0.2) / 2, 0);
    const postMat = new THREE.MeshLambertMaterial({ color: 0x3a3f4a });
    const posts = new THREE.InstancedMesh(postGeo, postMat, rows * 2);
    const mtx = new THREE.Matrix4();
    let np = 0;
    for (const side of [-1, 1]) {
      const pos = new Float32Array(rows * 2 * 3);
      const uv = new Float32Array(rows * 2 * 2);
      for (let r = 0; r < rows; r++) {
        const s = Math.min(t.length, r * ds);
        const p = t.pointAt(s, side * t.netOffset(s));
        pos.set([p.x, p.y - 0.1, p.z, p.x, p.y + TERRAIN.netHeight, p.z], r * 6);
        uv.set([s / 1.5, 0, s / 1.5, 1.1], r * 4);
        if (r % 2 === 0) {
          mtx.makeTranslation(p.x, p.y - 0.1, p.z);
          posts.setMatrixAt(np++, mtx);
        }
      }
      const idx: number[] = [];
      for (let r = 0; r < rows - 1; r++) {
        const a = r * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      this.scene.add(new THREE.Mesh(g, m));
      this.own(g);
    }
    posts.count = np;
    this.scene.add(posts);
    this.own(tex, m, postGeo, postMat);
  }

  // ---------------------------------------------------------------- forest and rocks

  private buildDecor(t: Track) {
    const items = placeDecor(t);
    const trees = items.filter((d) => d.kind === 'tree');
    const rocks = items.filter((d) => d.kind === 'rock');
    const tint = (g: THREE.BufferGeometry, hex: number) => {
      const c = new THREE.Color(hex);
      const n = g.getAttribute('position').count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return g;
    };
    const seg = graphics === 'low' ? 6 : 8;
    const parts = [
      tint(new THREE.CylinderGeometry(0.22, 0.32, 1.6, 6).translate(0, 0.8, 0), 0x5b3a22),
      tint(new THREE.ConeGeometry(2.3, 3.6, seg).translate(0, 3.0, 0), 0x24523a),
      tint(new THREE.ConeGeometry(1.8, 3.0, seg).translate(0, 4.6, 0), 0x2b6044),
      tint(new THREE.ConeGeometry(1.2, 2.4, seg).translate(0, 6.0, 0), 0x31694b),
      // snow on the tip
      tint(new THREE.ConeGeometry(0.55, 1.0, seg).translate(0, 6.85, 0), 0xf2f6fc),
    ];
    const treeGeo = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
    parts.forEach((p) => p.dispose());
    const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const r = rng(this.def.seed);
    // one instanced mesh per block of the map: blocks outside a camera's view (or the shadow box) are skipped
    const blocks = <T extends { x: number; z: number }>(items: T[]) => {
      const map = new Map<string, T[]>();
      for (const d of items) {
        const k = `${Math.floor(d.x / DECOR_BLOCK)}:${Math.floor(d.z / DECOR_BLOCK)}`;
        map.set(k, [...(map.get(k) ?? []), d]);
      }
      return [...map.values()];
    };
    for (const group of blocks(trees)) {
      const mesh = new THREE.InstancedMesh(treeGeo, treeMat, group.length);
      group.forEach((d, i) => {
        q.setFromAxisAngle(up, d.rot);
        sc.set(d.scale, d.scale * (0.85 + r() * 0.4), d.scale);
        mtx.compose(new THREE.Vector3(d.x, d.y - 0.2, d.z), q, sc);
        mesh.setMatrixAt(i, mtx);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = graphics !== 'low';
      this.trees.push(mesh);
      this.scene.add(mesh);
    }

    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x7d838f, flatShading: true });
    for (const group of blocks(rocks)) {
      const mesh = new THREE.InstancedMesh(rockGeo, rockMat, group.length);
      group.forEach((d, i) => {
        q.setFromAxisAngle(up, d.rot);
        sc.set(d.scale * 1.3, d.scale * 0.7, d.scale);
        mtx.compose(new THREE.Vector3(d.x, d.y, d.z), q, sc);
        mesh.setMatrixAt(i, mtx);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = graphics !== 'low';
      this.scene.add(mesh);
    }
    this.own(treeGeo, treeMat, rockGeo, rockMat);
  }

  // ---------------------------------------------------------------- start and finish

  private buildArches(t: Track) {
    const arch = (s: number, text: string, bg: string) => {
      const w = t.widthAt(s) + 2;
      const c = t.pointAt(s, 0);
      const tg = t.tangent(s);
      const group = new THREE.Group();
      const postGeo = new THREE.BoxGeometry(0.5, 5, 0.5);
      const postMat = new THREE.MeshLambertMaterial({ color: 0xe8edf5 });
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(postGeo, postMat);
        p.position.set((side * w) / 2, 2.5, 0);
        p.castShadow = true;
        group.add(p);
      }
      const tex = bannerTexture(text, bg);
      const bannerMat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
      const bannerGeo = new THREE.PlaneGeometry(w, w / 5.3);
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(0, 5 + w / 10.6, 0);
      group.add(banner);
      group.position.set(c.x, c.y, c.z);
      // local −Z points downhill, so the front (+Z) of the banner faces the approaching skiers
      group.rotation.y = Math.atan2(-tg.x, -tg.z);
      this.scene.add(group);
      this.own(postGeo, postMat, tex, bannerMat, bannerGeo);
    };
    arch(2, 'START', '#1f4fb8');
    arch(t.length - 35, 'ZIEL', '#d81f2a');

    // start hut behind the start
    const hutGeo = new THREE.BoxGeometry(6, 3.2, 5);
    const hutMat = new THREE.MeshLambertMaterial({ color: 0x8a5a33 });
    const roofGeo = new THREE.ConeGeometry(4.8, 2, 4);
    const roofMat = new THREE.MeshLambertMaterial({ color: 0xf2f6fc });
    const p = t.pointAt(0, 0);
    const tg = t.tangent(0);
    const hut = new THREE.Mesh(hutGeo, hutMat);
    const hx = p.x - tg.x * 9, hz = p.z - tg.z * 9;
    const hy = t.heightAt(hx, hz).y;
    hut.position.set(hx, hy + 1.6, hz);
    hut.rotation.y = Math.atan2(-tg.x, -tg.z);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(hx, hy + 4.2, hz);
    roof.rotation.y = hut.rotation.y + Math.PI / 4;
    hut.castShadow = roof.castShadow = true;
    this.scene.add(hut, roof);
    this.own(hutGeo, hutMat, roofGeo, roofMat);
  }

  // ---------------------------------------------------------------- gates

  /** Downhill gates: two pairs of poles with a flag panel between them, red (blue in the giant slalom every second gate). */
  private buildGates(t: Track, course: Course) {
    if (course.gates.length === 0) return;
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6).translate(0, 0.95, 0);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0xf4f6fa });
    const flagGeo = new THREE.PlaneGeometry(0.9, 0.75).translate(0, 1.4, 0);
    const red = flagTexture('#d8222e'), blue = flagTexture('#1f56c8');
    const redMat = new THREE.MeshLambertMaterial({ map: red, side: THREE.DoubleSide });
    const blueMat = new THREE.MeshLambertMaterial({ map: blue, side: THREE.DoubleSide });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, course.gates.length * 4);
    const mtx = new THREE.Matrix4();
    let n = 0;
    course.gates.forEach((g, i) => {
      const tg = t.tangent(g.s);
      const yaw = Math.atan2(-tg.x, -tg.z);
      const mat = course.discipline === 'riesenslalom' && i % 2 ? blueMat : redMat;
      for (const side of [-1, 1]) {
        // the panel faces uphill; its poles stand 0.45 m apart across the piste
        const d = g.d + side * (g.width / 2);
        for (const off of [-0.45, 0.45]) {
          const p = t.pointAt(g.s, d + side * off);
          mtx.makeTranslation(p.x, p.y, p.z);
          poles.setMatrixAt(n++, mtx);
        }
        const c = t.pointAt(g.s, d);
        const flag = new THREE.Mesh(flagGeo, mat);
        flag.position.set(c.x, c.y, c.z);
        flag.rotation.y = yaw;
        flag.castShadow = graphics !== 'low';
        this.scene.add(flag);
      }
    });
    poles.count = n;
    this.scene.add(poles);
    this.own(poleGeo, poleMat, flagGeo, red, blue, redMat, blueMat);
  }

  // ---------------------------------------------------------------- finish area

  /**
   * Spectators behind the nets on both sides of the finish line (concept 4.1), in rows, in colourful
   * jackets with caps; banners on the nets. They jump and cheer when somebody comes in (see animate).
   */
  private buildFinishArea(t: Track, course: Course) {
    const r = rng(this.def.seed + 4242);
    const jackets = [0xe8202a, 0x1f6fe0, 0x1fa64a, 0xf5b31a, 0xff7a1a, 0x8b3fd9, 0xf4f6fa, 0x1b1f2a, 0xe83f8c];
    const skins = [0xf1c7a5, 0xe0ac86, 0xc68a62, 0x8d5a3b];
    const place: { x: number; y: number; z: number; yaw: number; jacket: number; skin: number; cap: number }[] = [];
    const rows = graphics === 'low' ? 2 : 3;
    for (let s = course.finishS - 40; s <= course.finishS + 22; s += 1.1)
      for (const side of [-1, 1])
        for (let row = 0; row < rows; row++) {
          if (r() < 0.22) continue;
          const d = side * (t.netOffset(s) + 1.6 + row * 1.2 + r() * 0.4);
          const p = t.pointAt(s + (r() - 0.5) * 0.6, d);
          const y = t.heightAt(p.x, p.z).y;
          // look towards the piste
          const tg = t.tangent(s);
          const yaw = Math.atan2(-tg.x, -tg.z) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.6;
          place.push({ x: p.x, y, z: p.z, yaw, jacket: jackets[Math.floor(r() * jackets.length)], skin: skins[Math.floor(r() * skins.length)], cap: jackets[Math.floor(r() * jackets.length)] });
        }
    const body = new THREE.CylinderGeometry(0.2, 0.25, 1.15, 7).translate(0, 0.58 + 0.45, 0);
    const legs = new THREE.CylinderGeometry(0.16, 0.14, 0.5, 6).translate(0, 0.25, 0);
    const torso = mergeGeometries([body, legs])!;
    body.dispose();
    legs.dispose();
    const head = new THREE.SphereGeometry(0.14, 10, 8).translate(0, 1.78, 0);
    const cap = new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.8, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const meshes = [torso, head, cap].map((g) => new THREE.InstancedMesh(g, mat, place.length));
    const base: THREE.Matrix4[] = [];
    const c = new THREE.Color();
    place.forEach((p, i) => {
      const m = new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
      base.push(m);
      meshes.forEach((mesh, k) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.set(k === 0 ? p.jacket : k === 1 ? p.skin : p.cap));
      });
    });
    for (const mesh of meshes) {
      mesh.computeBoundingSphere();
      mesh.castShadow = graphics === 'high';
      this.scene.add(mesh);
    }
    this.crowd = { meshes, base, phase: place.map(() => r() * Math.PI * 2), offsets: place.map(() => 0) };
    this.own(torso, head, cap, mat);

    // banners on the nets along the finish area (no brands: the game's own name and the finish)
    const tex = bannerTexture('SPIDI SKI', '#1f4fb8');
    const tex2 = bannerTexture('ZIEL', '#d81f2a');
    const bm = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
    const bm2 = new THREE.MeshLambertMaterial({ map: tex2, side: THREE.DoubleSide });
    const bg = new THREE.PlaneGeometry(5.3, 1).translate(0, 0.6, 0);
    let k = 0;
    for (let s = course.finishS - 36; s <= course.finishS + 20; s += 6, k++)
      for (const side of [-1, 1]) {
        const p = t.pointAt(s, side * (t.netOffset(s) - 0.15));
        const tg = t.tangent(s);
        const banner = new THREE.Mesh(bg, k % 3 === 1 ? bm2 : bm);
        banner.position.set(p.x, p.y, p.z);
        // the printed front faces the piste on both sides
        banner.rotation.y = Math.atan2(-tg.x, -tg.z) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        this.scene.add(banner);
      }
    this.own(tex, tex2, bm, bm2, bg);
  }

  /** Once per frame: the spectators bob, and jump while `cheer` (0..1) is up after an arrival. */
  animate(dt: number, cheer = 0) {
    this.crowdTime += dt;
    this.cheer = Math.max(cheer, this.cheer - dt * 0.4);
    const c = this.crowd;
    if (!c) return;
    const m = new THREE.Matrix4();
    c.base.forEach((b, i) => {
      const w = Math.sin(this.crowdTime * (2 + this.cheer * 6) + c.phase[i]);
      const hop = (0.03 + this.cheer * 0.25) * Math.max(0, w);
      m.copy(b);
      m.elements[13] += hop;
      for (const mesh of c.meshes) mesh.setMatrixAt(i, m);
    });
    for (const mesh of c.meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- kickers

  /** Blue dye lines across the piste at the start of the ramp and at the lip (like on real race pistes). */
  private buildKickers(t: Track) {
    if (t.jumps.length === 0) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a62d8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const geos: THREE.BufferGeometry[] = [];
    const strip = (s: number, len: number) => {
      const cols = 10;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let k = 0; k <= cols; k++) {
        const d = (k / cols - 0.5) * t.widthAt(s);
        for (const ds of [0, len]) {
          const p = t.pointAt(s + ds, d);
          pos.push(p.x, p.y + 0.05, p.z);
        }
        if (k < cols) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      geos.push(g);
    };
    for (const j of t.jumps) {
      strip(j.start, 0.5);
      strip(j.lip - 0.6, 0.55);
    }
    for (const g of geos) {
      this.scene.add(new THREE.Mesh(g, mat));
      this.own(g);
    }
    this.own(mat);
  }

  // ---------------------------------------------------------------- mountains on the horizon

  /**
   * Bergpanorama (concept 9): three rings of ridgelines around the piste, the nearest darker with snow on
   * the peaks, the farther ones lighter and bluer (haze). Ridged noise gives sharp summits.
   */
  private buildMountains(t: Track) {
    const b = t.bounds();
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const seed = this.def.seed + 99;
    const seg = graphics === 'low' ? 120 : 220;
    const layers = [
      { dist: 2600, base: 260, amp: 820, rock: 0x7f93ad, snow: 0xf4f8fd, haze: 0.15, freq: 5 },
      { dist: 3600, base: 380, amp: 1050, rock: 0x98aac2, snow: 0xeef4fb, haze: 0.45, freq: 4 },
      { dist: 4800, base: 500, amp: 1250, rock: 0xb4c4d8, snow: 0xeaf1fa, haze: 0.7, freq: 3 },
    ];
    const sky = new THREE.Color(0xd6e6f5);
    const geos: THREE.BufferGeometry[] = [];
    const floor = b.y0 - 400;
    layers.forEach((L, li) => {
      const pos: number[] = [];
      const col: number[] = [];
      const idx: number[] = [];
      const rock = new THREE.Color(L.rock).lerp(sky, L.haze);
      const snow = new THREE.Color(L.snow).lerp(sky, L.haze * 0.6);
      const ridge = (u: number) => {
        // ridged multi-octave noise around the ring (u = 0..1, seamless via a circle in noise space)
        let h = 0, a = 1, f = L.freq;
        for (let o = 0; o < 4; o++) {
          const ang = u * Math.PI * 2;
          // valueNoise2 works in metres (cells of 70 m): scale the unit circle up
          const n = valueNoise2(seed + li * 31 + o, Math.cos(ang) * f * 70, Math.sin(ang) * f * 70);
          h += (1 - Math.abs(n)) ** 2 * a;
          a *= 0.5;
          f *= 2.1;
        }
        return h / 1.9;
      };
      // three vertices per column: foot (hazy), snow line, crest; snow above the snow line
      const foot = rock.clone().lerp(sky, 0.35);
      const snowLine = b.y0 + L.base + L.amp * 0.42;
      for (let i = 0; i <= seg; i++) {
        const u = i / seg;
        const ang = u * Math.PI * 2;
        const x = cx + Math.sin(ang) * L.dist, z = cz + Math.cos(ang) * L.dist;
        const top = b.y0 + L.base + ridge(u) * L.amp;
        const mid = Math.min(top, snowLine);
        // how far the crest reaches above the snow line decides how white it is
        const white = Math.min(1, Math.max(0, (top - snowLine) / (L.amp * 0.18)));
        const crest = rock.clone().lerp(snow, white);
        pos.push(x, floor, z, x, mid, z, x, top, z);
        col.push(foot.r, foot.g, foot.b, rock.r, rock.g, rock.b, crest.r, crest.g, crest.b);
        if (i < seg) {
          const k = i * 3;
          idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      geos.push(g);
    });
    const merged = mergeGeometries(geos)!;
    geos.forEach((g) => g.dispose());
    // unlit: the panorama is a backdrop, its shading comes from the colours
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(merged, m);
    mesh.renderOrder = -1;
    this.scene.add(mesh);
    this.own(merged, m);
  }

  // ---------------------------------------------------------------- per frame

  /** Trees cast shadows (off with 3–4 players on the medium level: one shadow pass per viewport). */
  setTreeShadows(on: boolean) {
    for (const t of this.trees) t.castShadow = on && graphics !== 'low';
  }

  /** The shadow box follows the focus (called per viewport with that player's position). */
  update(focus: Vec3) {
    this.sun.position.set(focus.x + SUN.x * 150, focus.y + SUN.y * 150, focus.z + SUN.z * 150);
    this.sun.target.position.set(focus.x, focus.y, focus.z);
  }

  /** Debug: the racing line through the gates (the bot follows it). */
  showRacingLine(on: boolean) {
    if (on && !this.racingLine) {
      const t = this.track;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= t.length; s += 2) {
        const p = t.pointAt(s, lineOffset(this.course, s));
        pts.push(new THREE.Vector3(p.x, p.y + 0.15, p.z));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      this.racingLine = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff2fa0 }));
      this.scene.add(this.racingLine);
    } else if (!on && this.racingLine) {
      this.scene.remove(this.racingLine);
      this.racingLine.geometry.dispose();
      (this.racingLine.material as THREE.Material).dispose();
      this.racingLine = null;
    }
  }

  dispose() {
    this.showRacingLine(false);
    // per instance buffers and the shadow map are not covered by geometry and material
    this.scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.sun.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}
