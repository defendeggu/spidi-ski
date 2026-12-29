import * as THREE from 'three';
import { BODY, limbQuat, solveLimb, turn, type Joint, type Rig, type SkierPose } from './skierPose';

/**
 * Figure on a Davos sledge: sitting, feet in front, hands on the rope. Steering sets the foot on the inside
 * into the snow and leans over, "tuck" lies back, "brake" digs in both heels. Gives the same rig as
 * poseSkier: the "skis" are the soles of the boots, the poles are not shown.
 */

/** top of the seat above the snow (m) */
export const SEAT_Y = 0.3;
/** where the rope is tied to the runners: x to each side, y, z (forwards is negative) */
export const ROPE_AT = [0.155, 0.2, -0.56] as const;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;

export function poseSled(p: SkierPose): Rig {
  const back = p.tuck, brake = p.brake, air = p.grounded ? 0 : 1, absorb = p.absorb ?? 0;
  const fall = p.crash > 0 ? Math.min(1, p.crash * 8, (1 - p.crash) * 6) : 0;
  // paddling with the hands: forwards, then a long pull back
  const paddle = p.push > 0 ? Math.sin(Math.min(1, p.push) * Math.PI) : 0;
  const reach = p.push > 0 ? Math.cos(Math.min(1, p.push) * Math.PI) : 0;
  const lean = p.lean;

  // ---- hips on the seat, spine: a little back, far back when lying, forwards to paddle and after a landing
  const pelvis: Joint = { pos: v(lean * 0.05, SEAT_Y + 0.1 - absorb * 0.03, 0.2), quat: turn(-0.12 - back * 0.55 + absorb * 0.2 + paddle * 0.1, -lean * 0.12) };
  const chestPitch = 0.12 - back * 0.95 + brake * -0.2 + absorb * 0.45 + paddle * 0.45;
  const belly: Joint = { pos: v(0, BODY.belly, 0).applyQuaternion(pelvis.quat).add(pelvis.pos), quat: turn((chestPitch - 0.12 - back * 0.55) / 2, -lean * 0.25) };
  const chest: Joint = { pos: v(0, BODY.chest, 0).applyQuaternion(belly.quat).add(belly.pos), quat: turn(chestPitch, -lean * 0.42, -lean * 0.12) };
  const neck = v(0, BODY.neckY, 0).applyQuaternion(chest.quat).add(chest.pos);
  // the head keeps looking down the piste, over the toes when lying
  const head: Joint = { pos: v(0, BODY.neck, 0).applyQuaternion(turn(chestPitch * 0.5, -lean * 0.3)).add(neck), quat: turn(0.05 - back * 0.12 + fall * 0.3, -lean * 0.15, -lean * 0.25) };

  const legs = [-1, 1].map((side) => {
    // the foot on the inside of the turn brakes its side
    const dig = Math.max(brake, side * lean > 0 ? Math.abs(lean) : 0) * (1 - air);
    const sole: Joint = {
      pos: v(side * mix(0.13, 0.27, dig) + side * fall * 0.12, mix(0.2 + back * 0.06 + air * 0.04, 0.03, dig), mix(-0.5 - back * 0.14, -0.46, dig)),
      // toes up; heels first into the snow
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(mix(0.45 + back * 0.35, 0.6, dig), -side * mix(0.05, 0.3, dig), 0, 'YXZ')),
    };
    const ankle = v(0, BODY.ankle, 0.02).applyQuaternion(sole.quat).add(sole.pos);
    const hip = v(side * BODY.hip, -0.03, 0).applyQuaternion(pelvis.quat).add(pelvis.pos);
    const bend = v(side * 0.25, 1, -0.25).normalize();
    // solved from the foot, so the boots stay where they belong
    const { mid: knee } = solveLimb(ankle, hip, BODY.shin, BODY.thigh, bend);
    return { sole, thigh: { pos: hip, quat: limbQuat(hip, knee, bend) }, shin: { pos: knee, quat: limbQuat(knee, ankle, bend) } };
  });

  const arms = [-1, 1].map((side) => {
    const shoulder = v(side * BODY.shoulder, BODY.shoulderY, 0).applyQuaternion(chest.quat).add(chest.pos);
    // on the rope; lying back the arms are longer; in the air one hand on each side of the seat
    const hand = v(side * 0.12 + lean * 0.05, 0.64 + back * 0.02, mix(-0.16, -0.12, back));
    hand.lerp(v(side * 0.24, SEAT_Y + 0.04, 0.02), air * 0.9);
    hand.lerp(v(side * 0.34, 0.33 - paddle * 0.16, 0.12 - reach * 0.34), p.push > 0 ? Math.min(1, paddle * 1.6) : 0);
    if (fall > 0) hand.lerp(v(side * 0.55, 0.95 + Math.sin(p.crash * 40 + side) * 0.2, -0.05 + Math.cos(p.crash * 34) * 0.25), fall);
    const bend = v(side * 0.8, -0.6, 0.6).normalize();
    const { mid: elbow, end } = solveLimb(shoulder, hand, BODY.upperArm, BODY.forearm, bend);
    const forearm: Joint = { pos: elbow, quat: limbQuat(elbow, end, bend) };
    return { upper: { pos: shoulder, quat: limbQuat(shoulder, elbow, bend) } as Joint, forearm, hand: { pos: end, quat: forearm.quat.clone() } as Joint };
  });

  return {
    bones: {
      pelvis, belly, chest, head,
      thighL: legs[0].thigh, thighR: legs[1].thigh, shinL: legs[0].shin, shinR: legs[1].shin,
      upperArmL: arms[0].upper, upperArmR: arms[1].upper, forearmL: arms[0].forearm, forearmR: arms[1].forearm,
      handL: arms[0].hand, handR: arms[1].hand,
    },
    skis: [legs[0].sole, legs[1].sole],
    poles: [arms[0].hand, arms[1].hand],
  };
}
