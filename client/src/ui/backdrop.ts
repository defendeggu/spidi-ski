import * as THREE from 'three';
import { angleDiff, botInput, DT, parseLook, Sim, ticks, TRACKS, type SkierState } from '@spidi-ski/shared';
import { ChaseCamera } from '../camera/chaseCamera';
import { renderViewports, viewAspect } from '../renderer';
import { SkierModel } from '../render/skierModel';
import { TrackView } from '../render/trackView';

/** the bot starts below the start house, the circling camera must not end up inside it (m) */
const BACKDROP_S = 45;

/**
 * The scene behind the menus: a bot skis down the practice slope, the camera circles it slowly.
 * When it reaches the bottom it starts again at the top.
 * Developer aid `?figur=1`: the skier stands still, the camera circles close and the poses cycle
 * (upright → tuck → snowplough → lean → push → air → fall); `&suit=11&female=true` dresses it,
 * `&schlitten=1` puts it on a sledge.
 */
export class Backdrop {
  private camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);
  private view: TrackView | null = null;
  private sim: Sim | null = null;
  private model: SkierModel | null = null;
  private cam: ChaseCamera | null = null;
  private prev = { x: 0, y: 0, z: 0, h: 0 };
  private raf = 0;
  private last = 0;
  private acc = 0;
  private time = 0;

  show() {
    if (!this.view) {
      const def = TRACKS[0];
      this.view = new TrackView(def);
      this.view.buildStart([0]);
      this.view.showStart(0, 1);
      this.sim = new Sim(def);
      this.sim.place(0, BACKDROP_S);
      this.model = new SkierModel(this.figure ? parseLook(Object.fromEntries([...new URLSearchParams(location.search)].map(([k, v]) => [k, k === 'extras' ? { suit: v, ski: v } : v === 'true' || Number(v)]))) : undefined, 1, /[?&]schlitten=1\b/.test(location.search) ? 'sled' : 'race');
      this.view.scene.add(this.model.group);
      const sk = this.sim.skiers[0];
      this.cam = new ChaseCamera({ pos: sk.pos, vel: sk.vel, heading: sk.heading, tuck: 0 });
    }
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      // the first timestamp can lie before show(): a negative step would hurl the camera away
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private readonly figure = /[?&]figur=1\b/.test(location.search);

  private frame(dt: number) {
    const sim = this.sim!, view = this.view!;
    this.time += dt;
    if (this.figure) {
      this.showFigure(sim, view);
      return;
    }
    this.acc += dt;
    let sk: SkierState = sim.skiers[0];
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = { x: sk.pos.x, y: sk.pos.y, z: sk.pos.z, h: sk.heading };
      sim.step([botInput(sim, 0)]);
      if (sk.s > sim.track.length - 40) {
        sim.place(0, BACKDROP_S);
        sk = sim.skiers[0];
        this.prev = { x: sk.pos.x, y: sk.pos.y, z: sk.pos.z, h: sk.heading };
        this.cam!.snap({ pos: sk.pos, vel: sk.vel, heading: sk.heading, tuck: 0 });
      }
    }
    const a = this.acc / DT;
    const pos = { x: this.prev.x + (sk.pos.x - this.prev.x) * a, y: this.prev.y + (sk.pos.y - this.prev.y) * a, z: this.prev.z + (sk.pos.z - this.prev.z) * a };
    const heading = this.prev.h + angleDiff(this.prev.h, sk.heading) * a;
    this.model!.update(pos, heading, sim.track.normalAt(pos.x, pos.z, sk.hint), { tuck: sk.tuck, brake: sk.brake, lean: sk.lean, slip: sk.slip, grounded: sk.grounded, push: 0, crash: sk.crashTicks > 0 ? 1 - sk.crashTicks / ticks(sim.tuning.crashMs) : 0 });
    // the camera circles the skier slowly, a bit from the side and above
    const c = this.cam!;
    c.update(dt, { pos, vel: sk.vel, heading, tuck: sk.tuck }, null);
    const orbit = c.yaw + 0.9 + Math.sin(this.time * 0.12) * 0.7;
    const r = 6;
    const cx = c.focus.x - Math.sin(orbit) * -r, cz = c.focus.z - Math.cos(orbit) * -r;
    const cy = Math.max(c.focus.y + 2.1, sim.track.heightAt(cx, cz, sk.hint).y + 1.5);
    this.camera.position.set(cx, cy, cz);
    // the menu covers the left side: look past the skier, so he rides on the right (not on narrow screens)
    const aspect = viewAspect();
    const shift = aspect > 1.2 ? 0.36 : 0;
    const dx = c.focus.x - cx, dz = c.focus.z - cz;
    this.camera.lookAt(c.focus.x + dz * shift, c.focus.y + 1.1, c.focus.z - dx * shift);
    view.animate(dt, 0, Math.max(0, 1 - Math.abs(sim.course.finishS - sk.s) / 120), 0, [sk.pos]);
    view.update(pos);
    renderViewports(view.scene, [{ camera: this.camera, rect: [0, 0, 1, 1] }]);
  }

  private showFigure(sim: Sim, view: TrackView) {
    document.getElementById('ui')!.style.display = 'none';
    const sk = sim.skiers[0];
    const t = this.time;
    // `&p=<0..6>` holds one pose, `&a=<degrees>` one camera angle (screenshots)
    const q = new URLSearchParams(location.search);
    const fixed = q.has('p') ? Number(q.get('p')) : null;
    const phase = fixed ?? Math.floor(t / 2.5) % 7, k = fixed !== null ? 1 : Math.min(1, (t % 2.5) / 0.8);
    const pose = { tuck: 0, brake: 0, lean: 0, slip: 0, grounded: true, push: 0, crash: 0 };
    if (phase === 1) pose.tuck = k;
    if (phase === 2) pose.brake = k;
    if (phase === 3) pose.lean = fixed !== null ? 0.8 : Math.sin(t * 2);
    if (phase === 4) pose.push = fixed !== null ? 0.5 : (t * 1.4) % 1;
    if (phase === 5) pose.grounded = false;
    if (phase === 6) pose.crash = fixed !== null ? 0.6 : Math.max(0.001, (t % 2.5) / 2.5);
    this.model!.update(sk.pos, sk.heading, sim.track.normalAt(sk.pos.x, sk.pos.z, sk.hint), pose);
    const a = sk.heading + (q.has('a') ? (Number(q.get('a')) * Math.PI) / 180 : t * 0.35);
    // `&z=1`: close-up of the head
    const near = q.has('z');
    const r = near ? 0.9 : 2.6;
    this.camera.position.set(sk.pos.x - Math.sin(a) * r, sk.pos.y + (near ? 1.45 : 1.2), sk.pos.z - Math.cos(a) * r);
    this.camera.lookAt(sk.pos.x, sk.pos.y + (near ? 1.3 : 0.8), sk.pos.z);
    view.update(sk.pos);
    renderViewports(view.scene, [{ camera: this.camera, rect: [0, 0, 1, 1] }]);
  }

  hide() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
