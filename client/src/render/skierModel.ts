import * as THREE from 'three';
import { GEAR, seatLook, suitOf, type Look, type Vec3 } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { PISTE_LIFT } from './pisteGeometry';
import { buildBody, type BodyGeometry } from './skierBody';
import { braidGeometry, coatGeometry, cuffGeometry, footGeometry, headGeometry, hostHeadGeometry, poleGeometry, skiGeometry, sledGeometry, type GearColors } from './skierGear';
import { BODY, BONES, poseSkier, type BoneName, type Joint, type Rig, type SkierPose } from './skierPose';
import { LAYER } from './snowLayers';
import { poseSled, ROPE_AT, SEAT_Y } from './sledPose';
import { poseStanding, type StandPose } from './standPose';
import { bibTexture } from './textures';

export type { SkierPose } from './skierPose';

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/** Colour a player is recognised by: his suit. */
export const suitColor = (look: Look) => suitOf(look).color;
/** the braid turns up this far in a full tuck (radians) */
const BRAID_TUCK = 0.75;
/** size of the small figure (children) */
const SMALL = 0.8;
export const cssColor = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** One surface per build, the same for every skier: built once, kept for the whole session. */
const bodies: Partial<Record<'f' | 'm', BodyGeometry>> = {};
const sharedBody = (female: boolean) => (bodies[female ? 'f' : 'm'] ??= buildBody(graphics === 'low' ? 0.026 : 0.018, female));
const HAIR = [0x5a3820, 0xd9b26a, 0x2a1c14, 0xa4532a];

/**
 * Cheese suit in the style of the nineties: round holes of different sizes, a darker bottom and a light
 * rim on one side. The holes are balls in space around the body, one per cell of a grid, cut by the surface.
 */
const CHEESE = `
vec3 cheeseRand(vec3 p) {
  return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
}
vec3 cheese(vec3 suit, vec3 at) {
  vec3 p = at / 0.1, cell = floor(p);
  // one width for all edges: derivatives inside the loop would show the cells
  float w = max(length(fwidth(p)) * 0.6, 1e-3);
  float hole = 0.0, rim = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    vec3 c = cell + vec3(float(i), float(j), float(k)), r = cheeseRand(c);
    float size = 0.24 + 0.28 * r.x;
    float d = length(p - c - 0.25 - 0.5 * r) - size;
    hole = max(hole, 1.0 - smoothstep(-w, w, d));
    rim = max(rim, 1.0 - smoothstep(0.0, w * 2.0, abs(d) - 0.035));
  }
  return mix(mix(suit, suit * vec3(0.62, 0.3, 0.12), hole), suit * vec3(1.0, 0.95, 0.9) + 0.06, rim * 0.7);
}`;

/**
 * Flyer suit (from Spidi Flight): white wings on the arms, rows of feathers from the shoulder to the glove.
 * In the frame of the chest the arms of the body lie sideways (x) and above the legs, which stay plain.
 */
const WINGS = `
vec3 wings(vec3 suit, vec3 at) {
  float side = abs(at.x), row = side / 0.075, n = floor(row), f = fract(row);
  // every other row lies half a feather further
  float across = fract((at.y + at.z) / 0.07 + 0.5 * mod(n, 2.0)) - 0.5;
  // round tip at the outer end of each feather
  float w = max(fwidth(row), 1e-3), tip = f - 1.0 + 2.0 * across * across;
  float line = 1.0 - smoothstep(0.07, 0.07 + 2.0 * w, abs(tip));
  vec3 feather = mix(vec3(0.95, 0.98, 1.0), suit * 0.6, line);
  float area = smoothstep(-0.004, 0.004, side - 0.19) * smoothstep(-0.004, 0.004, at.y - 0.02);
  return mix(suit, feather, area);
}`;
const PATTERN = { cheese: CHEESE, wings: WINGS };

/** Race suit: colours are cut out per pixel from the paint fields of the body, so their borders are crisp. */
function suitMaterial(c: GearColors, bib: THREE.Texture | null, pattern?: 'cheese' | 'wings') {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.58, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSuit: { value: c.suit }, uDark: { value: c.dark }, uLight: { value: c.light }, uBib: { value: bib } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 paint;\nattribute vec3 chestPos;\nvarying vec4 vPaint;\nvarying vec3 vChest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint;\nvChest = chestPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vPaint;
varying vec3 vChest;
uniform vec3 uSuit, uDark, uLight;
uniform sampler2D uBib;
${pattern ? PATTERN[pattern] : ''}
float area(float f) { float w = max(fwidth(f), 1e-4); return smoothstep(-w, w, f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 col = ${pattern ? `${pattern}(uSuit, vChest)` : 'uSuit'};
  col = mix(col, uDark, area(vPaint.y));
  col = mix(col, uLight, area(vPaint.x));
  ${bib ? `// start number on chest and back
  vec2 uv = vec2(0.5 + (vChest.z < 0.0 ? -vChest.x : vChest.x) / 0.3, (vChest.y + 0.085) / 0.3);
  vec3 bib = texture2D(uBib, clamp(uv, 0.0, 1.0)).rgb;
  // seam along the edge of the bib
  bib = mix(uSuit, bib, area(vPaint.w - 0.009));
  col = mix(col, bib, area(vPaint.w));` : ''}
  col = mix(col, uDark, area(vPaint.z));
  diffuseColor.rgb = col;
}`)
      // light scattered by the snow all around: keeps the suit colour readable against the sun
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.1;');
  };
  m.customProgramCacheKey = () => `skier-suit-${pattern ?? ''}-${bib ? 'bib' : ''}`;
  return m;
}

/** race: on skis with poles; sled: sitting on a Davos sledge; podium: on foot; host: the woman with the medals, coat and hat instead of number and helmet */
export type Outfit = 'race' | 'sled' | 'podium' | 'host';

/**
 * Skier figure (decided 2026-12-21: own figures, no rigged models): one smooth body that bends with its
 * bones, race suit with stripes and start number, helmet, goggles, boots, skis with sidecut, curved poles.
 * The pose comes from skierPose.ts. The root stands on the ski soles and is aligned to the slope;
 * local −Z is the ski direction.
 */
export class SkierModel {
  readonly group = new THREE.Group();
  /** the whole figure; turns over in a fall */
  private figure = new THREE.Group();
  private bones = BONES.map(() => new THREE.Bone());
  /** hangs down the back, in a tuck and at speed it streams backwards */
  private braid = new THREE.Group();
  /** the sledge and the two ends of its rope, null on skis */
  private sled: { body: THREE.Group; ropes: THREE.Mesh[] } | null = null;
  private skis: THREE.Object3D[] = [];
  private poles: THREE.Object3D[] = [];
  private skeleton: THREE.Skeleton;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private bib: THREE.Texture | null;

  constructor(look: Look = seatLook(0), number = 1, outfit: Outfit = 'race') {
    const color = suitColor(look);
    const suit = new THREE.Color(color);
    const colors: GearColors = { suit, dark: new THREE.Color(0x161b28), light: new THREE.Color(0xf4f6fa) };
    const helmet = { ...colors, suit: new THREE.Color(GEAR.helmet[look.helmet].color) };
    const skis = { ...colors, suit: new THREE.Color(GEAR.ski[look.ski].color) };
    if (look.small) this.group.scale.setScalar(SMALL);
    const boot = suit.clone().multiplyScalar(0.16).lerp(colors.dark, 0.35);
    const own = <M extends THREE.Material>(m: M) => {
      this.mats.push(m);
      return m;
    };
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => {
      this.geos.push(g);
      const x = new THREE.Mesh(g, m);
      x.castShadow = true;
      parent.add(x);
    };

    // ---- body
    const host = outfit === 'host';
    this.bib = host ? null : bibTexture(number, color);
    const { geometry, inverses } = sharedBody(look.female);
    const skin = new THREE.SkinnedMesh(geometry, own(suitMaterial(colors, this.bib, suitOf(look).pattern)));
    this.skeleton = new THREE.Skeleton(this.bones, inverses);
    this.figure.add(...this.bones, skin);
    skin.bind(this.skeleton, new THREE.Matrix4());
    skin.castShadow = true;
    // the bounds of the bind pose do not fit the moving body
    skin.frustumCulled = false;

    // ---- equipment
    const gear = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    const glossy = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, side: THREE.DoubleSide }));
    // no environment map: the lens glows a little in its own colours instead of mirroring the sky
    const lens = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, emissive: 0x2a1220, side: THREE.DoubleSide }));
    const bone = (n: (typeof BONES)[number]) => this.bones[BONES.indexOf(n)];
    if (host) {
      add(bone('head'), hostHeadGeometry(new THREE.Color(HAIR[0]), helmet.suit, colors.light), gear);
      // the coat ends above the knees
      add(bone('pelvis'), coatGeometry(suit, colors.light), gear);
    } else {
      const head = headGeometry(helmet);
      add(bone('head'), head.shell, glossy);
      add(bone('head'), head.matte, gear);
      add(bone('head'), head.lens, lens);
    }
    if (look.female && !host) {
      add(this.braid, braidGeometry(new THREE.Color(HAIR[(number + look.helmet) % HAIR.length]), helmet.suit), gear);
      bone('head').add(this.braid);
    }
    for (const side of ['L', 'R'] as const) {
      add(bone(`shin${side}`), cuffGeometry(colors, boot, BODY.shin), glossy);
      const ski = new THREE.Group();
      add(ski, footGeometry(colors, boot, outfit === 'race'), glossy);
      const pole = new THREE.Group();
      if (outfit === 'race') {
        add(ski, skiGeometry(skis, look.extras?.ski === 'ski-zielflagge'), glossy);
        add(pole, poleGeometry(colors), gear);
      }
      this.skis.push(ski);
      this.poles.push(pole);
      this.figure.add(ski, pole);
    }
    this.group.add(this.figure);
    if (outfit === 'sled') {
      const body = new THREE.Group();
      add(body, sledGeometry(skis.suit, SEAT_Y), gear);
      const rope = own(new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.9 }));
      const ropes = [0, 1].map(() => {
        const g = new THREE.CylinderGeometry(0.006, 0.006, 1, 5);
        this.geos.push(g);
        return new THREE.Mesh(g, rope);
      });
      this.group.add(body, ...ropes);
      this.sled = { body, ropes };
    }
    // after the snow and all that is painted on it
    this.group.traverse((o) => (o.renderOrder = LAYER.skier));
  }

  /** Places the figure: feet at `pos`, skis along `heading`, aligned to the ground `normal`, `lift` metres higher (see skiLift). */
  update(pos: Vec3, heading: number, normal: Vec3, pose: SkierPose, lift = 0) {
    // orientation: up = ground normal (in the air: upright), forward = heading
    const n = pose.grounded ? new THREE.Vector3(normal.x, normal.y, normal.z) : new THREE.Vector3(0, 1, 0);
    const fwd = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    fwd.addScaledVector(n, -fwd.dot(n)).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, n).normalize();
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, n, fwd.clone().negate()));
    // on top of the piste mesh and its straight pieces between two rows
    this.group.position.set(pos.x, pos.y, pos.z).addScaledVector(n, PISTE_LIFT + 0.015 + lift);

    const rig = this.sled ? poseSled(pose) : poseSkier(pose);
    this.apply(rig);
    this.braid.position.set(0, -0.06, 0.1).applyEuler(_e.set(-pose.tuck * BRAID_TUCK, 0, pose.lean * 0.3)).negate().add(_c.set(0, -0.06, 0.1));
    this.braid.rotation.copy(_e);
    this.figure.position.set(0, 0, 0);
    this.figure.quaternion.identity();
    if (pose.crash > 0) this.tumble(pose.crash);
    else if (pose.yaw || pose.flip) this.twist(pose.yaw ?? 0, pose.flip ?? 0);
    if (this.sled) this.placeSled(this.sled, rig, pose);
  }

  /** The sledge under the rider: tilts in a turn; in a fall it slides on alone, spinning, and comes back. */
  private placeSled({ body, ropes }: { body: THREE.Group; ropes: THREE.Mesh[] }, rig: Rig, pose: SkierPose) {
    const away = pose.crash > 0 ? Math.sin(Math.PI * pose.crash) : 0;
    body.position.set(away * 0.7, 0, -away * 1.6);
    body.rotation.set(pose.grounded ? 0 : 0.08, away ? pose.crash * Math.PI * 4 : 0, away ? 0 : -pose.lean * 0.07);
    ropes.forEach((r, i) => {
      r.visible = !away;
      if (away) return;
      const from = _c.set((i ? 1 : -1) * ROPE_AT[0], ROPE_AT[1], ROPE_AT[2]).applyEuler(body.rotation);
      const to = rig.poles[i].pos, along = to.clone().sub(from), l = along.length();
      r.position.copy(from).addScaledVector(along, 0.5);
      r.scale.set(1, l, 1);
      r.quaternion.setFromUnitVectors(_up, along.divideScalar(l));
    });
  }

  /** On foot (award ceremony): soles at `pos`, looking along `heading`. */
  stand(pos: THREE.Vector3, heading: number, pose: StandPose) {
    this.group.position.copy(pos);
    this.group.rotation.set(0, heading, 0);
    this.apply(poseStanding(pose));
    this.group.updateWorldMatrix(true, true);
  }

  /** World position of a point given in the frame of a bone; the pose of this frame must be set. */
  point(bone: BoneName, at: THREE.Vector3) {
    return at.clone().applyMatrix4(this.bones[BONES.indexOf(bone)].matrixWorld);
  }

  private apply(rig: Rig) {
    const put = (o: THREE.Object3D, j: Joint) => {
      o.position.copy(j.pos);
      o.quaternion.copy(j.quat);
    };
    BONES.forEach((name, i) => put(this.bones[i], rig.bones[name]));
    this.skis.forEach((s, i) => put(s, rig.skis[i]));
    this.poles.forEach((s, i) => put(s, rig.poles[i]));
  }

  /**
   * Scripted fall (concept 3.3: funny, not frustrating): a forward roll around the hips, lying on the
   * side with flailing arms (skierPose.ts), then back up on the skis.
   */
  private tumble(p: number) {
    const roll = p < 0.45 ? (1 - (1 - p / 0.45) ** 2) * Math.PI * 2 : 0;
    const lie = p < 0.3 ? 0 : p < 0.45 ? (p - 0.3) / 0.15 : p < 0.82 ? 1 : Math.max(0, 1 - (p - 0.82) / 0.18);
    _e.set(-roll, 0, lie * 1.35);
    _q.setFromEuler(_e);
    // rotate around a point at hip height instead of the feet
    _c.set(0, 0.6, 0);
    const pivot = _c.clone().applyQuaternion(_q);
    this.figure.quaternion.copy(_q);
    this.figure.position.set(_c.x - pivot.x, _c.y - pivot.y - lie * 0.38, _c.z - pivot.z);
  }

  /** Tricks: turned around the upright axis, and head over heels around the hips. */
  private twist(yaw: number, flip: number) {
    _q.setFromEuler(_e.set(-flip, 0, 0));
    this.figure.quaternion.setFromEuler(_e.set(0, yaw, 0)).multiply(_q);
    _c.set(0, 0.75, 0);
    const pivot = _c.clone().applyQuaternion(this.figure.quaternion);
    this.figure.position.copy(_c).sub(pivot);
  }

  private opacity = 1;

  /** Other skiers close to a camera turn see-through (concept 6.1: ghosts, no collisions). */
  setOpacity(a: number) {
    if (Math.abs(a - this.opacity) < 0.02) return;
    this.opacity = a;
    for (const m of this.mats) {
      // switched once and kept: toggling `transparent` per viewport would rebuild the material state every frame
      if (!m.transparent) {
        m.transparent = true;
        m.needsUpdate = true;
      }
      m.opacity = a;
    }
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.skeleton.dispose();
    this.bib?.dispose();
  }
}
