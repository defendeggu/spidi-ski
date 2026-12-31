import * as THREE from 'three';
import type { Vec3 } from '@spidi-ski/shared';
import { LAYER, paintOnSnow } from './snowLayers';

/** Distance between two trail points (m), number of points per skier (trail length = SPACING × POINTS). */
const SPACING = 0.7;
const POINTS = 420;
/** half distance between the two skis (default) and half width of one track (m) */
const SKI_GAP = 0.13;
const TRACK_HALF = 0.05;
/** a track lies this far above the snow (against z-fighting) */
const LIFT = 0.05;

/**
 * Ski tracks in the snow (concept 9): two thin grooves behind every skier, fading with age, broken where
 * the skier was in the air or fell. One mesh per skier, the oldest point drops out when a new one comes.
 */
export class SkiTrail {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(POINTS * 4 * 3);
  private col = new Float32Array(POINTS * 4 * 4);
  /** per point: invisible (the gap between two pieces of trail) */
  private dark = new Uint8Array(POINTS);
  private count = 0;
  /** points in the trail, gaps included (debug overlay) */
  get points() {
    return this.count;
  }
  private last: Vec3 | null = null;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.MeshBasicMaterial;

  constructor(
    /** half distance between the two tracks (m) */
    private readonly gap = SKI_GAP,
    color = 0x9fb7d6,
  ) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    // point i has 4 vertices: left ski (outer, inner), right ski (inner, outer)
    for (let i = 0; i < POINTS - 1; i++)
      for (const k of [0, 2]) {
        const a = i * 4 + k, b = a + 1, c = a + 4, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    this.geo.setIndex(idx);
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({
      color, vertexColors: true, ...paintOnSnow, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = LAYER.tracks;
  }

  /** The tracks are not lit by the scene: darker at night. */
  dim(k: number) {
    this.mat.color.multiplyScalar(k);
  }

  /** Breaks the trail (take-off, fall, restart): the next point starts a new piece. */
  lift() {
    this.last = null;
  }

  /** Feeds the skier's position on the snow and his heading; adds a point every SPACING metres. */
  add(p: Vec3, heading: number) {
    if (this.last && (p.x - this.last.x) ** 2 + (p.z - this.last.z) ** 2 < SPACING * SPACING) return;
    const fresh = this.last === null;
    this.last = { ...p };
    // a new piece: an invisible copy of the last point closes the old piece, the new one fades in
    if (fresh && this.count > 0) this.push(this.pos.slice((this.count - 1) * 12, this.count * 12), true);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const v = new Float32Array(12);
    [-this.gap - TRACK_HALF, -this.gap + TRACK_HALF, this.gap - TRACK_HALF, this.gap + TRACK_HALF].forEach((o, k) =>
      v.set([p.x + rx * o, p.y + LIFT, p.z + rz * o], k * 3));
    this.push(v, fresh);
    this.shade();
    this.geo.setDrawRange(0, Math.max(0, this.count - 1) * 12);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  private push(v: Float32Array, dark: boolean) {
    // shift out the oldest point when full
    if (this.count === POINTS) {
      this.pos.copyWithin(0, 12);
      this.dark.copyWithin(0, 1);
      this.count--;
    }
    this.pos.set(v, this.count * 12);
    this.dark[this.count++] = dark ? 1 : 0;
  }

  /** Alpha by age, invisible across gaps. */
  private shade() {
    for (let i = 0; i < this.count; i++) {
      const age = (this.count - 1 - i) / POINTS;
      const a = this.dark[i] ? 0 : 0.7 * (1 - age) ** 1.5;
      for (let k = 0; k < 4; k++) this.col.set([1, 1, 1, a], (i * 4 + k) * 4);
    }
  }

  clear() {
    this.count = 0;
    this.last = null;
    this.geo.setDrawRange(0, 0);
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
