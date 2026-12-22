import * as THREE from 'three';
import {
  angleDiff, BTN, DT, EV, HZ, makeInput, RACE, RACE_EV, raceMs, Sim, speedOf, standings, ticks,
  type Discipline, type SkierState, type TrackDef, type Vec3,
} from '@spidi-ski/shared';
import { audio } from './audio/audio';
import { ChaseCamera, viewportRects, type CamTarget } from './camera/chaseCamera';
import { input, PAUSE_KEYS, rumble, type DeviceSlot } from './input/input';
import { isTouchDevice, TouchControls } from './input/touch';
import { graphics, renderer, renderViewports, setRenderScale, targetFps, type Viewport } from './renderer';
import { SnowParticles } from './render/particles';
import { RenderScale } from './render/renderScale';
import { SkiTrail } from './render/trails';
import { SkierModel, SUIT_COLORS } from './render/skierModel';
import { TrackView } from './render/trackView';
import { formatDiff, type BestTime } from './ui/bestTimes';
import { DebugOverlay } from './ui/debug';
import { html, setHtml } from './ui/html';
import { formatTime, Hud } from './ui/hud';
import type { Prefs } from './ui/prefs';

export interface PlayerSetup {
  name: string;
  slot: DeviceSlot;
  /** lobby seat: suit colour */
  seat: number;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export const seatColor = (seat: number) => SUIT_COLORS[seat % SUIT_COLORS.length];

/** Control hint of a player's devices for the bottom of his field. */
function hintFor(slot: DeviceSlot, solo: boolean) {
  if (slot.keys === 1 && !solo) return '←/→ lenken · ↑ Hocke · ↓ bremsen · Enter abstossen/springen · Shift rechts Kamera';
  if (slot.keys !== null) return 'A/D lenken · W Hocke · S bremsen · Leertaste abstossen/springen · C Kamera · Esc Pause';
  return 'Stick lenken · R2 Hocke · L2 bremsen · ✕ abstossen/springen · △ Kamera';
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
  /** layout of two players, touch steering */
  split2: Prefs['split2'];
  touchSteer: Prefs['touchSteer'];
}

/** Result of one player's run. */
export interface RunResult {
  name: string;
  seat: number;
  ms: number;
  /** ran out of time */
  dnf: boolean;
  splits: number[];
  missed: number;
  crashes: number;
}

/** a pole push animates this many ticks */
const PUSH_ANIM = 22;
/** time between crossing the finish line and the result screen (ms) */
const RESULT_DELAY = 2500;
/** other skiers closer than this to a camera fade out (m), down to GHOST_MIN opacity */
const GHOST_NEAR = 9;
const GHOST_MIN = 0.3;
/** overview camera of the fourth field: metres behind, above and ahead of the leader */
const OVERVIEW_BACK = 28;
const OVERVIEW_HIGH = 24;
const OVERVIEW_AHEAD = 12;
/** how fast the knees come back up after a landing (1/s) */
const ABSORB_DECAY = 3;
/** the spectators are heard from this far before the finish line (m) */
const CROWD_HEARD = 180;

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
  trail: SkiTrail;
  /** knees absorbing the last landing, 0..1 */
  absorb: number;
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
  private readonly rects: [number, number, number, number][];
  /** 3 players: the fourth field shows the leader from above and the standings (concept 5.4) */
  private overview: { camera: THREE.PerspectiveCamera; panel: HTMLDivElement; pos: THREE.Vector3; lead: THREE.Vector3 } | null = null;
  private touch: TouchControls | null = null;
  readonly renderScale = new RenderScale(targetFps);
  readonly snow = new SnowParticles();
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
    const n = opts.players.length;
    const solo = n === 1;
    this.rects = viewportRects(n, opts.split2 === 'side');
    // one shadow pass per viewport: with 3–4 fields only the skiers and buildings cast shadows
    if (n >= 3 && graphics !== 'high') this.view.setTreeShadows(false);
    this.players = opts.players.map((setup, i) => {
      const model = new SkierModel(seatColor(setup.seat), setup.seat + 1);
      this.view.scene.add(model.group);
      const sk = this.sim.skiers[i];
      const cam = new ChaseCamera(this.camTarget(sk, sk.pos, sk.heading));
      if (i === 0) cam.mode = input.prefs.camera;
      const label = opts.mode === 'race' ? `${opts.track.name} · Rennen` : opts.track.name;
      const hud = new Hud(hudLayer, label, `${opts.debug ? 'Debug · ' : ''}${hintFor(setup.slot, solo)}`, solo ? undefined : { name: setup.name, color: hex(seatColor(setup.seat)) });
      hud.placeAt(this.rects[i]);
      hud.setGates(0, this.sim.course.gates.length, 0);
      const trail = new SkiTrail();
      this.view.scene.add(trail.mesh);
      return { setup, model, cam, camera: new THREE.PerspectiveCamera(65, 1, 0.2, 9000), hud, prev: snap(sk), pushAge: 99, trail, absorb: 0 };
    });
    if (n === 3) {
      const panel = document.createElement('div');
      panel.className = 'hud-standings';
      const [x, y, w, h] = this.rects[3] ?? [0.5, 0.5, 0.5, 0.5];
      Object.assign(panel.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
      hudLayer.appendChild(panel);
      this.overview = { camera: new THREE.PerspectiveCamera(55, 1, 0.5, 9000), panel, pos: new THREE.Vector3(), lead: new THREE.Vector3() };
      this.rects.push(this.rects[3] ?? [0.5, 0.5, 0.5, 0.5]);
    }
    // phones and tablets: on-screen controls for the touch player
    if (isTouchDevice() && opts.players.some((p) => p.slot.touch)) {
      this.touch = new TouchControls(hudLayer, opts.touchSteer);
      input.touch = this.touch;
    }
    this.view.scene.add(this.snow.points);
    if (opts.debug) this.debug = new DebugOverlay(hudLayer, this);
  }

  private newSim() {
    const o = this.opts;
    return new Sim(o.track, o.players.length, this.sim?.tuning, {
      discipline: o.discipline,
      countdownMs: o.mode === 'race' ? RACE.countdownMs : 0,
      timeLimit: o.mode === 'race',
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
    if (this.opts.mode === 'training') for (const p of this.players) p.hud.message('Abstossen: Leertaste / Enter / ✕ / A', performance.now(), 3);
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
      p.trail.clear();
      p.absorb = 0;
    });
    this.snow.clear();
    this.acc = 0;
  }

  /** Debug: put player 1 somewhere on the piste. */
  teleport(s: number) {
    this.sim.place(0, s);
    const sk = this.sim.skiers[0];
    this.players[0].prev = snap(sk);
    this.players[0].trail.lift();
    this.players[0].cam.snap(this.camTarget(sk, sk.pos, sk.heading));
  }

  private frame(dt: number) {
    this.debug?.frame(dt);
    const scale = this.renderScale.frame(dt);
    if (scale !== null) setRenderScale(scale);
    if (this.paused) {
      this.render();
      return;
    }
    const controls = this.players.map((p) => input.controls(p.setup.slot, dt));
    // Esc pauses also when nobody plays on the keyboard
    if (controls.some((c) => c.pause) || input.consume(PAUSE_KEYS)) {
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
          // after the finish (or out of time): snowplough to a stop
          if (sim.racers[i].finishMs || sim.racers[i].dnf) return makeInput(0, 0, 1);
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
    const order = standings(sim.racers, sim.skiers.map((s) => s.s));
    this.updateOverview(order, dt);
    this.snow.update(dt);
    this.view.animate(dt, raceEvents.some((e) => e & RACE_EV.finish) ? 1 : 0);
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
        absorb: p.absorb,
      });
      this.snowFx(p, sk, events[i], dt);
      p.cam.update(dt, this.camTarget(sk, pos, heading), (x, z) => sim.track.heightAt(x, z, sk.hint).y);
      const speed = speedOf(sk);
      p.hud.update(speed * 3.6, formatTime(raceMs(r, sim.tick, DT) / 1000), sk.s / sim.course.finishS, now);
      p.hud.setTimeLeft(r.finishMs || r.dnf ? Infinity : (sim.dnfTick - sim.tick) / HZ);
      p.hud.setPlace(order.indexOf(i) + 1, order.length);
      this.gateHint(p, i, pos);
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
    // the crowd at the finish: audible from CROWD_HEARD metres before the line
    audio.crowd(Math.max(0, 1 - Math.abs(sim.course.finishS - s0.s) / CROWD_HEARD), dt);
    if (raceEvents.some((e) => e & RACE_EV.finish)) audio.cheerUp();
    // result screen a moment after the last player crossed the line
    if (this.opts.mode === 'race' && sim.done) {
      if (!this.doneAt) this.doneAt = now;
      else if (now - this.doneAt > RESULT_DELAY) {
        this.doneAt = Infinity;
        this.onFinish(this.players.map((p, i) => {
          const r = sim.racers[i];
          return { name: p.setup.name, seat: p.setup.seat, ms: r.finishMs, dnf: r.dnf, splits: r.splits, missed: r.missed, crashes: r.crashes };
        }));
      }
    }
    this.render();
  }

  /** index of a player's next gate, null after the last one or the end of the run */
  private nextGate(i: number) {
    const r = this.sim.racers[i];
    return r.finishMs || r.dnf || r.nextGate >= this.sim.course.gates.length ? null : r.nextGate;
  }

  /** HUD arrow: where the next gate is, seen from the camera, and how far. */
  private gateHint(p: Player, i: number, pos: Vec3) {
    const k = this.nextGate(i);
    if (k === null) return p.hud.setNextGate(null);
    const g = this.sim.course.gates[k];
    const c = this.sim.track.pointAt(g.s, g.d);
    const dx = c.x - pos.x, dz = c.z - pos.z;
    const vx = p.cam.look.x - p.cam.position.x, vz = p.cam.look.z - p.cam.position.z;
    p.hud.setNextGate(Math.atan2(vx * dz - vz * dx, vx * dx + vz * dz), Math.hypot(dx, dz));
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
    if (ev & RACE_EV.dnf) {
      audio.miss();
      p.hud.message('Zeit abgelaufen – nicht im Ziel', now, 0);
    }
    if (ev & RACE_EV.finish) {
      audio.finish();
      const best = this.opts.best;
      const diff = best ? `  ${formatDiff(r.finishMs - best.ms)}` : '';
      const tail = this.opts.mode === 'training' ? ' · Esc → Neustart' : '';
      p.hud.message(`Im Ziel! ${formatTime(r.finishMs / 1000, true)}${diff}${tail}`, now, 0);
    }
  }

  /** Ski tracks, snow spray, powder clouds and the knees absorbing a landing (concept 9). */
  private snowFx(p: Player, sk: SkierState, ev: number, dt: number) {
    const id = p.setup.seat;
    const speed = speedOf(sk);
    p.absorb = Math.max(0, p.absorb - dt * ABSORB_DECAY);
    if (ev & EV.land) {
      p.absorb = Math.max(p.absorb, Math.min(1, sk.lastImpact / 7));
      this.snow.burst(sk.pos, sk.vel, Math.round(4 + sk.lastImpact * 3), 1.5 + sk.lastImpact * 0.3);
    }
    if (ev & EV.crash) this.snow.burst(sk.pos, sk.vel, 90, 4);
    if (sk.grounded && !sk.crashTicks && !(ev & EV.restart)) p.trail.add(sk.pos, sk.heading);
    else p.trail.lift();
    if (!sk.grounded || speed < 4) return;
    // spray from the edges: skidding and snowplough, deep snow, sliding after a fall
    const fast = Math.min(1, speed / 15);
    let rate = 0;
    if (sk.slip > 0.15) rate += sk.slip * 110 * fast;
    if (sk.brake > 0.2) rate += sk.brake * 70 * fast;
    if (!sk.onPiste) rate += 35 * fast;
    if (sk.crashTicks) rate += 90;
    if (rate > 0) this.snow.spray(id, sk.pos, sk.vel, sk.heading, rate, dt);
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

  /** 3 players: camera high behind the leader, standings list in the fourth field. */
  private updateOverview(order: number[], dt: number) {
    const o = this.overview;
    if (!o) return;
    const sim = this.sim;
    // high behind the leader along the piste, looking a little ahead of him
    const lead = sim.skiers[order[0]];
    const tg = sim.track.tangent(lead.s);
    // at the start: stay in front of the start arch, its banner would hide the skiers
    const back = Math.max(2, Math.min(OVERVIEW_BACK, lead.s - 3));
    const want = new THREE.Vector3(lead.pos.x - tg.x * back, lead.pos.y + OVERVIEW_HIGH, lead.pos.z - tg.z * back);
    o.lead.set(lead.pos.x, lead.pos.y, lead.pos.z);
    o.pos.lerp(want, o.pos.lengthSq() ? Math.min(1, dt * 2) : 1);
    o.camera.position.copy(o.pos);
    o.camera.lookAt(lead.pos.x + tg.x * OVERVIEW_AHEAD, lead.pos.y, lead.pos.z + tg.z * OVERVIEW_AHEAD);
    const rows = order.map((i, k) => {
      const p = this.players[i], r = sim.racers[i];
      const info = r.dnf ? 'nicht im Ziel' : r.finishMs ? formatTime(r.finishMs / 1000, true) : `${Math.round((sim.skiers[i].s / sim.course.finishS) * 100)} %`;
      return html`<li>${k + 1}. <i style="background:${hex(seatColor(p.setup.seat))}"></i>${p.setup.name}<span>${info}</span></li>`;
    });
    setHtml(o.panel, html`<h3>Stand</h3><ol>${rows}</ol>`);
  }

  private render() {
    const n = this.players.length;
    const views: Viewport[] = this.players.map((p, i) => {
      const c = p.cam;
      p.camera.position.set(c.position.x, c.position.y, c.position.z);
      p.camera.lookAt(c.look.x, c.look.y, c.look.z);
      if (Math.abs(p.camera.fov - c.fov) > 0.05) {
        p.camera.fov = c.fov;
        p.camera.updateProjectionMatrix();
      }
      return {
        camera: p.camera,
        rect: this.rects[i],
        before: () => {
          // shadow box around this player; others close to this camera turn see-through
          this.view.update(p.model.group.position);
          this.view.showNextGate(this.nextGate(i), p.camera.position);
          this.snow.setViewportHeight(renderer.domElement.height * this.rects[i][3]);
          this.players.forEach((q, j) => {
            // the own figure is hidden in the helmet view
            q.model.group.visible = !(j === i && c.mode === 'helmet');
            const d = j === i ? Infinity : p.camera.position.distanceTo(q.model.group.position);
            q.model.setOpacity(Math.max(GHOST_MIN, Math.min(1, d / GHOST_NEAR)));
          });
        },
      };
    });
    const o = this.overview;
    if (o && n === 3)
      views.push({
        camera: o.camera,
        rect: this.rects[3],
        before: () => {
          this.view.update(o.lead);
          this.view.showNextGate(null, o.camera.position);
          this.snow.setViewportHeight(renderer.domElement.height * this.rects[3][3]);
          for (const q of this.players) {
            q.model.group.visible = true;
            q.model.setOpacity(1);
          }
        },
      });
    renderViewports(this.view.scene, views);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    audio.stopRide();
    input.inGame = false;
    setRenderScale(1);
    this.touch?.dispose();
    if (input.touch === this.touch) input.touch = null;
    this.overview?.panel.remove();
    this.snow.dispose();
    for (const p of this.players) p.trail.dispose();
    this.debug?.dispose();
    for (const p of this.players) {
      p.hud.dispose();
      p.model.dispose();
    }
    this.view.dispose();
  }
}
