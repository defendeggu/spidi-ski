import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { MAST, type Lamp } from './floodPlan';

/** Masts with their lamps along the piste, and the glow around the lamps. */
export class Floodlights {
  readonly group = new THREE.Group();
  private readonly items: { dispose(): void }[] = [];

  constructor(t: Track, lamps: readonly Lamp[], haze: number) {
    if (!lamps.length) return;
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    // −Z of a mast faces the piste
    const mast = mergeGeometries([new THREE.CylinderGeometry(0.09, 0.16, MAST + 1, 6).translate(0, MAST / 2 - 0.5, 0).toNonIndexed(), box(1.9, 0.12, 0.12, 0, MAST, 0).toNonIndexed()])!;
    const head = mergeGeometries([-0.62, 0, 0.62].map((x) => box(0.5, 0.4, 0.14, x, 0, -0.14)))!.rotateX(-0.6).translate(0, MAST, 0);
    const steel = new THREE.MeshLambertMaterial({ color: 0x4a5160 }), bright = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
    const mtx = new THREE.Matrix4();
    for (const [g, m] of [[mast, steel], [head, bright]] as const) {
      const mesh = new THREE.InstancedMesh(g, m, lamps.length);
      lamps.forEach((l, i) => {
        const tg = t.tangent(l.s);
        mesh.setMatrixAt(i, mtx.makeRotationY(Math.atan2(-tg.z * l.side, tg.x * l.side)).setPosition(l.x, l.y, l.z));
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      this.items.push(g, m);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.x, l.y + MAST, l.z]), 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { uHeight: { value: 720 }, uHaze: { value: haze } },
      vertexShader: /* glsl */ `
        uniform float uHeight, uHaze;
        varying float vLight;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float far = length(mv.xyz);
          // in fog and snow the light hangs around the lamp
          float size = 7.0 + min(6.0, uHaze * 900.0);
          gl_PointSize = clamp(size * uHeight * 0.5 * projectionMatrix[1][1] / max(1.0, -mv.z), 3.0, uHeight * 0.3);
          vLight = exp(-pow(far * uHaze * 0.6, 2.0)) * smoothstep(4.0, 14.0, far);
        }`,
      fragmentShader: /* glsl */ `
        varying float vLight;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = (pow(max(0.0, 1.0 - d), 3.0) * 0.75 + smoothstep(0.22, 0.05, d) * 0.6) * vLight;
          gl_FragColor = vec4(vec3(0.86, 0.92, 1.0) * a, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Points(g, m), view = new THREE.Vector4();
    glow.frustumCulled = false;
    glow.renderOrder = 4;
    glow.onBeforeRender = (r) => {
      m.uniforms.uHeight.value = r.getCurrentViewport(view).w;
      m.uniformsNeedUpdate = true;
    };
    this.group.add(glow);
    this.items.push(g, m);
    this.group.traverse((o) => (o.castShadow = o === this.group.children[0] && graphics === 'high'));
  }

  dispose() {
    this.items.forEach((x) => x.dispose());
  }
}
