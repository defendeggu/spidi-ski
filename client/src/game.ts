import * as THREE from 'three';
import {
  angleDiff, BTN, DISCIPLINE_NAMES, distinctLooks, DT, encodeInputs, EV, HZ, inSlipstream, makeInput, PHYSICS, RACE, RACE_EV, raceMs, Sim, speedOf, standings, startLane,
  type Discipline, type Look, type SkierInput, type SkierState, type Submission, type TrackDef, type Vec3,
} from '@spidi-ski/shared';
import { audio } from './audio/audio';
import { ChaseCamera, viewportRects, type CamTarget } from './camera/chaseCamera';
import { raceFeedback, skierFeedback, type FeedbackTarget } from './game/feedback';
import { draftPos, Ghost, NetOther, type GhostRun, type OtherSkier } from './game/others';
import { Overview } from './game/overview';
import { poseOf, Rider } from './game/rider';
import { input, PAUSE_KEYS, type Controls, type DeviceSlot } from './input/input';
import { isTouchDevice, TouchControls } from './input/touch';
import type { NetRace } from './net/netRace';
import { graphics, renderer, renderViewports, setRenderScale, targetFps, type Viewport } from './renderer';
import { SnowParticles } from './render/particles';
import { RenderScale } from './render/renderScale';
import { cssColor, suitColor } from './render/skierModel';
import { TrackView } from './render/trackView';
import type { BestTime } from './ui/bestTimes';
import { DebugOverlay } from './ui/debug';
import { formatTime, Hud } from './ui/hud';
import type { Prefs } from './ui/prefs';

export interface PlayerSetup {
  name: string;
  slot: DeviceSlot;
  /** lobby seat (network: index in the race): start number */
  seat: number;
  look: Look;
  /** profile that gets the medals */
  profile?: string;
  /** children's help mode */
  help: boolean;
}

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
  /** network race: common clock, the skiers of the other devices, results from the server */
  net?: NetRace;
  /** replay to race against */
  ghost?: GhostRun;
}

/** Result of one player's run. */
export interface RunResult {
  name: string;
  seat: number;
  color: number;
  profile?: string;
  ms: number;
  /** ran out of time */
  dnf: boolean;
  splits: number[];
  missed: number;
  crashes: number;
  help: boolean;
}

/** time between crossing the finish line and the result screen (ms) */
export const RESULT_DELAY = 2500;
/** other skiers closer than this to a camera fade out (m), down to GHOST_MIN opacity */
const GHOST_NEAR = 9;
const GHOST_MIN = 0.3;
/** a ghost stays see-through at any distance, but must stand out against the snow */
const GHOST_MAX = 0.65;
/** the spectators are heard from this far before the finish line (m) */
const CROWD_HEARD = 180;

/** ghosts ride in midnight blue with turquoise gear: pale colours vanish on the snow */
const GHOST_LOOK: Look = { suit: 8, helmet: 6, ski: 6, small: false };

/** Snapshot of a skier for interpolating between two ticks. */
interface Snap {
  pos: Vec3;
  heading: number;
}
const snap = (s: SkierState): Snap => ({ pos: { ...s.pos }, heading: s.heading });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

interface Player extends FeedbackTarget {
  setup: PlayerSetup;
  color: number;
  rider: Rider;
  cam: ChaseCamera;
  camera: THREE.PerspectiveCamera;
  prev: Snap;
}

/**
 * A running session on one piste: the simulation at a fixed 60 Hz, rendering in between with
 * interpolation, one camera, HUD and viewport per player (splitscreen with scissor viewports).
 * Race mode: countdown, gates with penalties, split times, result screen. In a network race the clock of
 * the server drives the simulation and the skiers of other devices ride along (game/others.ts).
 */
export class Game {
  sim: Sim;
  readonly view: TrackView;
  readonly players: Player[];
  readonly others: OtherSkier[] = [];
  private ghost: Ghost | null = null;
  private acc = 0;
  private raf = 0;
  private last = 0;
  private debug: DebugOverlay | null = null;
  /** performance.now() when everybody had finished (result screen follows) */
  private doneAt = 0;
  private readonly rects: [number, number, number, number][];
  private overview: Overview | null = null;
  private touch: TouchControls | null = null;
  readonly renderScale = new RenderScale(targetFps);
  readonly snow = new SnowParticles();
  paused = false;
  /** a menu is open over a network race, which goes on: the players let go of the controls */
  menuOpen = false;
  onPause: () => void = () => {};
  /** race mode on this device: everybody is through the finish */
  onFinish: (results: RunResult[]) => void = () => {};

  constructor(
    hudLayer: HTMLElement,
    readonly opts: GameOptions,
  ) {
    this.sim = this.newSim();
    this.view = new TrackView(opts.track, this.sim.course);
    const scene = this.view.scene;
    scene.add(this.snow.points);
    const n = opts.players.length;
    const solo = n === 1;
    this.rects = viewportRects(n, opts.split2 === 'side');
    // one shadow pass per viewport: with 3–4 fields only the skiers and buildings cast shadows
    if (n >= 3 && graphics !== 'high') this.view.setTreeShadows(false);
    // everybody recognisable: a suit colour appears only once
    const net = opts.net;
    const looks = net ? distinctLooks(net.slots.map((s) => s.look)) : distinctLooks(opts.players.map((p) => p.look));
    this.players = opts.players.map((setup, i) => {
      const look = net ? looks[setup.seat] : looks[i];
      const color = suitColor(look);
      const sk = this.sim.skiers[i];
      const cam = new ChaseCamera(this.camTarget(sk, sk.pos, sk.heading));
      if (i === 0) cam.mode = input.prefs.camera;
      const label = `${opts.track.name} · ${opts.mode === 'race' ? DISCIPLINE_NAMES[opts.discipline] : 'Training'}`;
      const named = !solo || !!opts.net;
      const hud = new Hud(hudLayer, label, `${opts.debug ? 'Debug · ' : ''}${hintFor(setup.slot, solo)}`, named ? { name: setup.name, color: cssColor(color) } : undefined);
      hud.placeAt(this.rects[i]);
      hud.setGates(0, this.sim.course.gates.length, 0);
      return {
        setup, cam, hud, color, rider: new Rider(scene, this.snow, i, look, setup.seat + 1),
        camera: new THREE.PerspectiveCamera(65, 1, 0.2, 9000), prev: snap(sk), pad: setup.slot.pad, first: i === 0,
      };
    });
    if (net) for (const s of net.others) this.others.push(new NetOther(s.name, suitColor(looks[s.idx]), new Rider(scene, this.snow, 100 + s.idx, looks[s.idx], s.idx + 1), net, s.idx));
    if (opts.ghost) this.ghost = new Ghost(opts.ghost, new Rider(scene, this.snow, 200, GHOST_LOOK, 0, true), opts.track.id, opts.discipline);
    if (n === 3) {
      const rect: [number, number, number, number] = [0.5, 0.5, 0.5, 0.5];
      this.overview = new Overview(hudLayer, rect);
      this.rects.push(rect);
    }
    // phones and tablets: on-screen controls for the touch player
    if (isTouchDevice() && opts.players.some((p) => p.slot.touch)) {
      this.touch = new TouchControls(hudLayer, opts.touchSteer);
      input.touch = this.touch;
    }
    if (opts.debug) this.debug = new DebugOverlay(hudLayer, this);
  }

  private newSim() {
    const o = this.opts;
    return new Sim(o.track, o.players.length, this.sim?.tuning, {
      discipline: o.discipline,
      countdownMs: o.mode === 'race' ? RACE.countdownMs : 0,
      timeLimit: o.mode === 'race',
      help: o.players.map((p) => p.help),
      lanes: o.net?.own.map((s) => s.lane),
      draftFromInput: !!o.net,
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
    this.menuOpen = false;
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
      p.cam.snap(this.camTarget(sk, sk.pos, sk.heading));
      p.hud.setGates(0, this.sim.course.gates.length, 0);
      p.hud.countdown('');
      p.hud.message('', performance.now(), 0.01);
      p.rider.reset();
    });
    this.ghost?.restart();
    this.snow.clear();
    this.acc = 0;
  }

  /** Debug: put player 1 somewhere on the piste. */
  teleport(s: number) {
    this.sim.place(0, s);
    const sk = this.sim.skiers[0], p = this.players[0];
    p.prev = snap(sk);
    p.rider.trail.lift();
    p.cam.snap(this.camTarget(sk, sk.pos, sk.heading));
  }

  /** Input of one player for a tick. */
  private inputFor(i: number, c: Controls, tapped: boolean): SkierInput {
    const { racers, skiers, tuning } = this.sim;
    // after the finish (or out of time): snowplough to a stop
    if (racers[i].finishMs || racers[i].dnf) return makeInput(0, 0, 1);
    if (this.menuOpen) return makeInput(0);
    let buttons: number = c.push || (tapped && c.pushTapped) ? BTN.push : 0;
    if (this.opts.net) {
      // slipstream behind anybody as seen on this device; the server checks it
      const me = draftPos(skiers[i]);
      const seen = [...skiers.filter((_, j) => j !== i).map(draftPos), ...this.others.flatMap((o) => (o.shown ? [o.shown] : []))];
      if (seen.some((o) => inSlipstream(me, o, tuning))) buttons |= BTN.draft;
    }
    return makeInput(c.steer, c.tuck, c.brake, buttons);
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
      if (this.paused) return;
    }
    controls.forEach((c, i) => {
      if (c.camera) this.switchCamera(i);
    });

    const sim = this.sim, net = this.opts.net;
    let events = sim.skiers.map(() => 0);
    let raceEvents = sim.skiers.map(() => 0);
    let first = true;
    if (net) this.acc = Math.max(0, net.simTick(sim) - sim.tick) * DT;
    else this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.players.forEach((p, i) => (p.prev = snap(sim.skiers[i])));
      sim.step(controls.map((c, i) => this.inputFor(i, c, first)));
      if (first) input.tickDone();
      first = false;
      events = events.map((e, i) => e | sim.skiers[i].events);
      raceEvents = raceEvents.map((e, i) => e | sim.racers[i].events);
    }
    if (net) {
      net.correct(sim);
      net.sendInputs(sim);
    }

    const alpha = this.acc / DT;
    const now = performance.now();
    for (const o of this.others) o.update(dt, sim.track, sim.raceTick + alpha);
    this.ghost?.update(dt, sim.raceTick, alpha);
    const order = standings([...sim.racers, ...this.others.map((o) => o.racer)], [...sim.skiers, ...this.others].map((s) => s.s));
    this.overview?.update(sim, order, this.players.map((p) => ({ name: p.setup.name, color: p.color })), dt);
    this.snow.update(dt);
    this.view.animate(dt, raceEvents.some((e) => e & RACE_EV.finish) ? 1 : 0);
    this.players.forEach((p, i) => this.showPlayer(p, i, alpha, dt, now, events[i], raceEvents[i], order));
    // the wind follows player 1 (one set of loops is enough also in splitscreen)
    const s0 = sim.skiers[0];
    audio.ride(sim.waiting ? 0 : speedOf(s0), s0.slip, s0.grounded);
    // the crowd at the finish: audible from CROWD_HEARD metres before the line
    audio.crowd(Math.max(0, 1 - Math.abs(sim.course.finishS - s0.s) / CROWD_HEARD), dt);
    if (raceEvents.some((e) => e & RACE_EV.finish)) audio.cheerUp();
    // result screen a moment after the last player crossed the line (network: when the server says so)
    if (this.opts.mode === 'race' && !net && sim.done) {
      if (!this.doneAt) this.doneAt = now;
      else if (now - this.doneAt > RESULT_DELAY) {
        this.doneAt = Infinity;
        this.onFinish(this.results());
      }
    }
    this.render();
  }

  private results(): RunResult[] {
    return this.players.map((p, i) => {
      const r = this.sim.racers[i];
      return { name: p.setup.name, seat: p.setup.seat, color: p.color, profile: p.setup.profile, ms: r.finishMs, dnf: r.dnf, splits: r.splits, missed: r.missed, crashes: r.crashes, help: p.setup.help };
    });
  }

  /** The race for the leaderboard: everybody's inputs, because their slipstreams depend on each other. */
  submission(): Submission {
    const { sim, opts } = this;
    const end = Math.max(0, ...sim.racers.map((r) => r.endTicks));
    return {
      trackId: opts.track.id, discipline: opts.discipline, physics: PHYSICS,
      runs: this.players.map((p, i) => ({ name: p.setup.name, help: p.setup.help, ms: sim.racers[i].finishMs, inputs: encodeInputs(sim.logs[i].slice(0, end)) })),
    };
  }

  /** The ride of one player as a ghost. */
  ghostOf(i: number): GhostRun {
    const r = this.sim.racers[i];
    return { name: this.players[i].setup.name, ms: r.finishMs, lane: startLane(i, this.players.length), inputs: encodeInputs(this.sim.logs[i].slice(0, r.endTicks)) };
  }

  private switchCamera(i: number) {
    const cam = this.players[i].cam;
    cam.mode = cam.mode === 'chase' ? 'helmet' : 'chase';
    if (i === 0) {
      input.prefs.camera = cam.mode;
      this.onPrefsChanged();
    }
  }

  /** Figure, camera and HUD of one player for this frame. */
  private showPlayer(p: Player, i: number, alpha: number, dt: number, now: number, ev: number, raceEv: number, order: readonly number[]) {
    const sim = this.sim, sk = sim.skiers[i], r = sim.racers[i];
    const pos = { x: mix(p.prev.pos.x, sk.pos.x, alpha), y: mix(p.prev.pos.y, sk.pos.y, alpha), z: mix(p.prev.pos.z, sk.pos.z, alpha) };
    const heading = p.prev.heading + angleDiff(p.prev.heading, sk.heading) * alpha;
    p.rider.update(dt, sim.track, poseOf(sk, pos, heading, sim.tuning.crashMs), {
      push: !!(ev & EV.push), land: ev & EV.land ? sk.lastImpact : undefined, crash: !!(ev & EV.crash), restart: !!(ev & EV.restart),
    });
    p.cam.update(dt, this.camTarget(sk, pos, heading), (x, z) => sim.track.heightAt(x, z, sk.hint).y);
    const speed = speedOf(sk);
    p.hud.update(speed * 3.6, formatTime(raceMs(r, sim.tick, DT) / 1000), sk.s / sim.course.finishS, now);
    p.hud.setTimeLeft(r.finishMs || r.dnf ? Infinity : (sim.dnfTick - sim.tick) / HZ);
    p.hud.setPlace(order.indexOf(i) + 1, order.length);
    p.hud.setDraft(sk.draft > 0.3);
    this.gateHint(p, i, pos);
    // countdown: 3 – 2 – 1 – LOS!
    if (sim.waiting) p.hud.countdown(sim.tick ? String(Math.ceil((sim.startTick - sim.tick) / HZ)) : '');
    else if (sim.startTick > 0 && sim.tick - sim.startTick < HZ) p.hud.countdown('LOS!');
    else p.hud.countdown('');
    const tail = this.opts.mode === 'training' ? ' · Esc → Neustart' : this.opts.net && order.length > 1 ? ' · Warten auf die anderen' : '';
    raceFeedback(p, r, sim.course.gates.length, this.opts.best, raceEv, now, tail);
    skierFeedback(p, sk, ev, speed, now);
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

  /** the input manager owns the prefs; the App persists them */
  onPrefsChanged: () => void = () => {};

  private render() {
    const riders = [...this.players.map((p) => p.rider), ...this.others.map((o) => o.rider), ...(this.ghost ? [this.ghost.rider] : [])];
    const seen = this.others.map((o) => o.shown !== null);
    /** everybody visible except `own` in the helmet view; others close to the camera turn see-through */
    const show = (own: Rider | null, helmet: boolean, eye: THREE.Vector3 | null) =>
      riders.forEach((q, j) => {
        const k = j - this.players.length;
        q.model.group.visible = !(q === own && helmet) && (k < 0 || (seen[k] ?? true));
        const near = !eye || q === own ? 1 : Math.max(GHOST_MIN, Math.min(1, eye.distanceTo(q.model.group.position) / GHOST_NEAR));
        q.model.setOpacity(q.ghost ? Math.min(GHOST_MAX, near) : near);
      });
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
          // shadow box around this player
          this.view.update(p.rider.model.group.position);
          this.view.showNextGate(this.nextGate(i), p.camera.position);
          this.snow.setViewportHeight(renderer.domElement.height * this.rects[i][3]);
          show(p.rider, c.mode === 'helmet', p.camera.position);
        },
      };
    });
    const o = this.overview;
    if (o)
      views.push({
        camera: o.camera,
        rect: this.rects[3],
        before: () => {
          this.view.update(o.lead);
          this.view.showNextGate(null, o.camera.position);
          this.snow.setViewportHeight(renderer.domElement.height * this.rects[3][3]);
          show(null, false, null);
        },
      });
    renderViewports(this.view.scene, views);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    audio.stopRide();
    input.inGame = false;
    setRenderScale(1);
    this.opts.net?.dispose();
    this.touch?.dispose();
    if (input.touch === this.touch) input.touch = null;
    this.overview?.dispose();
    this.snow.dispose();
    this.debug?.dispose();
    for (const p of this.players) {
      p.hud.dispose();
      p.rider.dispose();
    }
    for (const o of this.others) o.rider.dispose();
    this.ghost?.rider.dispose();
    this.view.dispose();
  }
}
