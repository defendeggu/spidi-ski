import * as THREE from 'three';
import { valueNoise2, type Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { NOISE_GLSL, noiseTexture } from './noiseTexture';

/** Air colour at the horizon: sky, fog and valley haze share it, so nothing ends in a visible edge. */
export const HORIZON = 0xc4d9ee;
/** haze per metre (exponential squared): the piste stays clear, summits 4 km away turn pale */
export const HAZE = 0.00021;

/** how far the landscape reaches from the middle of the piste (m) */
const REACH = 6800;

/** direction of a track from start to finish on the map */
export function fallDirection(t: Track) {
  const a = t.center(0), b = t.center(t.length);
  return new THREE.Vector2(b.x - a.x, b.z - a.z).normalize();
}

/** Low winter sun from the side, a little ahead of the skier: every bump and groove throws a shadow. */
export function sunDirection(t: Track) {
  const f = fallDirection(t);
  const ang = 1.15, height = 0.56;
  return new THREE.Vector3(f.x * Math.cos(ang) - f.y * Math.sin(ang), height, f.x * Math.sin(ang) + f.y * Math.cos(ang)).normalize();
}

/** Alpine sky: deep blue overhead, pale at the horizon, glow around the sun, thin high clouds. */
export function buildSky(sun: THREE.Vector3) {
  const geometry = new THREE.SphereGeometry(8200, 32, 20);
  const material = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun }, uHorizon: { value: new THREE.Color(HORIZON) }, uNoise: { value: noiseTexture() } },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        // the dome moves with the camera
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uSun, uHorizon;
      ${NOISE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, vec3(0.20, 0.43, 0.80), smoothstep(0.0, 0.34, h));
        col = mix(col, vec3(0.05, 0.17, 0.50), smoothstep(0.25, 0.95, h));
        // cirrus, stretched by the wind, thinning out towards the horizon
        vec2 q = d.xz / (h + 0.18);
        float c = noise(vec2(q.x * 0.9 + q.y * 0.35, q.y * 2.3 - q.x * 0.5) + noise(q * 1.3).x * 0.8).x;
        col = mix(col, vec3(0.93, 0.96, 1.0), smoothstep(0.50, 0.82, c) * 0.62 * smoothstep(0.03, 0.22, h));
        float s = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.86, 0.62) * (pow(s, 9.0) * 0.14 + pow(s, 120.0) * 0.35 + smoothstep(0.9994, 0.9998, s) * 3.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  // after everything solid: only the pixels nothing else covers
  mesh.renderOrder = 3;
  return { mesh, geometry, material };
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Height field of the mountains around a piste. `d`: distance from the edge of the modelled terrain. */
export function mountainHeight(t: Track, seed: number) {
  const b = t.bounds();
  const start = t.center(0), f = fallDirection(t);
  const run = Math.max(1, (t.center(t.length).x - start.x) * f.x + (t.center(t.length).z - start.z) * f.y);
  const floor = b.y0 - 130;
  const height = (x: number, z: number, d: number) => {
    // the slope the piste runs on goes on to the sides, then sinks into the valleys
    const along = ((x - start.x) * f.x + (z - start.z) * f.y) / run;
    const slope = b.y1 + 40 + (b.y0 - b.y1 - 40) * Math.min(1.12, Math.max(-0.1, along));
    const base = slope + (floor - slope) * smooth((d - 100) / 1500);
    // ridged noise: sharp crests, wide valleys
    let h = 0, a = 1, sum = 0, s = 1900;
    for (let o = 0; o < 5; o++) {
      const n = valueNoise2(seed + o * 57, (x / s) * 70, (z / s) * 70);
      h += (1 - Math.min(1, Math.abs(n) * 1.7)) ** 1.3 * a * (o ? 0.35 + h / sum : 1);
      sum += a;
      a *= 0.47;
      s *= 0.47;
    }
    return base + (h / sum) * 1500 * smooth((d - 250) / 2700);
  };
  return { height, floor };
}

/**
 * Mountain panorama as real terrain (concept 9): joins the edge of the modelled ground (`rect`), sinks into
 * valleys and rises to snowy summits. Same light and same fog as the piste; rock on steep faces, forest
 * below the tree line and haze in the valleys are added in the shader.
 */
export function buildMountains(t: Track, seed: number, rect: { x0: number; x1: number; z0: number; z1: number }) {
  const { height, floor } = mountainHeight(t, seed + 99);
  const cx = (rect.x0 + rect.x1) / 2, cz = (rect.z0 + rect.z1) / 2;
  const hx = (rect.x1 - rect.x0) / 2, hz = (rect.z1 - rect.z0) / 2;
  const cols = graphics === 'low' ? 160 : graphics === 'medium' ? 280 : 400;
  const rings = graphics === 'low' ? 36 : graphics === 'medium' ? 60 : 84;
  // the corners of the rectangle need their own columns, otherwise the ring would cut them off
  const corner = Math.atan2(hx, hz);
  const angles = [...Array.from({ length: cols }, (_, i) => (i / cols) * Math.PI * 2), corner, Math.PI - corner, Math.PI + corner, 2 * Math.PI - corner].sort((a, b) => a - b);
  const n = angles.length;
  const pos = new Float32Array(n * (rings + 1) * 3), away = new Float32Array(n * (rings + 1));
  angles.forEach((a, i) => {
    const dx = Math.sin(a), dz = Math.cos(a);
    const r0 = Math.min(hx / Math.max(1e-9, Math.abs(dx)), hz / Math.max(1e-9, Math.abs(dz)));
    const edge = t.heightAt(cx + dx * r0, cz + dz * r0).y - 0.6;
    for (let r = 0; r <= rings; r++) {
      const d = (REACH - r0) * (r / rings) ** 1.7;
      const x = cx + dx * (r0 + d), z = cz + dz * (r0 + d);
      const k = r * n + i;
      const join = smooth(d / 650);
      pos.set([x, edge + (height(x, z, d) - edge) * join, z], k * 3);
      away[k] = d;
    }
  });
  const idx: number[] = [];
  for (let r = 0; r < rings; r++)
    for (let i = 0; i < n; i++) {
      const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n;
      idx.push(a, c, b, b, c, d);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('away', new THREE.BufferAttribute(away, 1));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();

  const material = graphics === 'low' ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const detail = graphics !== 'low';
  material.onBeforeCompile = (s) => {
    s.uniforms.uFloor = { value: floor };
    s.uniforms.uNoise = { value: noiseTexture() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float away;\nvarying float vAway;\nvarying vec3 vWorld;\nvarying vec3 vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAway = away;\nvWorld = position;\nvUp = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vAway;
varying vec3 vWorld;
varying vec3 vUp;
uniform float uFloor;
${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float mSteep = 1.0 - normalize(vUp).y;
float mN = noise(vWorld.xz * 0.011 + vWorld.y * 0.006).x;
float mJoin = smoothstep(120.0, 600.0, vAway);
float mRock = smoothstep(0.30, 0.44, mSteep + (mN - 0.5) * 0.5) * mJoin;
float mAlt = vWorld.y - uFloor;
float mTrees = noise(vWorld.xz * 0.045 + 5.0).x;
float mWood = smoothstep(430.0, 300.0, mAlt + (mN - 0.5) * 380.0) * smoothstep(0.42, 0.3, mSteep) * smoothstep(0.44, 0.50, noise(vWorld.xz * 0.0052 + 11.0).x) * smoothstep(0.36, 0.5, mTrees) * mJoin;
vec3 mRockCol = mix(vec3(0.115, 0.125, 0.155), vec3(0.30, 0.30, 0.32), noise(vec2(vWorld.x + vWorld.z, vWorld.y * 3.0) * 0.012).x);
diffuseColor.rgb = mix(vec3(0.90, 0.94, 1.0), mRockCol, mRock * 0.92);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.020, 0.048, 0.050), mWood * 0.9);`)
      .replace('#include <normal_fragment_maps>', detail ? `#include <normal_fragment_maps>
{
  // relief finer than the mesh: gullies and rock bands
  vec2 e = noise(vWorld.xz * 0.0085).yz;
  vec3 g = vec3(e.x, 0.0, e.y) * (0.25 + 0.35 * mRock) * mJoin;
  normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz);
}` : '#include <normal_fragment_maps>')
      .replace('#include <fog_fragment>', `#include <fog_fragment>
// haze lies in the valleys
float mMist = exp(-max(mAlt - 40.0, 0.0) / 190.0) * smoothstep(500.0, 2600.0, vAway) * 0.85;
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mMist);`);
  };
  material.customProgramCacheKey = () => `mountains-${detail}`;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, geometry, material };
}
