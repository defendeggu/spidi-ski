export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const copy3 = (v: Vec3): Vec3 => ({ x: v.x, y: v.y, z: v.z });
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const DEG = Math.PI / 180;

/** Shortest signed difference b − a of two angles (radians), in −π..π. */
export function angleDiff(a: number, b: number) {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Quaternion from Euler angles in degrees, order XYZ (the Three.js default, so rendering matches). */
export function quatFromEulerDeg(xDeg = 0, yDeg = 0, zDeg = 0): Quat {
  const [cx, sx] = [Math.cos((xDeg * DEG) / 2), Math.sin((xDeg * DEG) / 2)];
  const [cy, sy] = [Math.cos((yDeg * DEG) / 2), Math.sin((yDeg * DEG) / 2)];
  const [cz, sz] = [Math.cos((zDeg * DEG) / 2), Math.sin((zDeg * DEG) / 2)];
  return {
    x: sx * cy * cz + cx * sy * sz,
    y: cx * sy * cz - sx * cy * sz,
    z: cx * cy * sz + sx * sy * cz,
    w: cx * cy * cz - sx * sy * sz,
  };
}
