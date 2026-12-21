import * as THREE from 'three';
import { angleDiff, botInput, DT, Sim, TRACKS, type SkierState } from '@spidi-ski/shared';
import { ChaseCamera } from '../camera/chaseCamera';
import { renderViewports } from '../renderer';
import { SkierModel } from '../render/skierModel';
import { TrackView } from '../render/trackView';

/**
 * The scene behind the menus: a bot skis down the practice slope, the camera circles it slowly.
 * When it reaches the bottom it starts again at the top.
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
      this.sim = new Sim(def);
      this.model = new SkierModel();
      this.view.scene.add(this.model.group);
      const sk = this.sim.skiers[0];
      this.cam = new ChaseCamera({ pos: sk.pos, vel: sk.vel, heading: sk.heading, tuck: 0 });
    }
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private frame(dt: number) {
    const sim = this.sim!, view = this.view!;
    this.time += dt;
    this.acc += dt;
    let sk: SkierState = sim.skiers[0];
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = { x: sk.pos.x, y: sk.pos.y, z: sk.pos.z, h: sk.heading };
      sim.step([botInput(sim, 0)]);
      if (sk.s > sim.track.length - 40) {
        sim.place(0, 6);
        sk = sim.skiers[0];
        this.prev = { x: sk.pos.x, y: sk.pos.y, z: sk.pos.z, h: sk.heading };
        this.cam!.snap({ pos: sk.pos, vel: sk.vel, heading: sk.heading, tuck: 0 });
      }
    }
    const a = this.acc / DT;
    const pos = { x: this.prev.x + (sk.pos.x - this.prev.x) * a, y: this.prev.y + (sk.pos.y - this.prev.y) * a, z: this.prev.z + (sk.pos.z - this.prev.z) * a };
    const heading = this.prev.h + angleDiff(this.prev.h, sk.heading) * a;
    this.model!.update(pos, heading, sim.track.normalAt(pos.x, pos.z, sk.hint), { tuck: sk.tuck, brake: sk.brake, lean: sk.lean, slip: sk.slip, grounded: sk.grounded, push: 0 });
    // the camera circles the skier slowly, a bit from the side and above
    const c = this.cam!;
    c.update(dt, { pos, vel: sk.vel, heading, tuck: sk.tuck }, null);
    const orbit = c.yaw + 0.9 + Math.sin(this.time * 0.12) * 0.7;
    const r = 9;
    const cx = c.focus.x - Math.sin(orbit) * -r, cz = c.focus.z - Math.cos(orbit) * -r;
    const cy = Math.max(c.focus.y + 3.5, sim.track.heightAt(cx, cz, sk.hint).y + 1.5);
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(c.focus.x, c.focus.y + 1, c.focus.z);
    view.update(pos);
    renderViewports(view.scene, [{ camera: this.camera, rect: [0, 0, 1, 1] }]);
  }

  hide() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
