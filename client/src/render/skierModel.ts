import * as THREE from 'three';
import { GEAR, seatLook, type Look, type Vec3 } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { PISTE_LIFT } from './pisteGeometry';
import { buildBody, type BodyGeometry } from './skierBody';
import { cuffGeometry, footGeometry, headGeometry, poleGeometry, skiGeometry, type GearColors } from './skierGear';
import { BODY, BONES, poseSkier, type Joint, type SkierPose } from './skierPose';
import { bibTexture } from './textures';

export type { SkierPose } from './skierPose';

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Vector3();

/** Colour a player is recognised by: his suit. */
export const suitColor = (look: Look) => GEAR.suit[look.suit].color;
/** size of the small figure (children) */
const SMALL = 0.8;
export const cssColor = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** The surface is the same for every skier: built once, kept for the whole session. */
let body: BodyGeometry | null = null;
const sharedBody = () => (body ??= buildBody(graphics === 'low' ? 0.026 : 0.018));

/** Race suit: colours are cut out per pixel from the paint fields of the body, so their borders are crisp. */
function suitMaterial(c: GearColors, bib: THREE.Texture) {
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
float area(float f) { float w = max(fwidth(f), 1e-4); return smoothstep(-w, w, f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 col = uSuit;
  col = mix(col, uDark, area(vPaint.y));
  col = mix(col, uLight, area(vPaint.x));
  // start number on chest and back
  vec2 uv = vec2(0.5 + (vChest.z < 0.0 ? -vChest.x : vChest.x) / 0.3, (vChest.y + 0.085) / 0.3);
  vec3 bib = texture2D(uBib, clamp(uv, 0.0, 1.0)).rgb;
  // seam along the edge of the bib
  bib = mix(uSuit, bib, area(vPaint.w - 0.009));
  col = mix(col, bib, area(vPaint.w));
  col = mix(col, uDark, area(vPaint.z));
  diffuseColor.rgb = col;
}`)
      // light scattered by the snow all around: keeps the suit colour readable against the sun
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.1;');
  };
  m.customProgramCacheKey = () => 'skier-suit';
  return m;
}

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
  private skis: THREE.Object3D[] = [];
  private poles: THREE.Object3D[] = [];
  private skeleton: THREE.Skeleton;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private bib: THREE.Texture;

  constructor(look: Look = seatLook(0), number = 1) {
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
    this.bib = bibTexture(number, color);
    const { geometry, inverses } = sharedBody();
    const skin = new THREE.SkinnedMesh(geometry, own(suitMaterial(colors, this.bib)));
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
    const head = headGeometry(helmet);
    add(bone('head'), head.shell, glossy);
    add(bone('head'), head.matte, gear);
    add(bone('head'), head.lens, lens);
    for (const side of ['L', 'R'] as const) {
      add(bone(`shin${side}`), cuffGeometry(colors, boot, BODY.shin), glossy);
      const ski = new THREE.Group();
      add(ski, footGeometry(colors, boot), glossy);
      add(ski, skiGeometry(skis), glossy);
      const pole = new THREE.Group();
      add(pole, poleGeometry(colors), gear);
      this.skis.push(ski);
      this.poles.push(pole);
      this.figure.add(ski, pole);
    }
    this.group.add(this.figure);
  }

  /** Places the figure: feet at `pos`, skis along `heading`, aligned to the ground `normal`. */
  update(pos: Vec3, heading: number, normal: Vec3, pose: SkierPose) {
    // orientation: up = ground normal (in the air: upright), forward = heading
    const n = pose.grounded ? new THREE.Vector3(normal.x, normal.y, normal.z) : new THREE.Vector3(0, 1, 0);
    const fwd = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    fwd.addScaledVector(n, -fwd.dot(n)).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, n).normalize();
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, n, fwd.clone().negate()));
    // on top of the piste mesh and its straight pieces between two rows
    this.group.position.set(pos.x, pos.y, pos.z).addScaledVector(n, PISTE_LIFT + 0.015);

    const rig = poseSkier(pose);
    const put = (o: THREE.Object3D, j: Joint) => {
      o.position.copy(j.pos);
      o.quaternion.copy(j.quat);
    };
    BONES.forEach((name, i) => put(this.bones[i], rig.bones[name]));
    this.skis.forEach((s, i) => put(s, rig.skis[i]));
    this.poles.forEach((s, i) => put(s, rig.poles[i]));
    this.figure.position.set(0, 0, 0);
    this.figure.quaternion.identity();
    if (pose.crash > 0) this.tumble(pose.crash);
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
    this.bib.dispose();
  }
}
