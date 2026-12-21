import * as THREE from 'three';
import {
  angleDiff, BTN, DT, EV, HZ, makeInput, RACE, RACE_EV, raceMs, Sim, speedOf, ticks,
  type Discipline, type SkierState, type TrackDef, type Vec3,
} from '@spidi-ski/shared';
import { audio } from './audio/audio';
import { ChaseCamera, viewportRects, type CamTarget } from './camera/chaseCamera';
import { input, rumble, type DeviceSlot } from './input/input';
import { renderViewports } from './renderer';
import { SkierModel, SUIT_COLORS } from './render/skierModel';
import { TrackView } from './render/trackView';
import { formatDiff, type BestTime } from './ui/bestTimes';
import { DebugOverlay } from './ui/debug';
import { formatTime, Hud } from './ui/hud';

export interface PlayerSetup {
  name: string;
  slot: DeviceSlot;
}

export interface GameOptions {
  track: TrackDef;
  players: PlayerSetup[];
  /** training: start at once, free riding; race: countdown, result screen at the finish */
  mode: 'training' | 'race';
  discipline: Discipline;
  /** best run of this piste (split comparison) */
  best: BestTime | null;
  /** `?debug=1`: overlay with tuning sliders and the racing line */
  debug: boolean;
}

/** Result of one player's run. */
export interface RunResult {
  name: string;
  ms: number;
  splits: number[];
  missed: number;
  crashes: number;
}

/** a pole push animates this many ticks */
const PUSH_ANIM = 22;
/** time between crossing the finish line and the result screen (ms) */
const RESULT_DELAY = 2500;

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
}

/**
 * A running session on one piste: the simulation at a fixed 60 Hz, rendering in between with
 * interpolation, one camera, HUD and viewport per player (splitscreen with scissor viewports).
 * Race mode: countdown, gates with penalties, split times, result screen.
 */
export class Game {
  sim: Sim;
  readonly view: TrackView;
  readonly players: Player[];
  private acc = 0;
  private raf = 0;
  private last = 0;
  private debug: DebugOverlay | null = null;
  /** performance.now() when everybody had finished (result screen follows) */
  private doneAt = 0;
  paused = false;
  onPause: () => void = () => {};
  /** race mode: everybody is through the finish */
  onFinish: (results: RunResult[]) => void = () => {};

  constructor(
    hudLayer: HTMLElement,
    readonly opts: GameOptions,
  ) {
    this.sim = this.newSim();
    this.view = new TrackView(opts.track, this.sim.course);
    const rects = viewportRects(opts.players.length);
    this.players = opts.players.map((setup, i) => {
      const model = new SkierModel(SUIT_COLORS[i % SUIT_COLORS.length]);
      this.view.scene.add(model.group);
      const sk = this.sim.skiers[i];
      const cam = new ChaseCamera(this.camTarget(sk, sk.pos, sk.heading));
      if (i === 0) cam.mode = input.prefs.camera;
      const hint = setup.slot.pad !== null && setup.slot.keys === null
        ? 'Stick lenken · R2 Hocke · L2 bremsen · ✕ abstossen/springen · △ Kamera'
        : 'A/D lenken · W Hocke · S bremsen · Leertaste abstossen/springen · C Kamera · Esc Pause';
      const label = opts.mode === 'race' ? `${opts.track.name} · Rennen` : opts.track.name;
      const hud = new Hud(hudLayer, label, `${opts.debug ? 'Debug · ' : ''}${hint}`);
      hud.place(rects[i]);
      hud.setGates(0, this.sim.course.gates.length, 0);
      return { setup, model, cam, camera: new THREE.PerspectiveCamera(65, 1, 0.2, 9000), hud, prev: snap(sk), pushAge: 99 };
    });
    if (opts.debug) this.debug = new DebugOverlay(hudLayer, this);
  }

  private newSim() {
    const o = this.opts;
    return new Sim(o.track, o.players.length, this.sim?.tuning, {
      discipline: o.discipline,
      countdownMs: o.mode === 'race' ? RACE.countdownMs : 0,
    });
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
    if (this.opts.mode === 'training') this.players[0].hud.message('Leertaste / ✕: abstossen!', performance.now(), 3);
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
    this.sim = this.newSim();
    this.doneAt = 0;
    this.players.forEach((p, i) => {
      const sk = this.sim.skiers[i];
      p.prev = snap(sk);
      p.pushAge = 99;
      p.cam.snap(this.camTarget(sk, sk.pos, sk.heading));
      p.hud.setGates(0, this.sim.course.gates.length, 0);
      p.hud.countdown('');
      p.hud.message('', performance.now(), 0.01);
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
    let raceEvents = sim.skiers.map(() => 0);
    let first = true;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.players.forEach((p, i) => (p.prev = snap(sim.skiers[i])));
      sim.step(
        controls.map((c, i) => {
          // after the finish: snowplough to a stop
          if (sim.racers[i].finishMs) return makeInput(0, 0, 1);
          return makeInput(c.steer, c.tuck, c.brake, c.push || (first && c.pushTapped) ? BTN.push : 0);
        }),
      );
      if (first) input.tickDone();
      first = false;
      events = events.map((e, i) => e | sim.skiers[i].events);
      raceEvents = raceEvents.map((e, i) => e | sim.racers[i].events);
      this.players.forEach((p, i) => (p.pushAge = sim.skiers[i].events & EV.push ? 0 : p.pushAge + 1));
    }

    const alpha = this.acc / DT;
    const now = performance.now();
    this.players.forEach((p, i) => {
      const sk = sim.skiers[i];
      const r = sim.racers[i];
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
        crash: sk.crashTicks > 0 ? 1 - sk.crashTicks / ticks(sim.tuning.crashMs) : 0,
      });
      p.cam.update(dt, this.camTarget(sk, pos, heading), (x, z) => sim.track.heightAt(x, z, sk.hint).y);
      const speed = speedOf(sk);
      p.hud.update(speed * 3.6, formatTime(raceMs(r, sim.tick, DT) / 1000), sk.s / sim.course.finishS, now);
      // countdown: 3 – 2 – 1 – LOS!
      if (sim.waiting) p.hud.countdown(String(Math.ceil((sim.startTick - sim.tick) / HZ)));
      else if (sim.startTick > 0 && sim.tick - sim.startTick < HZ) p.hud.countdown('LOS!');
      else p.hud.countdown('');
      this.raceFeedback(p, i, raceEvents[i], now);
      this.skierFeedback(p, sk, events[i], speed);
    });
    // the wind follows player 1 (one set of loops is enough also in splitscreen)
    const s0 = sim.skiers[0];
    audio.ride(sim.waiting ? 0 : speedOf(s0), s0.slip, s0.grounded);
    // result screen a moment after the last player crossed the line
    if (this.opts.mode === 'race' && sim.done) {
      if (!this.doneAt) this.doneAt = now;
      else if (now - this.doneAt > RESULT_DELAY) {
        this.doneAt = Infinity;
        this.onFinish(this.players.map((p, i) => {
          const r = sim.racers[i];
          return { name: p.setup.name, ms: r.finishMs, splits: r.splits, missed: r.missed, crashes: r.crashes };
        }));
      }
    }
    this.render();
  }

  /** Sounds and HUD for countdown, gates, splits and finish. */
  private raceFeedback(p: Player, i: number, ev: number, now: number) {
    const sim = this.sim;
    const r = sim.racers[i];
    // sounds only once in splitscreen for the shared countdown
    if (i === 0 && ev & RACE_EV.beep) audio.beep();
    if (i === 0 && ev & RACE_EV.go) audio.beep(true);
    if (ev & (RACE_EV.gate | RACE_EV.miss)) p.hud.setGates(r.nextGate - r.missed, sim.course.gates.length, r.missed);
    if (ev & RACE_EV.gate) audio.gate();
    if (ev & RACE_EV.miss) {
      audio.miss();
      p.hud.message(`Tor verpasst! +${RACE.gatePenaltyMs / 1000} s`, now, 2);
      rumble(p.setup.slot.pad, 0.6, 0.2, 250);
    }
    if (ev & RACE_EV.split) {
      const k = r.splits.length - 1;
      const t = r.splits[k];
      const ref = this.opts.best?.splits[k];
      audio.split();
      p.hud.showSplit(formatTime(t / 1000, true), ref ? formatDiff(t - ref) : null, ref ? t < ref : false, now);
    }
    if (ev & RACE_EV.finish) {
      audio.finish();
      const best = this.opts.best;
      const diff = best ? `  ${formatDiff(r.finishMs - best.ms)}` : '';
      const tail = this.opts.mode === 'training' ? ' · Esc → Neustart' : '';
      p.hud.message(`Im Ziel! ${formatTime(r.finishMs / 1000, true)}${diff}${tail}`, now, 0);
    }
  }

  /** Sounds, vibration and messages from the skier physics. */
  private skierFeedback(p: Player, sk: SkierState, ev: number, speed: number) {
    const pad = p.setup.slot.pad;
    if (ev & EV.push) audio.push();
    if (ev & (EV.jump | EV.hop)) audio.jump();
    if (ev & EV.jump) p.hud.message('Pre-Jump!', performance.now(), 1);
    if (ev & EV.crash) {
      audio.crash();
      rumble(pad, 1, 0.8, 400);
    } else if (ev & EV.land) {
      audio.land(sk.lastImpact);
      if (sk.lastImpact > 3) rumble(pad, Math.min(1, sk.lastImpact / 10), 0.3, 120);
    }
    if (ev & EV.net) {
      audio.net();
      rumble(pad, 0.8, 0.5, 200);
    }
    if (sk.slip > 0.4 && sk.grounded && speed > 8) rumble(pad, 0, sk.slip * 0.4, 60);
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
