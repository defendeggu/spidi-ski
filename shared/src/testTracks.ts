import type { TrackDef } from './trackSchema';

/** Synthetic pistes for the physics tests (not in the piste choice). */
export function straightSlope(deg: number, length = 3000, width = 40): TrackDef {
  const drop = Math.tan((deg * Math.PI) / 180);
  const pts: [number, number, number][] = [];
  for (let z = 0; z <= length; z += length / 6) pts.push([0, 2000 - z * drop, -z]);
  return { id: `test-${deg}`, name: `Test ${deg}°`, seed: 1, disciplines: ['abfahrt'], spline: pts, width: [{ at: 0, w: width }], decor: { forest: 0, rocks: 0, time: 'tag' } };
}
