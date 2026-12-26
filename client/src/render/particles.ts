import * as THREE from 'three';
import type { Vec3 } from '@spidi-ski/shared';
import { graphics } from '../renderer';

/** Pool size per graphics level (concept 7.4: an upper limit for the snow spray). */
const MAX = graphics === 'high' ? 2400 : graphics === 'medium' ? 1500 : 600;
const GRAVITY = 6;
/** air drag of a snow cloud (1/s): powder slows down fast */
const DRAG = 2.2;

/**
 * Snow particles (concept 9): spray from the edges while carving and braking, a cloud of powder when a
 * skier falls, a puff on landing. One pool of points for all skiers; soft round sprites whose size
 * follows the distance and the viewport height.
 */
export class SnowParticles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private next = 0;
  /** particles alive after the last update (debug overlay) */
  live = 0;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  /** emission carried over between frames (fractional particles) */
  private carry = new Map<number, number>();

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 }, uLight: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float size;
        attribute float alpha;
        uniform float uScale;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          // capped size, faded right in front of the lens: a cloud must not cover the whole field
          gl_PointSize = min(size * uScale / max(0.5, -mv.z), uScale * 0.12);
          vAlpha = alpha * smoothstep(2.5, 7.0, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        uniform float uLight;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.1, d) * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(0.97, 0.98, 1.0) * uLight, a);
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  /** Point scale for a viewport of this height in pixels (called per viewport). */
  setViewportHeight(px: number) {
    this.mat.uniforms.uScale.value = px * 0.9;
  }

  /** brightness of the snow dust: it is not lit by the scene (night) */
  setLight(k: number) {
    this.mat.uniforms.uLight.value = k;
  }

  private spawn(p: Vec3, v: Vec3, life: number, size: number) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.life[i] = life;
    this.span[i] = life;
    this.size[i] = size;
  }

  /**
   * Spray of one skier for a frame: `rate` particles per second thrown sideways and up from the
   * skis, against the direction the skier slides.
   */
  spray(id: number, p: Vec3, vel: Vec3, heading: number, rate: number, dt: number) {
    const want = (this.carry.get(id) ?? 0) + rate * dt;
    const n = Math.floor(want);
    this.carry.set(id, want - n);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    // which side the snow flies to: where the skier drifts
    const side = Math.sign(vel.x * rx + vel.z * rz) || 1;
    for (let k = 0; k < n; k++) {
      const s = side * (1.5 + Math.random() * 2.5);
      this.spawn(
        { x: p.x + rx * side * 0.25 + (Math.random() - 0.5) * 0.6, y: p.y + 0.08, z: p.z + rz * side * 0.25 + (Math.random() - 0.5) * 0.6 },
        { x: vel.x * 0.55 + rx * s, y: 0.6 + Math.random() * 1.4, z: vel.z * 0.55 + rz * s },
        0.4 + Math.random() * 0.4,
        0.05 + Math.random() ** 2 * 0.17,
      );
    }
  }

  /** A burst of powder low over the snow, fine grains, so the skier stays visible (fall: big, landing: small). */
  burst(p: Vec3, vel: Vec3, count: number, spread: number) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
      this.spawn(
        { x: p.x + Math.cos(a) * 0.5, y: p.y + 0.05 + Math.random() * 0.15, z: p.z + Math.sin(a) * 0.5 },
        { x: vel.x * 0.55 + Math.cos(a) * r, y: 0.4 + Math.random() * spread * 0.55, z: vel.z * 0.55 + Math.sin(a) * r },
        0.5 + Math.random() * 0.7,
        0.05 + Math.random() ** 2 * 0.22,
      );
    }
  }

  update(dt: number) {
    const drag = Math.max(0, 1 - DRAG * dt);
    this.live = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      this.live++;
      const k = i * 3;
      this.vel[k] *= drag;
      this.vel[k + 1] = this.vel[k + 1] * drag - GRAVITY * dt;
      this.vel[k + 2] *= drag;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = Math.max(0, this.life[i] / this.span[i]);
      // a cloud grows while it fades
      this.alpha[i] = 0.75 * t;
      this.size[i] *= 1 + 0.9 * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.alpha.fill(0);
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
