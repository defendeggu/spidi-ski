import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCourse, buildTrack, FAIR, GATE_PANEL, GATE_PANEL_HEIGHT, GATE_POLE_HEIGHT, lineOffset, placeDecor, rng, TERRAIN, type Conditions, type Course, type Track, type TrackDef, type Vec3 } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { atmosphere, type Atmosphere } from './atmosphere';
import { buildMountains, buildSky, sunDirection } from './landscape';
import { Floodlights } from './floodlights';
import { floodLamps, floodLight } from './floodPlan';
import { Snowfall } from './snowfall';
import { FinishArea, inFinishArea, STAND_DEPTH } from './finishArea';
import { finishLoop } from './finishPlan';
import { Fans } from './fans';
import { Helicopter } from './helicopter';
import { heliPad, PAD_RADIUS, type Pad } from './heliPad';
import { Landmarks } from './landmarks';
import { ChairLift } from './chairLift';
import { Sights } from './sights';
import { Wildlife } from './wildlife';
import { ParkRails } from './parkRails';
import { crossStrip, pisteGeometry } from './pisteGeometry';
import { snowMaterial } from './snowMaterial';
import { StartHouse } from './startHouse';
import { bannerTexture, flagTexture, grooveTexture, netTexture, snowTexture } from './textures';

/** Trees and rocks are grouped in square blocks of this size (m) for frustum culling. */
const DECOR_BLOCK = 120;
/** How far the terrain mesh reaches beyond the centre line's bounding box (m). */
const MARGIN = 170;
/** the ground is drawn in squares of this many cells */
const TILE = 48;
/** dye lines beside the racing line (m): distance from it, width, length of a dash and of the gap */
const DYE_SIDE = 6;
const DYE_WIDTH = 0.24;
const DYE_DASH = 5;
const DYE_GAP = 4;
/** brightness at night of the mountains and of things beyond the floodlight, of snow dust and tracks */
const MOONLIT = 0.05;
const BEYOND = 0.22;
const UNLIT = 0.62;
/** the red line at the finish (m along the piste) */
const FINISH_LINE = 2;

/** Flags and banners: the sun shines through the cloth, bright also when seen against the light. */
const cloth = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.55 });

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
  /** direction towards the sun (for the sky, the light and the shadows) */
  readonly sunDir: THREE.Vector3;
  private disposables: { dispose(): void }[] = [];
  private mapLine: THREE.Line | null = null;
  private racingLine: THREE.Line | null = null;
  private trees: THREE.InstancedMesh[] = [];
  private finish: FinishArea | null = null;
  wildlife: Wildlife | null = null;
  fans: Fans | null = null;
  private lift: ChairLift | null = null;
  private house: StartHouse | null = null;
  private crowdTime = 0;
  /** the rescue helicopter waits here; the film with the rescue borrows it */
  private readonly pad: Pad;
  readonly heli: Helicopter;
  readonly air: Atmosphere;
  private readonly night: boolean;
  private snowfall: Snowfall | null = null;

  constructor(
    readonly def: TrackDef,
    course?: Course,
    readonly conditions: Conditions = FAIR,
  ) {
    this.night = conditions.light === 'nacht';
    const air = (this.air = atmosphere(conditions));
    this.track = buildTrack(def);
    const t = this.track;
    this.course = course ?? buildCourse(t, def.disciplines[0] ?? 'abfahrt');
    this.pad = heliPad(t, this.course);
    this.scene.fog = new THREE.FogExp2(air.horizon, air.haze);
    this.sunDir = sunDirection(t, air.sun.up);
    const sky = buildSky(t, this.sunDir, air);
    this.scene.add(sky.mesh);
    this.own(sky.geometry, sky.material);

    this.scene.add(new THREE.HemisphereLight(air.hemi.sky, air.hemi.ground, air.hemi.power));
    this.sun = new THREE.DirectionalLight(air.sun.color, air.sun.power);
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
    if (!def.park) this.buildDyeLines(t, this.course);
    if (t.rails.length) {
      const rails = new ParkRails(t);
      this.scene.add(rails.group);
      this.own(rails);
    }
    if (def.decor.spectators !== 'keine') {
      this.finish = new FinishArea(t, this.course, def.seed);
      this.scene.add(this.finish.group);
      this.own(this.finish);
      this.fans = new Fans(t, this.course, this.sunDir);
      this.scene.add(this.fans.group);
      this.own(this.fans);
      this.buildBanners(t, this.course);
    }
    this.buildKickers(t);
    this.buildFinishLine(t, this.course);
    this.heli = this.buildHelicopter(t);
    const sights = new Sights(t, this.course, this.pad, this.night ? BEYOND : 1);
    this.scene.add(sights.group);
    this.own(sights);
    if (def.geo?.lift) {
      this.lift = new ChairLift(t, def.geo.lift);
      this.scene.add(this.lift.group);
      if (this.night) this.darken(this.lift.group);
      this.own(this.lift);
    }
    if (t.landmarks.length) {
      const marks = new Landmarks(t);
      this.scene.add(marks.group);
      this.own(marks);
    }
    if (this.night) {
      const lights = new Floodlights(t, floodLamps(t, this.course, this.pad), air.haze);
      this.scene.add(lights.group);
      this.own(lights);
    }
    if (air.flakes) {
      this.snowfall = new Snowfall(new THREE.Color(0xffffff).multiplyScalar(this.unlit));
      this.scene.add(this.snowfall.points);
      this.own(this.snowfall);
    }
  }

  /** brightness of what the scene does not light: snow dust, flakes, tracks */
  get unlit() {
    return this.night ? UNLIT : 1;
  }

  /** Things beyond the floodlight. */
  private darken(group: THREE.Object3D) {
    const done = new Set<THREE.Material>();
    group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
      if (!m?.color || done.has(m)) return;
      done.add(m);
      m.color.multiplyScalar(BEYOND);
    });
  }

  /** Brightness of a tree or a rock: at night the light of the lamps where it stands. */
  private lit(x: number, z: number) {
    const loc = this.track.locate(x, z);
    return floodLight(this.track, this.course, loc.s, loc.d, loc.beyond);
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
    // nearest sample of the centre line per coarse square: a real piste may bend back towards itself
    const coarse = 24, bx = Math.ceil(((nx - 1) * cell) / coarse) + 1;
    const near = Array.from({ length: bx * (Math.ceil(((nz - 1) * cell) / coarse) + 1) }, (_, k) => t.locate(x0 + ((k % bx) + 0.5) * coarse, z0 + (Math.floor(k / bx) + 0.5) * coarse).i);
    const snow = new THREE.Color(0xffffff), shade = new THREE.Color(0xc9d8ef);
    const c = new THREE.Color();
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * cell, z = z0 + j * cell;
        const h = t.heightAt(x, z, near[Math.floor((j * cell) / coarse) * bx + Math.floor((i * cell) / coarse)]);
        const k = j * nx + i;
        pos[k * 3] = x;
        // under the groomed piste the coarse ground stays out of the way
        const under = !h.loc.beyond && Math.abs(h.loc.d) < t.widthAt(h.loc.s) / 2 - cell * 1.5;
        // … a kicker that covers only a part of the width is not in it: between two points it would stick out
        pos[k * 3 + 1] = under ? h.y - t.narrowKick(h.loc.s, h.loc.d) - 0.5 : h.y;
        pos[k * 3 + 2] = z;
        uv[k * 2] = x / 14;
        uv[k * 2 + 1] = z / 14;
        // hollows a bit bluer: compare with the piste height at the same place
        const rel = h.y - t.center(h.loc.s).y;
        c.copy(shade).lerp(snow, THREE.MathUtils.clamp(0.55 + rel / 14, 0, 1));
        if (this.night) c.multiplyScalar(floodLight(t, this.course, h.loc.s, h.loc.d, h.loc.beyond));
        col.set([c.r, c.g, c.b], k * 3);
      }
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    // square after square, so each is a range of the index with its own bounding sphere
    const tiles: { start: number; count: number }[] = [];
    let n = 0;
    for (let tj = 0; tj < nz - 1; tj += TILE)
      for (let ti = 0; ti < nx - 1; ti += TILE) {
        const start = n;
        for (let j = tj; j < Math.min(nz - 1, tj + TILE); j++)
          for (let i = ti; i < Math.min(nx - 1, ti + TILE); i++) {
            const a = j * nx + i, b2 = a + 1, c2 = a + nx, d = c2 + 1;
            idx.set([a, c2, b2, b2, c2, d], n);
            n += 6;
          }
        tiles.push({ start, count: n - start });
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const tex = snowTexture();
    const m = snowMaterial('fresh', { color: 0xffffff, map: tex, vertexColors: true, roughness: 0.92 });
    for (const { start, count } of tiles) {
      // the squares share all buffers; only what a camera sees is drawn
      const part = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) part.setAttribute(name, a);
      part.setIndex(g.index);
      part.setDrawRange(start, count);
      const box = new THREE.Box3(), v = new THREE.Vector3();
      for (let k = start; k < start + count; k++) box.expandByPoint(v.fromArray(pos, idx[k] * 3));
      part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(part, m);
      mesh.receiveShadow = graphics !== 'low';
      // after the piste, which hides a good part of it
      mesh.renderOrder = 1;
      this.scene.add(mesh);
      this.own(part);
    }
    this.own(g, m, tex);

    const far = buildMountains(t, this.def.seed, { x0, x1: x0 + (nx - 1) * cell, z0, z1: z0 + (nz - 1) * cell }, this.night ? MOONLIT : 1);
    this.scene.add(far.mesh);
    this.own(far.geometry, far.material);
  }

  // ---------------------------------------------------------------- groomed piste

  private buildPiste(t: Track) {
    const g = pisteGeometry(t, this.night ? (s, d) => floodLight(t, this.course, s, d) : undefined);
    const tex = grooveTexture();
    // uv is in metres, one tile of the texture covers 5 m
    tex.repeat.set(1 / 5, 1 / 5);
    const m = snowMaterial('piste', { map: tex, vertexColors: this.night, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'piste';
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
    this.buildEndNet(t, m, tex);
    posts.count = np;
    this.scene.add(posts);
    this.own(tex, m, postGeo, postMat);
  }

  /** The nets of both sides go on behind the finish and meet in a half circle (Track.runout). */
  private buildEndNet(t: Track, m: THREE.Material, tex: THREE.Texture) {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const at = finishLoop(t, 0);
    const n = Math.ceil(at.length / 3);
    for (let i = 0; i <= n; i++) {
      const p = at.point((i / n) * at.length);
      const y = t.heightAt(p.x, p.z).y;
      pos.push(p.x, y - 0.1, p.z, p.x, y + TERRAIN.netHeight, p.z);
      const u = ((i / n) * at.length) / 1.5;
      uv.push(u, 0, u, 1.1);
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.scene.add(new THREE.Mesh(g, m));
    this.own(g, tex);
  }

  // ---------------------------------------------------------------- forest and rocks

  private buildDecor(t: Track) {
    // room for the grandstands and the helicopter
    const items = placeDecor(t).filter((d) => {
      if (this.nearPad(t, d.x, d.z)) return false;
      const loc = t.locate(d.x, d.z);
      return !inFinishArea(this.course, loc.s) || Math.abs(loc.d) > t.netOffset(loc.s) + STAND_DEPTH;
    });
    const trees = items.filter((d) => d.kind === 'tree');
    this.wildlife = new Wildlife(t, this.course, this.pad, items);
    this.scene.add(this.wildlife.group);
    this.own(this.wildlife);
    if (this.night) this.darken(this.wildlife.group);
    const rocks = items.filter((d) => d.kind === 'rock');
    const tint = (g: THREE.BufferGeometry, hex: number) => {
      const c = new THREE.Color(hex);
      const n = g.getAttribute('position').count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return g;
    };
    // a layer of branches: star-shaped cone, green below, snow lying towards the trunk
    const branches = (radius: number, h: number, y: number, hex: number, twist: number) => {
      const seg = graphics === 'low' ? 8 : graphics === 'medium' ? 10 : 14;
      const g = new THREE.ConeGeometry(radius, h, seg, graphics === 'low' ? 1 : 2, true).rotateY(twist);
      const p = g.getAttribute('position');
      const col = new Float32Array(p.count * 3), green = new THREE.Color(hex), snow = new THREE.Color(0xe6eefa), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const k = (h / 2 - p.getY(i)) / h, tip = (i % (seg + 1)) % 2 === 0;
        const w = tip ? 1 : 0.7;
        p.setXYZ(i, p.getX(i) * w, p.getY(i) - (tip ? 0.32 * k : 0), p.getZ(i) * w);
        c.copy(green).lerp(snow, k < 0.25 ? 0.55 : k < 0.75 ? (tip ? 0.62 : 0.18) : tip ? 0.3 : 0);
        col.set([c.r, c.g, c.b], i * 3);
      }
      g.translate(0, y, 0);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      return g;
    };
    const parts = [
      tint(new THREE.CylinderGeometry(0.16, 0.3, 1.8, 6).translate(0, 0.9, 0), 0x4a3223),
      branches(2.35, 2.9, 2.6, 0x1d4434, 0),
      branches(1.95, 2.6, 3.9, 0x214c39, 0.3),
      branches(1.5, 2.3, 5.1, 0x25533e, 0.7),
      branches(1.0, 2.0, 6.2, 0x2a5a44, 0.1),
      branches(0.5, 1.5, 7.2, 0x305f4a, 0.5),
    ];
    // larch in winter: slender, without needles, thin brown twigs one sees through
    const bare = [
      tint(new THREE.CylinderGeometry(0.05, 0.27, 9.4, 6).translate(0, 4.7, 0), 0x6a4a35),
      ...[2.6, 3.5, 4.4, 5.3, 6.1, 6.9, 7.7, 8.4].flatMap((y, i) => Array.from({ length: 6 }, (_, k) => {
        const len = 2 - i * 0.2, a = k * (Math.PI / 3) + i * 0.8;
        return tint(new THREE.ConeGeometry(0.17, len, 3).rotateZ(-Math.PI / 2 - 0.16).translate(len / 2, 0, 0).rotateY(a).translate(0, y, 0), k % 3 ? 0x9a6f49 : 0xb79a80);
      })),
    ];
    const [treeGeo, larchGeo] = [parts, bare].map((list) => {
      const g = mergeGeometries(list.map((p) => p.toNonIndexed()))!;
      list.forEach((p) => p.dispose());
      return g;
    });
    const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const r = rng(this.def.seed), shade = new THREE.Color();
    // one instanced mesh per block of the map: blocks outside a camera's view (or the shadow box) are skipped
    const blocks = <T extends { x: number; z: number }>(items: T[]) => {
      const map = new Map<string, T[]>();
      for (const d of items) {
        const k = `${Math.floor(d.x / DECOR_BLOCK)}:${Math.floor(d.z / DECOR_BLOCK)}`;
        map.set(k, [...(map.get(k) ?? []), d]);
      }
      return [...map.values()];
    };
    for (const group of [...blocks(trees.filter((d) => !d.larch)), ...blocks(trees.filter((d) => d.larch))]) {
      const mesh = new THREE.InstancedMesh(group[0].larch ? larchGeo : treeGeo, treeMat, group.length);
      group.forEach((d, i) => {
        q.setFromAxisAngle(up, d.rot);
        sc.set(d.scale, d.scale * (0.85 + r() * 0.4), d.scale);
        mtx.compose(new THREE.Vector3(d.x, d.y - 0.2, d.z), q, sc);
        mesh.setMatrixAt(i, mtx);
        if (this.night) mesh.setColorAt(i, shade.setScalar(this.lit(d.x, d.z)));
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
        if (this.night) mesh.setColorAt(i, shade.setScalar(this.lit(d.x, d.z)));
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = graphics !== 'low';
      this.scene.add(mesh);
    }
    this.own(treeGeo, larchGeo, treeMat, rockGeo, rockMat);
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
      const bannerMat = cloth(tex);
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
    arch(t.length - 35, 'ZIEL', '#d81f2a');
  }

  /** Start house with a box for every skier (lateral positions in metres). */
  buildStart(lanes: readonly number[]) {
    this.house = new StartHouse(this.track, lanes);
    this.scene.add(this.house.group);
    this.own(this.house);
  }

  /** Start bars and clock: seconds left to the start signal, 0 = free. */
  showStart(left: number, dt: number) {
    this.house?.show(left, dt);
  }

  // ---------------------------------------------------------------- gates

  /** arrows over the next gate, shown per viewport (showNextGate) */
  private marker = new THREE.Group();

  /**
   * Gates: two pairs of poles with a small panel between them, lower than the skiers, red (blue in the giant
   * slalom every second gate), and a dye line on the snow from side to side. The panels stand outside of the
   * passage, so the visible gap is the one that counts.
   */
  private buildGates(t: Track, course: Course) {
    if (course.gates.length === 0) return;
    const poleGeo = new THREE.CylinderGeometry(0.02, 0.02, GATE_POLE_HEIGHT, 8).translate(0, GATE_POLE_HEIGHT / 2, 0);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0xf4f6fa });
    const flagGeo = new THREE.PlaneGeometry(GATE_PANEL, GATE_PANEL_HEIGHT).translate(0, GATE_POLE_HEIGHT - GATE_PANEL_HEIGHT / 2 - 0.04, 0);
    const red = flagTexture('#e8202c'), blue = flagTexture('#1f56c8');
    const redMat = cloth(red);
    const blueMat = cloth(blue);
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, course.gates.length * 4);
    const mtx = new THREE.Matrix4();
    let n = 0;
    course.gates.forEach((g, i) => {
      const tg = t.tangent(g.s);
      const yaw = Math.atan2(-tg.x, -tg.z);
      const mat = course.discipline === 'riesenslalom' && i % 2 ? blueMat : redMat;
      for (const side of [-1, 1]) {
        // the panel faces uphill between its two poles
        const d = g.d + side * (g.width / 2 + GATE_PANEL / 2);
        for (const off of [-GATE_PANEL / 2, GATE_PANEL / 2]) {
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

    const arrow = new THREE.ConeGeometry(0.34, 0.8, 4).rotateX(Math.PI).translate(0, 0.4, 0);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffc928, fog: false, toneMapped: false });
    this.marker.add(new THREE.Mesh(arrow, arrowMat), new THREE.Mesh(arrow, arrowMat));
    this.marker.visible = false;
    this.scene.add(this.marker);
    this.own(arrow, arrowMat);
  }

  /** Arrows over both sides of a player's next gate; they keep a readable size in the distance. null: none. */
  showNextGate(index: number | null, camera: THREE.Vector3) {
    const g = index === null ? undefined : this.course.gates[index];
    this.marker.visible = !!g;
    if (!g) return;
    this.marker.children.forEach((a, k) => {
      const p = this.track.pointAt(g.s, g.d + (k ? 1 : -1) * (g.width / 2 + GATE_PANEL / 2));
      const size = Math.min(5, Math.max(1, Math.hypot(p.x - camera.x, p.z - camera.z) / 24));
      a.scale.setScalar(size);
      a.position.set(p.x, p.y + GATE_POLE_HEIGHT + 0.25 + Math.sin(this.crowdTime * 5) * 0.12 * size, p.z);
      a.rotation.y = this.crowdTime * 1.6;
    });
  }

  /** Dye on the snow like on real race pistes: dashed blue lines along the course, a line across every gate. */
  private buildDyeLines(t: Track, course: Course) {
    const strips = (list: [number, number, number, number][], color: number) => {
      // each strip: s0, d0 → s1, d1; subdivided so it follows the ground
      const pos: number[] = [], idx: number[] = [];
      for (const [s0, d0, s1, d1] of list) {
        const n = Math.max(1, Math.ceil(Math.hypot(s1 - s0, d1 - d0) / 1.5));
        const l = Math.hypot(s1 - s0, d1 - d0), ox = (-(d1 - d0) / l) * DYE_WIDTH / 2, oy = ((s1 - s0) / l) * DYE_WIDTH / 2;
        for (let i = 0; i <= n; i++) {
          const s = s0 + ((s1 - s0) * i) / n, d = d0 + ((d1 - d0) * i) / n;
          for (const k of [-1, 1]) {
            const p = t.pointAt(s + ox * k, d + oy * k);
            pos.push(p.x, p.y + 0.045, p.z);
          }
          if (i < n) {
            const a = pos.length / 3 - 2;
            idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = graphics !== 'low';
      this.scene.add(mesh);
      this.own(g, m);
    };
    const side: [number, number, number, number][] = [];
    for (let s = 14; s < course.finishS - 8; s += DYE_DASH + DYE_GAP)
      for (const k of [-1, 1]) {
        const at = (x: number) => {
          const max = t.widthAt(x) / 2 - 1;
          return Math.min(max, Math.max(-max, lineOffset(course, x) + k * DYE_SIDE));
        };
        side.push([s, at(s), s + DYE_DASH, at(s + DYE_DASH)]);
      }
    strips(side, 0x2f6fe0);
    if (course.gates.length) strips(course.gates.map((g) => [g.s, g.d - g.width / 2, g.s, g.d + g.width / 2]), 0xd8222e);
  }

  // ---------------------------------------------------------------- finish area

  /** Banners on the nets along the finish area. */
  private buildBanners(t: Track, course: Course) {
    // banners on the nets along the finish area (no brands: the game's own name and the finish)
    const tex = bannerTexture('SPIDI SKI', '#1f4fb8');
    const tex2 = bannerTexture('ZIEL', '#d81f2a');
    const bm = cloth(tex);
    const bm2 = cloth(tex2);
    const bg = new THREE.PlaneGeometry(5.3, 1).translate(0, 0.6, 0);
    let k = 0;
    const loop = finishLoop(t, -0.15), n = Math.floor(loop.length / 6);
    for (let i = 0; i < n; i++, k++) {
      const p = loop.point(((i + 0.5) / n) * loop.length);
      const banner = new THREE.Mesh(bg, k % 3 === 1 ? bm2 : bm);
      banner.position.set(p.x, t.heightAt(p.x, p.z).y, p.z);
      banner.rotation.y = Math.atan2(-p.out.x, -p.out.z);
      this.scene.add(banner);
    }
    for (let s = course.finishS - 36; s < t.length; s += 6, k++)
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

  /** Once per frame: spectators and flags (see FinishArea.animate), animals that shy at the skiers. */
  animate(dt: number, cheer = 0, near = 0, away = 0, skiers: readonly Vec3[] = []) {
    this.wildlife?.animate(dt, skiers);
    this.lift?.animate(dt);
    this.snowfall?.update(dt);
    this.crowdTime += dt;
    this.finish?.animate(dt, cheer, near, away);
    this.fans?.animate(dt, this.finish?.excitement ?? 0, skiers);
  }

  // ---------------------------------------------------------------- finish line, helicopter

  /** The red line on the snow under the finish banner: here the clock stops. */
  private buildFinishLine(t: Track, course: Course) {
    const g = crossStrip(t, course.finishS - FINISH_LINE / 2, FINISH_LINE);
    g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ color: 0xe01822, emissive: 0xe01822, emissiveIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'finish-line';
    mesh.receiveShadow = graphics !== 'low';
    this.scene.add(mesh);
    this.own(g, m);
  }

  /** No trees on the landing pad, nor between it and the piste: everybody shall see it. */
  private nearPad(t: Track, x: number, z: number) {
    const p = this.pad;
    if (Math.hypot(x - p.x, z - p.z) < PAD_RADIUS + 5) return true;
    const loc = t.locate(x, z);
    return Math.sign(loc.d) === p.side && Math.abs(loc.d) < Math.abs(t.locate(p.x, p.z).d) && loc.s > p.s - 45 && loc.s < p.s + PAD_RADIUS;
  }

  /** Rescue helicopter on a pad of packed snow beside the piste. */
  private buildHelicopter(t: Track) {
    const p = this.pad, heli = new Helicopter(this.air), tg = t.tangent(p.s);
    // shows its side to those who come down
    heli.group.position.set(p.x, p.y, p.z);
    heli.group.rotation.y = Math.atan2(-tg.x, -tg.z) + p.side * 1.15;
    const h = p.y - p.low + 1.5;
    const base = new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS + h * 0.55, h, 32).translate(p.x, p.y - h / 2 - 0.02, p.z);
    const ring = new THREE.RingGeometry(PAD_RADIUS - 0.9, PAD_RADIUS - 0.5, 40).rotateX(-Math.PI / 2).translate(p.x, p.y + 0.02, p.z);
    const snow = new THREE.MeshLambertMaterial({ color: 0xf3f6fc }), paint = new THREE.MeshLambertMaterial({ color: 0xff7a1a });
    for (const [g, m] of [[base, snow], [ring, paint]] as const) {
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = graphics !== 'low';
      this.scene.add(mesh);
    }
    this.scene.add(heli.group);
    this.own(heli, base, ring, snow, paint);
    return heli;
  }

  // ---------------------------------------------------------------- kickers

  /** Blue dye lines across the piste at the start of the ramp and at the lip (like on real race pistes). */
  private buildKickers(t: Track) {
    if (t.jumps.length === 0) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a62d8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const geos: THREE.BufferGeometry[] = [];
    const strip = (s: number, len: number, d: number, half: number) => geos.push(crossStrip(t, s, len, d, half));
    for (const j of t.jumps) {
      strip(j.start, 0.5, j.d, j.half);
      strip(j.lip - 0.6, 0.55, j.d, j.half);
    }
    for (const g of geos) {
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = 'kicker';
      this.scene.add(mesh);
      this.own(g);
    }
    this.own(mat);
  }

  // ---------------------------------------------------------------- per frame

  /** Trees cast shadows (off with 3–4 players on the medium level: one shadow pass per viewport). */
  setTreeShadows(on: boolean) {
    for (const t of this.trees) t.castShadow = on && graphics !== 'low';
  }

  /** The shadow box follows the focus (called per viewport with that player's position). */
  update(focus: Vec3) {
    this.sun.position.set(focus.x + this.sunDir.x * 150, focus.y + this.sunDir.y * 150, focus.z + this.sunDir.z * 150);
    this.sun.target.position.set(focus.x, focus.y, focus.z);
  }

  /** Debug: the line of a real piste in OpenStreetMap, to compare with the centre of the piste (concept M9). */
  showMapLine(on: boolean) {
    const line = this.def.geo?.line;
    if (on && !this.mapLine && line) {
      const g = new THREE.BufferGeometry().setFromPoints(line.map(([x, z]) => new THREE.Vector3(x, this.track.heightAt(x, z).y + 0.3, z)));
      this.mapLine = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x18c060 }));
      this.scene.add(this.mapLine);
      this.own(g, this.mapLine.material as THREE.Material);
    }
    if (this.mapLine) this.mapLine.visible = on;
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
