import type { Track, Vec3 } from '@spidi-ski/shared';

/** Where the pylons, the rope and the stations of a chair lift stand; the models are in chairLift.ts. */

/** height of the rope at a pylon, least height above the ground in between (m) */
const ROPE = 11, CLEAR = 8;
/** pylons keep this far from the net, stations much further (m); how far apart the rope is checked (m) */
const PYLON_NET = 1.5, STATION_NET = 24, CHECK = 5;

export interface LiftPlan {
  /** the rope hangs here, from one end to the other; `ground`: height of the ground below */
  points: (Vec3 & { ground: number; pylon: boolean })[];
  /** ends with room for a building */
  stations: number[];
  length: number;
}

export function liftPlan(t: Track, line: readonly (readonly [number, number])[]): LiftPlan {
  const free = (x: number, z: number, room: number) => {
    const loc = t.locate(x, z);
    return Math.hypot(Math.abs(loc.d), loc.beyond) > t.netOffset(loc.s) + room;
  };
  const points = line.map(([x, z], i) => {
    const ground = t.heightAt(x, z).y, end = i === 0 || i === line.length - 1;
    return { x, z, ground, y: ground + (end ? ROPE / 2 : ROPE), pylon: !end && free(x, z, PYLON_NET) };
  });
  // skiers pass below: lift both ends of a span until the rope is high enough everywhere
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / CHECK);
    let low = 0;
    for (let k = 1; k < n; k++) {
      const u = k / n, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
      // near a station the chairs come down
      const wanted = CLEAR * Math.min(1, i === 1 ? u * 3 : 1, i === points.length - 1 ? (1 - u) * 3 : 1);
      low = Math.max(low, t.heightAt(x, z).y + wanted - (a.y + (b.y - a.y) * u));
    }
    if (i > 1) a.y += low;
    if (i < points.length - 1) b.y += low;
  }
  return {
    points,
    stations: [0, points.length - 1].filter((i) => free(points[i].x, points[i].z, STATION_NET)),
    length: points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y, p.z - points[i].z), 0),
  };
}

/** Point of the rope `d` metres from its first end, with the direction along it (about the vertical axis). */
export function onRope({ points }: LiftPlan, d: number): Vec3 & { yaw: number } {
  let i = 1, left = d, l = 0;
  for (; ; i++) {
    const a = points[i - 1], b = points[i];
    l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (left <= l || i === points.length - 1) break;
    left -= l;
  }
  const a = points[i - 1], b = points[i], u = Math.min(1, left / l);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)) };
}
