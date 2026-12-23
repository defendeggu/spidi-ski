import * as THREE from 'three';
import type { Track, Vec3 } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { Helicopter } from '../render/helicopter';
import { html, setHtml } from '../ui/html';

/** length of the scene, and from when on a key skips it (s) */
const DURATION = 11;
const SKIP_FROM = 0.8;
/** rope below the helicopter (m) */
const ROPE = 10;
/** the patient is drawn a little larger, to be recognised under the helicopter */
const PATIENT = 1.35;
/** the patient leaves the ground, the helicopter has climbed, it starts to fly away (s) */
const LIFT = 1.6, UP = 5.5, AWAY = 4.2;
const CLIMB = 20, CLIMB_ON = 2.2, SPEEDUP = 5;
/** the camera flies along: place behind and beside the patient, height above him (m), share of the way it keeps up, half the height of the picture between the bars at a distance of 1 m */
const CAM = { back: 17, side: 12, up: 4, climb: 0.9, away: 0.8, clear: 3, half: 0.52 };

const ease = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** Way of the helicopter after `t` seconds: height of the patient over the place of the fall, metres flown away. */
export function rescueFlight(t: number) {
  const flown = Math.max(0, t - AWAY);
  return { up: CLIMB * ease(LIFT, UP, t) + CLIMB_ON * Math.max(0, t - UP), away: (SPEEDUP * flown * flown) / 2, lean: ease(AWAY, AWAY + 1.5, t) };
}

/**
 * The end of a single race after three falls: the helicopter lifts the patient off the snow and flies away
 * with him on the rope. A short film, drawn live in the scene of the race.
 */
export class Rescue {
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.3, 9000);
  /** what the shadow box follows */
  readonly focus = new THREE.Vector3();
  private readonly heli = new Helicopter();
  private readonly patient = new THREE.Group();
  private readonly rope: THREE.Mesh;
  private readonly items: { dispose(): void }[] = [];
  private readonly panel = document.createElement('div');
  private readonly from: THREE.Vector3;
  private readonly eye: THREE.Vector3;
  private readonly dir: THREE.Vector3;
  private readonly look = new THREE.Vector3();
  private time = 0;
  private clicked = false;

  constructor(private readonly scene: THREE.Scene, private readonly parent: HTMLElement, private readonly t: Track, at: { pos: Vec3; s: number; d: number; hint: number }, suit: number) {
    const tg = t.tangent(at.s), side = at.d > 0 ? -1 : 1;
    this.from = new THREE.Vector3(at.pos.x, t.heightAt(at.pos.x, at.pos.z, at.hint).y + 0.35, at.pos.z);
    this.dir = new THREE.Vector3(tg.x, 0, tg.z);
    // the camera starts above the piste, uphill of the place and towards the middle
    this.eye = this.from.clone().addScaledVector(this.dir, -CAM.back).add(new THREE.Vector3(-tg.z * side * CAM.side, 0, tg.x * side * CAM.side));
    this.eye.y = this.from.y + CAM.up;
    this.rope = this.build(suit);
    this.patient.scale.setScalar(PATIENT);
    scene.add(this.heli.group, this.patient, this.rope);
    this.panel.className = 'rescue';
    setHtml(this.panel, html`<div class="rescue-top"></div><div class="rescue-text"><b>Drei Stürze – das Rennen ist vorbei</b><span>Die Rettung fliegt dich ins Spital. Gute Besserung!</span><small>Weiter mit Taste oder Klick</small></div>`);
    this.panel.addEventListener('pointerdown', () => (this.clicked = true));
    parent.appendChild(this.panel);
    parent.classList.add('rescue-on');
    this.update(0, false);
  }

  /** Rescue bag with the patient strapped in, helmet still on, skis beside him. */
  private build(suit: number) {
    const mesh = (g: THREE.BufferGeometry, color: number, parent: THREE.Object3D = this.patient) => {
      const m = new THREE.MeshLambertMaterial({ color }), x = new THREE.Mesh(g, m);
      x.castShadow = graphics !== 'low';
      this.items.push(g, m);
      parent.add(x);
      return x;
    };
    mesh(new THREE.CapsuleGeometry(0.33, 1.25, 5, 12).rotateX(Math.PI / 2).scale(1, 0.72, 1), 0xf06a1c);
    for (const z of [-0.45, 0, 0.45]) mesh(new THREE.TorusGeometry(0.34, 0.03, 5, 16).scale(1, 0.74, 1).translate(0, 0, z), 0x20242c);
    mesh(new THREE.SphereGeometry(0.17, 12, 9).translate(0, 0.1, -1.02), suit);
    mesh(new THREE.SphereGeometry(0.125, 10, 8).translate(0, 0.19, -1.0), 0xe8b995);
    for (const x of [-0.43, 0.43]) mesh(new THREE.BoxGeometry(0.08, 0.03, 1.9).translate(x, 0.02, 0), suit);
    // four straps meet at the hook
    for (const x of [-0.3, 0.3]) for (const z of [-0.7, 0.7]) {
      const a = new THREE.Vector3(x, 0.1, z), d = new THREE.Vector3(0, 1.5, 0).sub(a);
      mesh(new THREE.CylinderGeometry(0.014, 0.014, d.length(), 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(x / 2, 0.8, z / 2), 0xdfe3ea);
    }
    return mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 5).translate(0, -0.5, 0), 0x1c2028, this.scene as unknown as THREE.Object3D);
  }

  /** Next picture; true when the film is over. `skip`: somebody pressed a key. */
  update(dt: number, skip: boolean) {
    this.time += dt;
    const { up, away, lean } = rescueFlight(this.time), t = this.time;
    const patient = this.patient.position.copy(this.from).addScaledVector(this.dir, away);
    patient.y += up;
    // in the air the patient swings a little and trails behind
    const free = ease(LIFT, LIFT + 2, t), swing = Math.sin(t * 1.5) * 0.5 * free, trail = lean * 3;
    const heli = this.heli.group.position.copy(patient).addScaledVector(this.dir, trail);
    heli.y += ROPE + 1.5 + Math.sin(t * 1.1) * 0.12;
    patient.x += -this.dir.z * swing;
    patient.z += this.dir.x * swing;
    const yaw = Math.atan2(-this.dir.x, -this.dir.z);
    this.heli.group.rotation.set(-0.14 * lean, yaw, Math.sin(t * 0.8) * 0.03, 'YXZ');
    this.patient.rotation.set(0, yaw + Math.sin(t * 0.45) * 0.7 * free, 0);
    this.heli.update(dt, 1);
    const hook = new THREE.Vector3(0, 0.75, -0.3).applyEuler(this.heli.group.rotation).add(heli), low = patient.clone().setY(patient.y + 1.5 * PATIENT), d = hook.clone().sub(low);
    this.rope.position.copy(hook);
    this.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    this.rope.scale.y = d.length();
    // both in the picture; the camera follows and falls behind, so they fly off into the distance
    this.look.lerpVectors(patient, heli, 0.65);
    const cam = this.camera.position.copy(this.eye).addScaledVector(this.dir, away * CAM.away);
    cam.y = Math.max(cam.y + up * CAM.climb, this.t.heightAt(cam.x, cam.z).y + CAM.clear);
    this.focus.copy(patient);
    this.camera.aspect = Math.max(0.4, window.innerWidth / window.innerHeight);
    // the middle of the picture lies in the middle between the black bars, whatever height the text takes
    const h = Math.max(1, window.innerHeight), [top, text] = Array.from(this.panel.children, (x) => x.clientHeight / h);
    this.camera.fov = (2 * Math.atan(CAM.half / Math.max(0.4, 1 - top - text)) * 180) / Math.PI;
    this.camera.setViewOffset(1, 1, 0, (text - top) / 2, 1, 1);
    this.camera.lookAt(this.look);
    return t > DURATION || (t > SKIP_FROM && (skip || this.clicked));
  }

  dispose() {
    this.scene.remove(this.heli.group, this.patient, this.rope);
    this.heli.dispose();
    this.items.forEach((x) => x.dispose());
    this.panel.remove();
    this.parent.classList.remove('rescue-on');
  }
}
