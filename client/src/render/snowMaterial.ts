import * as THREE from 'three';
import { graphics } from '../renderer';

/**
 * Snow glitter (concept 9): single grains light up depending on where the camera looks from, so the
 * snow twinkles while the skier moves. Injected into the standard material; off on the low level.
 * `strength` scales the glitter (the groomed piste glitters less than fresh snow).
 */
export function addGlitter(m: THREE.MeshStandardMaterial, strength = 1) {
  if (graphics === 'low') return m;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGlitter = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSnowPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSnowPos;
uniform float uGlitter;
float snowHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // grains of about 4 cm, few of them; each sparkles only for some viewing directions,
  // and only at a middle distance (close up a grain would be a visible square, far away noise)
  vec3 cell = floor(vSnowPos * 24.0);
  vec3 toCam = cameraPosition - vSnowPos;
  float dist = length(toCam);
  float grain = step(0.994, snowHash(cell));
  float twinkle = step(0.6, snowHash(cell + floor(toCam / dist * 16.0)));
  float sparkle = grain * twinkle * smoothstep(3.0, 7.0, dist) * smoothstep(30.0, 12.0, dist);
  totalEmissiveRadiance += vec3(0.95, 0.98, 1.0) * sparkle * 0.9 * uGlitter;
}`,
      );
  };
  // one shader per strength (the program cache key)
  m.customProgramCacheKey = () => `snow-glitter-${strength}`;
  return m;
}
