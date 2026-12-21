import * as THREE from 'three';
import { angleDiff, DT, EV, makeInput, Sim, speedOf, BTN, type SkierState, type TrackDef, type Vec3 } from '@spidi-ski/shared';
import { audio } from './audio/audio';
import { ChaseCamera, viewportRects, type CamTarget } from './camera/chaseCamera';
import { input, rumble, type DeviceSlot } from './input/input';
import { renderViewports } from './renderer';
import { SkierModel, SUIT_COLORS } from './render/skierModel';
import { TrackView } from './render/trackView';
import { DebugOverlay } from './ui/debug';
import { formatTime, Hud } from './ui/hud';

export interface PlayerSetup {
  name: string;
  slot: DeviceSlot;
}

export interface GameOptions {
  track: TrackDef;
  players: PlayerSetup[];
  /** `?debug=1`: overlay with tuning sliders and the racing line */
  debug: boolean;
}

/** the finish line lies this far before the end of the piste (the run-out follows) */
export const FINISH_BEFORE_END = 35;
/** a pole push animates this many ticks */
const PUSH_ANIM = 22;

/** Snapshot of a skier for interpolating between two ticks. */
interface Snap {
  pos: Vec3;
  heading: number;
}
const snap = (s: SkierState): Snap => ({ pos: { ...s.pos }, heading: s.heading });

interface Player {
  setup: PlayerSetup;
  model: SkierModel;
  cam: ChaseCamera;
  camera: THREE.PerspectiveCamera;
  hud: Hud;
  prev: Snap;
  /** ticks since the last pole push */
  pushAge: number;
  finishTick: number;
}

/**
 * A running session on one piste: the simulation at a fixed 60 Hz, rendering in between with
 * interpolation, one camera, HUD and viewport per player (splitscreen with scissor viewports).
 * Milestone M1 is free training; countdown, gates and results follow in M2.
 */
export class Game {
  sim: Sim;
  readonly view: TrackView;
  readonly players: Player[];
  private acc = 0;
  private raf = 0;
  private last = 0;
  private debug: DebugOverlay | null = null;
  paused = false;
  onPause: () => void = () => {};

  constructor(
    hudLayer: HTMLElement,
    readonly opts: GameOptions,
  ) {
    this.sim = new Sim(opts.track, opts.players.length);
    this.view = new TrackView(opts.track);
    const rects = viewportRects(opts.players.length);
    this.players = opts.players.map((setup, i) => {
      const model = new SkierModel(SUIT_COLORS[i % SUIT_COLORS.length]);
      this.view.scene.add(model.group);
      const sk = this.sim.skiers[i];
      const cam = new ChaseCamera(this.camTarget(sk, sk.pos, sk.heading));
      if (i === 0) cam.mode = input.prefs.camera;
      const hint = setup.slot.pad !== null && setup.slot.keys === null
        ? 'Stick lenken · R2 Hocke · L2 bremsen · ✕ abstossen · △ Kamera'
        : 'A/D lenken · W Hocke · S bremsen · Leertaste abstossen · C Kamera · Esc Pause';
      const hud = new Hud(hudLayer, opts.track.name, `${opts.debug ? 'Debug · ' : ''}${hint}`);
      hud.place(rects[i]);
      return { setup, model, cam, camera: new THREE.PerspectiveCamera(65, 1, 0.2, 9000), hud, prev: snap(sk), pushAge: 99, finishTick: 0 };
    });
    if (opts.debug) this.debug = new DebugOverlay(hudLayer, this);
  }

  private camTarget(sk: SkierState, pos: Vec3, heading: number): CamTarget {
    return { pos, vel: sk.vel, heading, tuck: sk.tuck };
  }

  start() {
    input.inGame = true;
    input.clearPressed();
    audio.startRide();
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
    this.players[0].hud.message('Leertaste / ✕: abstossen!', performance.now(), 3);
  }

  resume() {
    this.paused = false;
    this.last = performance.now();
    input.clearPressed();
    audio.startRide();
  }

  pause() {
    this.paused = true;
    audio.stopRide();
  }

  /** Back to the start with a fresh simulation (keeps the live tuning of the debug overlay). */
  restart() {
    this.sim = new Sim(this.opts.track, this.players.length, this.sim.tuning);
    this.players.forEach((p, i) => {
      const sk = this.sim.skiers[i];
      p.prev = snap(sk);
      p.pushAge = 99;
      p.finishTick = 0;
      p.cam.snap(this.camTarget(sk, sk.pos, sk.heading));
    });
    this.acc = 0;
  }

  /** Debug: put player 1 somewhere on the piste. */
  teleport(s: number) {
    this.sim.place(0, s);
    const sk = this.sim.skiers[0];
    this.players[0].prev = snap(sk);
    this.players[0].cam.snap(this.camTarget(sk, sk.pos, sk.heading));
  }

  private frame(dt: number) {
    this.debug?.frame(dt);
    if (this.paused) {
      this.render();
      return;
    }
    const controls = this.players.map((p) => input.controls(p.setup.slot, dt));
    if (controls.some((c) => c.pause)) {
      this.onPause();
      return;
    }
    controls.forEach((c, i) => {
      if (!c.camera) return;
      const cam = this.players[i].cam;
      cam.mode = cam.mode === 'chase' ? 'helmet' : 'chase';
      if (i === 0) {
        input.prefs.camera = cam.mode;
        this.onPrefsChanged();
      }
    });

    const sim = this.sim;
    let events = sim.skiers.map(() => 0);
    let first = true;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.players.forEach((p, i) => (p.prev = snap(sim.skiers[i])));
      sim.step(
        controls.map((c, i) => {
          if (this.players[i].finishTick) return makeInput(0, 0, 1);
          return makeInput(c.steer, c.tuck, c.brake, c.push || (first && c.pushTapped) ? BTN.push : 0);
        }),
      );
      if (first) input.tickDone();
      first = false;
      events = events.map((e, i) => e | sim.skiers[i].events);
      this.players.forEach((p, i) => {
        p.pushAge = sim.skiers[i].events & EV.push ? 0 : p.pushAge + 1;
        if (!p.finishTick && sim.skiers[i].s >= sim.track.length - FINISH_BEFORE_END) {
          p.finishTick = sim.tick;
          audio.finish();
          p.hud.message(`Im Ziel! ${formatTime(sim.tick * DT)} · Esc → Neustart`, performance.now(), 0);
        }
      });
    }

    const alpha = this.acc / DT;
    const now = performance.now();
    this.players.forEach((p, i) => {
      const sk = sim.skiers[i];
      const ev = events[i];
      const pos = {
        x: p.prev.pos.x + (sk.pos.x - p.prev.pos.x) * alpha,
        y: p.prev.pos.y + (sk.pos.y - p.prev.pos.y) * alpha,
        z: p.prev.pos.z + (sk.pos.z - p.prev.pos.z) * alpha,
      };
      const heading = p.prev.heading + angleDiff(p.prev.heading, sk.heading) * alpha;
      const normal = sim.track.normalAt(pos.x, pos.z, sk.hint);
      p.model.update(pos, heading, normal, {
        tuck: sk.tuck, brake: sk.brake, lean: sk.lean, slip: sk.slip, grounded: sk.grounded,
        push: p.pushAge < PUSH_ANIM ? p.pushAge / PUSH_ANIM : 0,
      });
      p.cam.update(dt, this.camTarget(sk, pos, heading), (x, z) => sim.track.heightAt(x, z, sk.hint).y);
      const speed = speedOf(sk);
      const time = (p.finishTick || sim.tick) * DT;
      p.hud.update(speed * 3.6, formatTime(time), sk.s / (sim.track.length - FINISH_BEFORE_END), now);
      // sounds and vibration
      if (ev & EV.push) audio.push();
      if (ev & EV.land) {
        audio.land(sk.lastImpact);
        if (sk.lastImpact > 3) rumble(p.setup.slot.pad, Math.min(1, sk.lastImpact / 10), 0.3, 120);
      }
      if (ev & EV.net) {
        audio.net();
        rumble(p.setup.slot.pad, 0.8, 0.5, 200);
      }
      if (sk.slip > 0.4 && sk.grounded && speed > 8) rumble(p.setup.slot.pad, 0, sk.slip * 0.4, 60);
    });
    // the wind follows player 1 (one set of loops is enough also in splitscreen)
    const s0 = sim.skiers[0];
    audio.ride(speedOf(s0), s0.slip, s0.grounded);
    this.render();
  }

  /** the input manager owns the prefs; the App persists them */
  onPrefsChanged: () => void = () => {};

  private render() {
    const rects = viewportRects(this.players.length);
    this.view.update(this.sim.skiers[0].pos);
    renderViewports(
      this.view.scene,
      this.players.map((p, i) => {
        const c = p.cam;
        p.camera.position.set(c.position.x, c.position.y, c.position.z);
        p.camera.lookAt(c.look.x, c.look.y, c.look.z);
        if (Math.abs(p.camera.fov - c.fov) > 0.05) {
          p.camera.fov = c.fov;
          p.camera.updateProjectionMatrix();
        }
        // the own figure is hidden in the helmet view of a single player
        p.model.group.visible = !(c.mode === 'helmet' && this.players.length === 1);
        return { camera: p.camera, rect: rects[i] };
      }),
    );
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    audio.stopRide();
    input.inGame = false;
    this.debug?.dispose();
    for (const p of this.players) {
      p.hud.dispose();
      p.model.dispose();
    }
    this.view.dispose();
  }
}
