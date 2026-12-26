import * as THREE from 'three';
import { rng, type Look, type Medal, type Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';
import { Bouquet, Confetti, Medallion, type Loop } from '../render/awards';
import { PODIUM, Stage } from '../render/podium';
import { SkierModel } from '../render/skierModel';
import { restHand } from '../render/standPose';
import { html } from '../ui/html';
import { ease, FilmFrame, type Film } from './film';

/** Whoever stands on the podium, best first. */
export interface Honour {
  title: string;
  /** the winner's line */
  text: string;
  /** medal of the winner; second and third always get silver and bronze */
  medal: Medal;
  people: { name: string; look: Look; number: number }[];
}

const DURATION = 13;
/** the woman with the medals */
const HOST_LOOK: Look = { suit: 0, helmet: 0, ski: 0, small: false, female: true };
/** places on the stage (m): x to the right, z towards the audience; where she stands, steps aside to and over which corner */
const HOST = { x: 0.32, y: 0.2, z: 0.84 }, ASIDE = { x: 2.3, z: 1 }, CORNER = { x: 1.2, z: 1.75 };
/** where the flowers change hands, seen from the winner's feet */
const GIFT = new THREE.Vector3(0.16, 1.12, 0.44);
const CLAP_HZ = 2.6;

/** What everybody does after `t` seconds, each value 0..1. */
export function ceremonyAt(t: number) {
  return {
    /** she lifts the medal, lowers it over his head, and it lies around his neck */
    raise: ease(1.4, 2.4, t), lower: ease(2.5, 3.3, t), worn: ease(3, 3.45, t),
    bow: ease(1.3, 2.3, t) * (1 - ease(3.5, 4.3, t)),
    /** her hands are free again */
    free: ease(3.4, 4.1, t),
    /** she turns to the table, takes the flowers, turns back and hands them over */
    turn: ease(3.9, 4.6, t) * (1 - ease(4.9, 5.6, t)), grab: ease(4.1, 4.7, t), offer: ease(5.0, 5.8, t),
    taken: t >= TAKE, reach: ease(5.4, 6.1, t), given: ease(GIVE, GIVE + 0.35, t), done: ease(6.5, 7, t),
    aside: ease(6.7, 8.3, t),
    /** arms up */
    joy: ease(7.2, 7.9, t),
  };
}
const TAKE = 4.7, GIVE = 6.2;

const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = (a: THREE.Vector3, b: THREE.Vector3, k: number) => a.clone().lerp(b, k);

/** Camera on the stage: place, point it looks at, half the height and width it shows (m). */
const SHOTS = [
  { t: 0, at: V(-2.9, 1.9, 6.4), look: V(0, 1.35, 0), half: 1.75, wide: 2 },
  { t: 1.9, at: V(-1.75, 1.85, 2.8), look: V(0.08, 1.62, 0.3), half: 0.8, wide: 0.75 },
  { t: 6.4, at: V(-1.45, 1.8, 2.75), look: V(0.08, 1.6, 0.3), half: 0.8, wide: 0.75 },
  { t: 8.4, at: V(-0.5, 1.6, 5), look: V(0, 1.45, 0), half: 1.45, wide: 1.9 },
  { t: DURATION, at: V(0.7, 1.75, 5.8), look: V(0, 1.45, 0), half: 1.5, wide: 1.9 },
];

/**
 * Award ceremony after a race: a woman hangs the medal around the winner's neck and gives him flowers, then
 * all three cheer. Like the rescue a short film, drawn live in the run-out in front of the grandstand.
 */
export class Ceremony implements Film {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 9000);
  readonly focus = new THREE.Vector3();
  cheer = 0;
  private readonly stage: Stage;
  private readonly people: SkierModel[];
  private readonly medals: Medallion[];
  private readonly host = new SkierModel(HOST_LOOK, 0, 'host');
  private readonly flowers = new Bouquet();
  private readonly confetti = new Confetti(graphics === 'low' ? 70 : 160, rng(77));
  private readonly frame: FilmFrame;
  private time = 0;

  constructor(private readonly scene: THREE.Scene, parent: HTMLElement, private readonly t: Track, honour: Honour, sun: { x: number; z: number }) {
    const people = honour.people.slice(0, PODIUM.length);
    this.stage = new Stage(t, honour.title, people.length, sun);
    this.people = people.map((p) => new SkierModel(p.look, p.number, 'podium'));
    this.medals = people.map((_, i) => new Medallion(i ? ((3 - i) as Medal) : honour.medal));
    this.stage.group.add(...this.people.map((p) => p.group), ...this.medals.map((m) => m.group), this.host.group, this.flowers.group, this.confetti.mesh);
    scene.add(this.stage.group);
    this.stage.group.updateWorldMatrix(true, true);
    this.focus.copy(this.stage.group.position);
    const rest = people.slice(1).map((p, i) => `${i + 2}. ${p.name}`).join(' · ');
    this.frame = new FilmFrame(parent, html`<b>${honour.text}</b>${rest ? html`<span>${rest}</span>` : ''}<small>Weiter mit Taste oder Klick</small>`, html`<b>Siegerehrung</b><span>${honour.title}</span>`);
    this.update(0, false);
  }

  /** point of a figure in the frame of the stage */
  private at(who: SkierModel, bone: Parameters<SkierModel['point']>[0], x: number, y: number, z: number) {
    return this.stage.group.worldToLocal(who.point(bone, V(x, y, z)));
  }

  /** a point of the stage as seen by a figure standing there */
  private local(p: THREE.Vector3, pos: THREE.Vector3, yaw: number, scale: number) {
    return p.clone().sub(pos).applyAxisAngle(V(0, 1, 0), -yaw).divideScalar(scale);
  }

  update(dt: number, skip: boolean) {
    this.time += dt;
    const t = this.time, a = ceremonyAt(t);
    this.cheer = t < 3 ? 0.35 : t < 7 ? 0.6 : 1;
    const gift = V(0, PODIUM[0].h, 0).add(GIFT);
    this.people.forEach((p, i) => this.athlete(p, i, a, gift));
    this.hostess(a, gift);
    this.medals.forEach((m, i) => m.place(i ? this.wornLoop(this.people[i]) : this.winnersLoop(a), V(0, 0, 1)));
    this.carryFlowers(a);
    this.confetti.update(dt, t > 7.2);
    this.shoot(t);
    return this.frame.over(t, DURATION, skip);
  }

  // ---------------------------------------------------------------- figures

  private athlete(p: SkierModel, i: number, a: ReturnType<typeof ceremonyAt>, gift: THREE.Vector3) {
    const t = this.time, place = PODIUM[i], scale = p.group.scale.y;
    const hop = i ? 0 : a.joy * Math.max(0, Math.sin((t - 7.6) * 5.2)) * 0.1 * (t < 11 ? 1 : 0);
    const pos = V(place.x, place.h + hop, 0), sway = Math.sin(t * 1.3 + i * 2) * 0.02;
    // second and third applaud, then raise their arms as well
    const clap = i ? ease(3.4, 3.9, t) * (1 - a.joy) : 0;
    const wave = Math.sin(t * 5.2 + i) * 0.05;
    const hands = ([-1, 1] as const).map((side) => {
      let h = restHand(side).add(V(0, sway, 0));
      if (clap) h = mix(h, this.clapping(side, i), clap);
      if (!i && side > 0) {
        const own = this.local(gift, pos, Math.PI, scale);
        h = mix(h, own, a.reach);
      }
      return mix(h, V(side * (i ? 0.36 : 0.42), 1.92, -0.12 + wave * side), a.joy);
    }) as [THREE.Vector3, THREE.Vector3];
    p.stand(pos, Math.PI + sway, { bow: i ? 0 : a.bow * 0.62, hands });
  }

  private clapping(side: -1 | 1, i: number) {
    const open = 0.05 + 0.1 * Math.abs(Math.sin(this.time * Math.PI * CLAP_HZ + i));
    return V(side * open, 1.28, -0.33);
  }

  private hostess(a: ReturnType<typeof ceremonyAt>, gift: THREE.Vector3) {
    // on her way aside she walks around the table
    const k = a.aside, q = (from: number, over: number, to: number) => (1 - k) ** 2 * from + 2 * (1 - k) * k * over + k * k * to;
    const x = q(HOST.x, CORNER.x, ASIDE.x), z = q(HOST.z, CORNER.z, ASIDE.z);
    const pos = V(x, HOST.y * (1 - ease(0.12, 0.3, k)), z);
    const toWinner = yawTo(-x, -z), table = this.stage.table;
    let yaw = toWinner + (yawTo(table.x - x, table.z - z) - toWinner) * a.turn;
    const walking = ease(0, 0.12, k) * (1 - ease(0.88, 1, k));
    const ahead = yawTo(q(HOST.x, CORNER.x, ASIDE.x + 0.4) - HOST.x + 0.3, 0.2);
    yaw += (ahead - yaw) * walking;
    // at the end she claps half turned to the audience
    yaw += (yawTo(-1, 0.75) - yaw) * ease(0.85, 1, k);

    const neck = this.at(this.people[0], 'head', 0, 0, 0);
    const side = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), yaw).cross(V(0, 1, 0));
    const hands = ([-1, 1] as const).map((s) => {
      const see = (p: THREE.Vector3) => this.local(p, pos, yaw, 1);
      const over = see(neck.clone().addScaledVector(side, s * 0.19).add(V(0, 0.2 - a.lower * 0.36, 0)));
      let h = mix(V(s * 0.13, 1.24, -0.36), over, a.raise);
      h = mix(h, restHand(s), a.free);
      if (s > 0) {
        // her right hand takes the flowers from the table
        h = mix(h, see(this.stage.flowerSpot()), a.grab * (1 - a.offer));
        h = mix(h, see(gift), a.offer * (1 - a.done));
      }
      return a.aside > 0.9 ? mix(h, this.clapping(s, 5), ease(0.9, 1, a.aside)) : h;
    }) as [THREE.Vector3, THREE.Vector3];
    this.host.stand(pos, yaw, { bow: 0.05 + 0.12 * a.raise * (1 - a.free), hands, phase: k * 12, stride: walking });
  }

  // ---------------------------------------------------------------- medal and flowers

  /** ribbon around the neck, the medal on the chest */
  private wornLoop(p: SkierModel): Loop {
    const low = this.at(p, 'chest', 0, 0.075, -0.142);
    return {
      left: this.at(p, 'chest', 0.085, 0.29, -0.03), back: this.at(p, 'chest', 0, 0.335, 0.085), right: this.at(p, 'chest', -0.085, 0.29, -0.03),
      low, bulge: this.at(p, 'chest', 0, 0.075, -0.235).sub(low),
    };
  }

  /** first held open between her hands, then around his neck */
  private winnersLoop(a: ReturnType<typeof ceremonyAt>): Loop {
    // her left hand is on his right side
    const l = this.at(this.host, 'handL', 0, 0.05, 0), r = this.at(this.host, 'handR', 0, 0.05, 0), worn = this.wornLoop(this.people[0]);
    const mid = mix(l, r, 0.5), away = V(-mid.x, 0, -mid.z).normalize();
    const held: Loop = { left: l, right: r, back: mid.clone().addScaledVector(away, 0.05 + 0.17 * a.raise), low: mid.clone().addScaledVector(away, -0.07).add(V(0, -0.3, 0)) };
    return { left: mix(held.left, worn.left.x < worn.right.x ? worn.left : worn.right, a.worn), right: mix(held.right, worn.left.x < worn.right.x ? worn.right : worn.left, a.worn), back: mix(held.back, worn.back, a.worn), low: mix(held.low, worn.low, a.worn), bulge: worn.bulge!.clone().multiplyScalar(a.worn) };
  }

  private carryFlowers(a: ReturnType<typeof ceremonyAt>) {
    if (!a.taken) return void this.flowers.place(this.stage.flowerSpot(), 0);
    // from the table into her hand, then into his
    const hers = this.at(this.host, 'handR', 0, 0.05, 0), his = this.at(this.people[0], 'handR', 0, 0.05, 0);
    this.flowers.place(mix(mix(this.stage.flowerSpot(), hers, ease(TAKE, TAKE + 0.2, this.time)), his, a.given), 0.25 * (1 - a.joy) * a.offer + 0.1 * Math.sin(this.time * 5.2) * a.joy);
  }

  // ---------------------------------------------------------------- camera

  private shoot(t: number) {
    const k = Math.max(0, SHOTS.findIndex((s) => s.t > t) - 1), last = t >= SHOTS[SHOTS.length - 1].t;
    const from = SHOTS[last ? SHOTS.length - 2 : k], to = SHOTS[last ? SHOTS.length - 1 : k + 1], u = ease(from.t, to.t, t);
    const at = this.stage.group.localToWorld(mix(from.at, to.at, u)), look = this.stage.group.localToWorld(mix(from.look, to.look, u));
    at.y = Math.max(at.y, this.t.heightAt(at.x, at.z).y + 0.8);
    this.camera.position.copy(at);
    const d = at.distanceTo(look), num = (key: 'half' | 'wide') => (from[key] + (to[key] - from[key]) * u) / d;
    this.frame.aim(this.camera, look, num('half'), num('wide'));
  }

  dispose() {
    this.scene.remove(this.stage.group);
    this.stage.dispose();
    this.people.forEach((p) => p.dispose());
    this.medals.forEach((m) => m.dispose());
    this.host.dispose();
    this.flowers.dispose();
    this.confetti.dispose();
    this.frame.dispose();
  }
}
