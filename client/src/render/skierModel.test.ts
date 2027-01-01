import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildBody } from './skierBody';
import { poseSled, SEAT_Y } from './sledPose';
import { skiGeometry } from './skierGear';
import { BODY, BONES, poseSkier, solveLimb, type SkierPose } from './skierPose';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const base: SkierPose = { tuck: 0, brake: 0, lean: 0, slip: 0, grounded: true, push: 0, crash: 0 };
const poses: Record<string, SkierPose> = {
  aufrecht: base,
  hocke: { ...base, tuck: 1 },
  pflug: { ...base, brake: 1 },
  links: { ...base, lean: -1 },
  rechts: { ...base, lean: 1, tuck: 0.5 },
  stoss: { ...base, push: 0.5 },
  luft: { ...base, grounded: false },
  landung: { ...base, absorb: 1 },
  landungHocke: { ...base, absorb: 1, tuck: 1 },
  sturz: { ...base, crash: 0.6 },
};

describe('limb IK', () => {
  it('keeps both bone lengths and bends towards the given side', () => {
    const { mid, end } = solveLimb(V(0, 0, 0), V(0.1, 0.6, 0.1), 0.43, 0.44, V(0, 0, -1));
    expect(mid.length()).toBeCloseTo(0.43, 5);
    expect(mid.distanceTo(end)).toBeCloseTo(0.44, 5);
    expect(mid.z).toBeLessThan(0);
  });

  it('stretches when the target is out of reach', () => {
    const { end } = solveLimb(V(0, 0, 0), V(0, 3, 0), 0.4, 0.4, V(0, 0, -1));
    expect(end.y).toBeCloseTo(0.8, 3);
  });
});

describe('skier pose', () => {
  for (const [name, pose] of Object.entries(poses))
    it(`${name}: boots on the skis, legs keep their length, no broken numbers`, () => {
      const rig = poseSkier(pose);
      for (const n of BONES) for (const k of [...rig.bones[n].pos.toArray(), ...rig.bones[n].quat.toArray()]) expect(Number.isFinite(k), n).toBe(true);
      for (const [i, s] of (['L', 'R'] as const).entries()) {
        const hip = rig.bones[`thigh${s}`], knee = rig.bones[`shin${s}`];
        const ankle = V(0, BODY.ankle, 0.02).applyQuaternion(rig.skis[i].quat).add(rig.skis[i].pos);
        // the bones start at hip and knee and end exactly at knee and ankle
        expect(V(0, BODY.thigh, 0).applyQuaternion(hip.quat).add(hip.pos).distanceTo(knee.pos)).toBeLessThan(0.002);
        expect(V(0, BODY.shin, 0).applyQuaternion(knee.quat).add(knee.pos).distanceTo(ankle)).toBeLessThan(0.002);
      }
    });

  it('a turn moves the hips to the inside and bends the inner leg more', () => {
    const rig = poseSkier({ ...base, lean: 1 });
    expect(rig.bones.pelvis.pos.x).toBeGreaterThan(0.2);
    const reach = (s: 'L' | 'R', i: number) => rig.bones[`thigh${s}`].pos.distanceTo(rig.skis[i].pos);
    expect(reach('R', 1)).toBeLessThan(reach('L', 0));
  });
});

describe('pose on the sledge', () => {
  const sled = { ...poses, liegen: { ...base, tuck: 1, lean: 0.6 } };
  for (const [name, pose] of Object.entries(sled))
    it(`${name}: sits on the seat, limbs keep their length, boots not below the snow`, () => {
      const rig = poseSled(pose);
      for (const n of BONES) for (const k of [...rig.bones[n].pos.toArray(), ...rig.bones[n].quat.toArray()]) expect(Number.isFinite(k), n).toBe(true);
      expect(rig.bones.pelvis.pos.y).toBeGreaterThan(SEAT_Y);
      expect(rig.bones.pelvis.pos.y).toBeLessThan(SEAT_Y + 0.15);
      for (const [i, s] of (['L', 'R'] as const).entries()) {
        const hip = rig.bones[`thigh${s}`], knee = rig.bones[`shin${s}`];
        const ankle = V(0, BODY.ankle, 0.02).applyQuaternion(rig.skis[i].quat).add(rig.skis[i].pos);
        expect(V(0, BODY.thigh, 0).applyQuaternion(hip.quat).add(hip.pos).distanceTo(knee.pos)).toBeLessThan(0.002);
        expect(V(0, BODY.shin, 0).applyQuaternion(knee.quat).add(knee.pos).distanceTo(ankle)).toBeLessThan(0.002);
        expect(rig.skis[i].pos.y).toBeGreaterThan(0);
      }
    });

  it('steering right sets the right foot into the snow', () => {
    const rig = poseSled({ ...base, lean: 1 });
    expect(rig.skis[1].pos.y).toBeLessThan(0.06);
    expect(rig.skis[0].pos.y).toBeGreaterThan(0.15);
  });
});

describe('body surface', () => {
  const { geometry } = buildBody(0.03);
  const pos = geometry.getAttribute('position'), idx = geometry.getIndex()!;

  it('is closed: every edge belongs to two triangles in opposite directions', () => {
    const edges = new Map<string, number>();
    for (let i = 0; i < idx.count; i += 3)
      for (let k = 0; k < 3; k++) {
        const e = `${idx.getX(i + k)}>${idx.getX(i + ((k + 1) % 3))}`;
        edges.set(e, (edges.get(e) ?? 0) + 1);
      }
    let open = 0;
    for (const [e, n] of edges) if (edges.get(e.split('>').reverse().join('>')) !== n) open++;
    expect(open).toBe(0);
  });

  it('faces outwards and has full bone weights', () => {
    let volume = 0;
    const p = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i));
    for (let i = 0; i < idx.count; i += 3) volume += p(i).dot(p(i + 1).cross(p(i + 2))) / 6;
    // a slim adult without head and feet
    expect(volume).toBeGreaterThan(0.04);
    expect(volume).toBeLessThan(0.09);
    const w = geometry.getAttribute('skinWeight');
    for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4);
  });
});

it('the chequered ski has the same shape and two clean colours on top', () => {
  const colors = { suit: new THREE.Color(0xff0000), dark: new THREE.Color(0), light: new THREE.Color(1, 1, 1) };
  const plain = skiGeometry(colors), flag = skiGeometry(colors, true);
  expect(flag.attributes.position.array).toEqual(plain.attributes.position.array);
  const c = flag.attributes.color.array as Float32Array, seen = { 0: 0, 1: 0 };
  // no cell fades from one colour into the other, and nothing of the normal colour is left
  for (let i = 0; i < c.length; i += 18) {
    expect(new Set(c.slice(i, i + 18)).size).toBe(1);
    seen[c[i] as 0 | 1]++;
  }
  expect(seen[1]).toBe(60);
});
