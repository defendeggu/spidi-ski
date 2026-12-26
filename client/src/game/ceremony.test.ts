import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildTrack, TRACKS } from '@spidi-ski/shared';
import { BODY, BONES } from '../render/skierPose';
import { poseStanding, restHand } from '../render/standPose';

vi.mock('../renderer', () => ({ graphics: 'low', viewAspect: () => 1.6 }));
const { ceremonyAt } = await import('./ceremony');
const { stagePlace } = await import('../render/podium');

describe('award ceremony', () => {
  it('one thing after the other: medal, flowers, cheering', () => {
    const first = (key: 'raise' | 'worn' | 'grab' | 'offer' | 'given' | 'aside' | 'joy', v: number) => {
      for (let t = 0; t < 13; t += 0.02) if (ceremonyAt(t)[key] >= v) return t;
      return Infinity;
    };
    // lifted before it is lowered, around the neck before she lets go and he stands up
    expect(ceremonyAt(first('worn', 0.01))).toMatchObject({ raise: 1, bow: 1, free: 0 });
    expect(ceremonyAt(first('grab', 0.99) + 0.1).free).toBe(1);
    expect(ceremonyAt(first('given', 0.01))).toMatchObject({ offer: 1, reach: 1, taken: true });
    expect(first('aside', 0.01)).toBeGreaterThan(first('given', 0.99));
    expect(first('joy', 0.01)).toBeGreaterThan(first('given', 0.99));
    expect(ceremonyAt(12)).toMatchObject({ joy: 1, aside: 1, bow: 0, worn: 1 });
  });

  it('the stage stands inside the run-out of every piste, on nearly level ground', () => {
    for (const def of TRACKS) {
      const t = buildTrack(def);
      for (const sun of [{ x: 1, z: 0 }, { x: -1, z: 0.2 }, { x: 0, z: 1 }, { x: 0.3, z: -1 }]) {
        const { corners, position } = stagePlace(t, sun);
        for (const c of corners) {
          const back = (c.x - t.center(t.length).x) * t.tangent(t.length).x + (c.z - t.center(t.length).z) * t.tangent(t.length).z;
          expect(back, def.id).toBeGreaterThan(0);
          const from = finishCentre(t);
          expect(Math.hypot(c.x - from.x, c.z - from.z), def.id).toBeLessThan(t.runout.radius - 1);
          // the front of the floor may be a step, not a wall
          expect(position.y - t.heightAt(c.x, c.z).y, def.id).toBeLessThan(1.9);
        }
      }
    }
  });
});

function finishCentre(t: ReturnType<typeof buildTrack>) {
  const c = t.center(t.length), tg = t.tangent(t.length), l = Math.hypot(tg.x, tg.z);
  return { x: c.x + (tg.x / l) * t.runout.centre, z: c.z + (tg.z / l) * t.runout.centre };
}

describe('figure on its feet', () => {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const cases = {
    ruhig: { bow: 0, hands: [restHand(-1), restHand(1)] },
    verbeugt: { bow: 0.62, hands: [restHand(-1), restHand(1)] },
    jubelnd: { bow: 0, hands: [V(-0.42, 1.92, -0.1), V(0.42, 1.92, -0.1)] },
    gehend: { bow: 0, hands: [restHand(-1), restHand(1)], phase: 1, stride: 1 },
  } satisfies Record<string, Parameters<typeof poseStanding>[0]>;
  for (const [name, pose] of Object.entries(cases))
    it(`${name}: limbs keep their length, boots meet the shins, no broken numbers`, () => {
      const rig = poseStanding(pose);
      for (const n of BONES) for (const k of [...rig.bones[n].pos.toArray(), ...rig.bones[n].quat.toArray()]) expect(Number.isFinite(k), n).toBe(true);
      for (const [i, s] of (['L', 'R'] as const).entries()) {
        const { [`thigh${s}` as const]: hip, [`shin${s}` as const]: knee, [`forearm${s}` as const]: elbow, [`hand${s}` as const]: hand } = rig.bones;
        const ankle = V(0, BODY.ankle, 0.02).applyQuaternion(rig.skis[i].quat).add(rig.skis[i].pos);
        expect(V(0, BODY.thigh, 0).applyQuaternion(hip.quat).add(hip.pos).distanceTo(knee.pos)).toBeLessThan(0.002);
        expect(V(0, BODY.shin, 0).applyQuaternion(knee.quat).add(knee.pos).distanceTo(ankle)).toBeLessThan(0.02);
        expect(elbow.pos.distanceTo(hand.pos)).toBeCloseTo(BODY.forearm, 3);
      }
    });
});
