import * as THREE from 'three';

/**
 * Drawing order of what lies on the snow (renderOrder). Colour and ski tracks are painted onto the finished
 * snow, the skiers come last: so nothing painted ever covers the thin skis.
 */
export const LAYER = { ground: 1, paint: 2, tracks: 3, skier: 4 } as const;

/**
 * For colour on the snow: drawn in the pass of the solid things (three.js sorts `transparent` ones behind
 * everything else, also behind the skiers), but blended all the same. Leaves no depth behind.
 */
export const paintOnSnow = {
  transparent: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;
