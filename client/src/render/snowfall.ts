import * as THREE from 'three';
import { rng } from '@spidi-ski/shared';
import { graphics } from '../renderer';

/** flakes around a camera, and the edge of the box they fill (m) */
export const FLAKES = graphics === 'high' ? 9000 : graphics === 'medium' ? 6500 : 3000;
const BOX = 26;

/**
 * Falling snow (concept M18). The flakes fill a box that repeats without end; the graphics card shows the part
 * around the camera, so one set serves every viewport and nothing is computed per flake here.
 */
export class Snowfall {
  readonly points: THREE.Points;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private time = 0;

  constructor(color: THREE.Color) {
    const r = rng(7);
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: FLAKES * 3 }, () => r() * BOX), 3));
    this.geo.setAttribute('kind', new THREE.Float32BufferAttribute(Array.from({ length: FLAKES }, () => r()), 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uHeight: { value: 720 }, uColor: { value: color } },
      vertexShader: /* glsl */ `
        attribute float kind;
        uniform float uTime, uHeight;
        varying float vAlpha;
        const float BOX = ${BOX.toFixed(1)};
        void main() {
          vec3 p = position + vec3(1.6, -1.5 - kind * 0.8, 0.7) * uTime;
          p.xz += vec2(sin(uTime * 1.3 + kind * 40.0), cos(uTime * 1.1 + kind * 70.0)) * 0.35;
          p = mod(p - cameraPosition, BOX) - BOX * 0.5;
          vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.0);
          gl_Position = projectionMatrix * mv;
          float far = length(p);
          float px = (0.045 + 0.055 * kind) * uHeight * 0.5 * projectionMatrix[1][1] / max(0.3, -mv.z);
          // below a pixel and a half a flake gets paler instead of smaller
          gl_PointSize = clamp(px, 1.5, uHeight * 0.02);
          vAlpha = min(1.0, px / 1.5) * smoothstep(0.8, 3.0, far) * smoothstep(BOX * 0.5, BOX * 0.36, far);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float a = smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5)) * vAlpha * 0.85;
          if (a < 0.02) discard;
          gl_FragColor = vec4(uColor, a);
        }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    const view = new THREE.Vector4();
    this.points.onBeforeRender = (renderer) => {
      this.mat.uniforms.uHeight.value = renderer.getCurrentViewport(view).w;
      this.mat.uniformsNeedUpdate = true;
    };
  }

  update(dt: number) {
    this.time += dt;
    this.mat.uniforms.uTime.value = this.time;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
