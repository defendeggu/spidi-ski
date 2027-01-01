import * as THREE from 'three';
import {
  angleDiff, BTN, conditionsText, DISCIPLINE_NAMES, distinctLooks, DT, encodeInputs, EV, GEAR, HZ, inSlipstream, isSled, makeInput, opponentInput, parkInput, parkOrder, PHYSICS, RACE, RACE_EV, raceMs, replayOf, Sim, speedOf, standings, startLane, twistOf,
  shownName, type BotLevel, type Conditions, type Discipline, type Look, type SkierInput, type SkierState, type Submission, type TrackDef, type Vec3,
} from '@spidi-ski/shared';
import { audio } from './audio/audio';
import { ChaseCamera, EYE_SLED, viewportRects, type CamTarget } from './camera/chaseCamera';
import { parkFeedback, raceFeedback, skierFeedback, type FeedbackTarget } from './game/feedback';
import { BotSkier, draftPos, Ghost, NetOther, type GhostRun, type OtherSkier } from './game/others';
import { Ceremony, type Honour } from './game/ceremony';
import type { Film } from './game/film';
import { Overview, type Entrant } from './game/overview';
import { Rescue } from './game/rescue';
import { poseOf, Rider } from './game/rider';
import { gamepads, input, PAUSE_KEYS, type Controls, type DeviceSlot } from './input/input';
import { isTouchDevice, TouchControls } from './input/touch';
import type { NetRace } from './net/netRace';
import { graphics, renderer, renderViewports, setRenderScale, targetFps, type Viewport } from './renderer';
import { SnowParticles } from './render/particles';
import { RenderScale } from './render/renderScale';
import { cssColor, suitColor } from './render/skierModel';
import { TrackView } from './render/trackView';
import type { BestTime } from './ui/bestTimes';
import { DebugOverlay } from './ui/debug';
import { formatPoints } from './ui/parkRuns';
import { formatTime, Hud } from './ui/hud';
import { Minimap, type MapDot } from './ui/minimap';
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
  /** faster rider (ACE_TUNING): his race counts for no list */
  ace?: boolean;
}

/** Control hint of a player's devices for the bottom of his field. */
function hintFor(slot: DeviceSlot, solo: boolean, park = false, sled = false) {
  if (sled && slot.keys === null) return 'Stick lenken · R2 zurücklehnen · L2 bremsen · ✕ anschieben · △ Kamera';
  if (sled) return slot.keys === 1 && !solo ? 'A/D lenken · W zurücklehnen · S bremsen · Leertaste anschieben · C Kamera' : `←/→ lenken · ↑ zurücklehnen · ↓ bremsen · Enter anschieben · Shift rechts Kamera${solo ? ' · Esc Pause' : ''}`;
  if (park && slot.keys === null) return 'In der Luft: Stick drehen · R2/L2 Salto · ✕ halten Grab · loslassen zum Landen';
  if (park) return `In der Luft: ${slot.keys === 1 && !solo ? 'A/D drehen · W/S Salto · Leertaste' : '←/→ drehen · ↑/↓ Salto · Enter'} halten Grab · loslassen zum Landen`;
  if (slot.keys === 1 && !solo) return 'A/D lenken · W Hocke · S bremsen · Leertaste abstossen/springen · C Kamera';
  if (slot.keys !== null) return `←/→ lenken · ↑ Hocke · ↓ bremsen · Enter abstossen/springen · Shift rechts Kamera${solo ? ' · Esc Pause' : ''}`;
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
  /** weather and time of day (only the picture) */
  conditions: Conditions;
  /** network race: common clock, the skiers of the other devices, results from the server */
  net?: NetRace;
  /** replay to race against */
  ghost?: GhostRun;
  /** a race of its own, not part of the cup: three falls and the helicopter comes */
  single?: boolean;
  /** computer opponents */
  bots?: { count: number; level: BotLevel };
}

/** Result of one player's run. */
export interface RunResult {
  name: string;
  look: Look;
  /** start number minus one */
  seat: number;
  color: number;
  profile?: string;
  ms: number;
  /** ran out of time */
  dnf: boolean;
  splits: number[];
  missed: number;
  crashes: number;
  /** longest landed jump (m), 0 = none */
  jump: number;
  help: boolean;
  /** computer opponent */
  bot?: boolean;
  ace?: boolean;
  /** fun park: points and the best trick */
  points?: number;
  trick?: string;
}

/** side of the map at the top right: alone, and in the fields of the splitscreen (px) */
const MAP_SIZE = 150;
const MAP_SIZE_SPLIT = 100;
/** time between crossing the finish line and the result screen (ms) */
export const RESULT_DELAY = 2500;
/** other skiers closer than this to a camera fade out (m), down to GHOST_MIN opacity */
const GHOST_NEAR = 4;
const GHOST_MIN = 0.3;
/** a ghost stays see-through at any distance, but must stand out against the snow */
const GHOST_MAX = 0.65;
/** a push within this many ticks after the start signal is praised */
const PERFECT_START = 9;
/** the spectators are heard from this far before the finish line (m) */
const CROWD_HEARD = 240;
/** … and cheer when he rides in between the stands (m before the line) */
const STADIUM = 75;
/** the film with the helicopter starts so long after the last fall (ms) */
const RESCUE_DELAY = 1700;

/** ghosts ride in midnight blue with turquoise gear: pale colours vanish on the snow */
const GHOST_LOOK: Look = { suit: 8, helmet: 6, ski: 6, small: false, female: false };

/** computer opponents: short names, start numbers after the four seats */
const BOT_NAMES = ['Flocke', 'Gian', 'Vreni', 'Pulver', 'Nora', 'Ueli', 'Lia', 'Reto', 'Mira'];
const BOT_SEAT = 4;
function botLook(seed: number, k: number): Look {
  const r = (n: number) => (seed * 7 + k * 5 + n * 3) % 8;
  return { suit: k === 0 && seed % 4 === 0 ? GEAR.suit.length - 1 : r(1), helmet: r(2), ski: r(3), small: false, female: (seed + k) % 2 === 0 };
}

/** Snapshot of a skier for interpolating between two ticks. */
interface Snap {
  pos: Vec3;
  heading: number;
  /** turned around himself (fun park) */
  yaw: number;
  flip: number;
}
const snap = (s: SkierState): Snap => {
  const { yaw, flip } = twistOf(s);
  return { pos: { ...s.pos }, heading: s.heading, yaw, flip };
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A player who fell too often: first the film with the helicopter in his field, then he watches the others. */
interface Rescued {
  since: number;
  film: Rescue | null;
  /** his field of the splitscreen, around the film */
  box: HTMLElement | null;
  watch: Overview | null;
  done: boolean;
}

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
  private readonly bots: BotSkier[] = [];
  /** varies line and mistakes of the opponents from race to race */
  private botSeed = Math.floor(Math.random() * 1000);
  private ghost: Ghost | null = null;
  private acc = 0;
  private raf = 0;
  private last = 0;
  private debug: DebugOverlay | null = null;
  /** performance.now() when everybody had finished (result screen follows) */
  private doneAt = 0;
  private readonly rects: [number, number, number, number][];
  /** short scene after the race, and what follows it */
  private film: { scene: Film; then: () => void } | null = null;
  /** suits as worn here, players first, then the opponents */
  private readonly looks: Look[];
  private cheered = false;
  private overview: Overview | null = null;
  /** per player: out after too many falls */
  private readonly rescues: (Rescued | null)[];
  /** waits until the last rescue is over */
  private afterRescue: (() => void) | null = null;
  private touch: TouchControls | null = null;
  readonly renderScale = new RenderScale(targetFps);
  readonly snow = new SnowParticles();
  paused = false;
  /** a menu is open over a network race, which goes on: the players let go of the controls */
  menuOpen = false;
  onPause: () => void = () => {};
  /** race mode on this device: everybody is through the finish */
  onFinish: (results: RunResult[]) => void = () => {};
  /** race mode on this device: who gets an award ceremony before the results */
  honours: (results: RunResult[]) => Honour | null = () => null;
  /** the gamepad of a player is gone (asleep, unplugged, out of reach) */
  onPadLost: (name: string) => void = () => {};
  /** per player: his gamepad was there in the last frame; whoever plays only with one is expected to have it */
  private readonly padHere: boolean[];

  constructor(
    private readonly hudLayer: HTMLElement,
    readonly opts: GameOptions,
  ) {
    this.sim = this.newSim();
    this.rescues = opts.players.map(() => null);
    this.padHere = opts.players.map((p) => p.slot.pad !== null && p.slot.keys === null);
    this.view = new TrackView(opts.track, this.sim.course, opts.conditions);
    this.snow.setLight(this.view.unlit);
    const scene = this.view.scene;
    scene.add(this.snow.points);
    const n = opts.players.length;
    const solo = n === 1, extra = conditionsText(opts.conditions);
    this.rects = viewportRects(n, opts.split2 === 'side');
    // one shadow pass per viewport: with 3–4 fields only the skiers and buildings cast shadows
    if (n >= 3 && graphics !== 'high') this.view.setTreeShadows(false);
    // everybody recognisable: a suit colour appears only once
    const net = opts.net;
    const looks = net ? distinctLooks(net.slots.map((s) => s.look)) : distinctLooks([...opts.players.map((p) => p.look), ...Array.from({ length: this.botCount }, (_, k) => botLook(this.botSeed, k))]);
    this.looks = net ? net.own.map((s) => looks[s.idx]) : looks;
    this.players = opts.players.map((setup, i) => {
      const look = net ? looks[setup.seat] : looks[i];
      const color = suitColor(look);
      const sk = this.sim.skiers[i];
      const cam = new ChaseCamera(this.camTarget(sk, sk.pos, sk.heading));
      if (i === 0) cam.mode = input.prefs.camera;
      const label = `${opts.track.name} · ${opts.track.park ? 'Tricks' : opts.mode === 'race' ? DISCIPLINE_NAMES[opts.discipline] : 'Training'}${extra && ` · ${extra}`}`;
      const named = !solo || !!opts.net;
      const hud = new Hud(hudLayer, label, `${opts.debug ? 'Debug · ' : ''}${hintFor(setup.slot, solo, opts.track.park, this.sled)}`, named ? { name: shownName({ name: setup.name, look }), color: cssColor(color) } : undefined);
      hud.placeAt(this.rects[i]);
      hud.setGates(0, this.sim.course.gates.length, 0);
      const parts = opts.track.sections;
      if (solo && !net && parts) hud.setSections(parts.map((x) => ({ at: (x.at * this.sim.track.length) / this.sim.course.finishS, name: x.name })));
      hud.setMap(new Minimap(this.sim.track, this.sim.course.finishS, solo ? MAP_SIZE : MAP_SIZE_SPLIT));
      return {
        setup, cam, hud, color, rider: new Rider(scene, this.snow, i, look, setup.seat + 1, false, this.sled),
        camera: new THREE.PerspectiveCamera(65, 1, 0.2, 9000), prev: snap(sk), pad: setup.slot.pad, first: i === 0,
      };
    });
    const lanes = net ? net.slots.map((s) => s.lane) : this.sim.skiers.map((_, i) => startLane(i, this.sim.skiers.length));
    this.view.buildStart(lanes);
    if (net) for (const s of net.others) this.others.push(new NetOther(s.name, suitColor(looks[s.idx]), new Rider(scene, this.snow, 100 + s.idx, looks[s.idx], s.idx + 1, false, this.sled), net, s.idx));
    for (let k = 0; k < this.botCount; k++) {
      const look = looks[n + k], name = BOT_NAMES[(this.botSeed + k * 2) % BOT_NAMES.length];
      const bot = new BotSkier(name, suitColor(look), new Rider(scene, this.snow, 100 + k, look, BOT_SEAT + k + 1, false, this.sled), () => this.sim, n + k);
      this.bots.push(bot);
      this.others.push(bot);
    }
    if (opts.ghost) this.ghost = new Ghost(opts.ghost, new Rider(scene, this.snow, 200, GHOST_LOOK, 0, true, this.sled), opts.track.id, opts.discipline);
    if (this.view.unlit < 1) for (const r of this.riders()) r.trail.dim(this.view.unlit);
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

  /** on sledges instead of skis */
  get sled() {
    return isSled(this.opts.discipline);
  }

  /** computer opponents in this race */
  get botCount() {
    return this.opts.mode === 'race' && !this.opts.net ? (this.opts.bots?.count ?? 0) : 0;
  }

  private newSim() {
    const o = this.opts;
    return new Sim(o.track, o.players.length + this.botCount, this.sim?.tuning, {
      discipline: o.discipline,
      countdownMs: o.mode === 'race' ? RACE.countdownMs : 0,
      timeLimit: o.mode === 'race',
      maxCrashes: o.mode === 'race' && !o.track.park && (o.net || o.single) ? RACE.maxCrashes : undefined,
      help: o.players.map((p) => p.help),
      ace: o.players.map((p) => p.ace === true),
      bots: this.botCount,
      lanes: o.net?.own.map((s) => s.lane),
      draftFromInput: !!o.net,
    });
  }

  private camTarget(sk: SkierState, pos: Vec3, heading: number): CamTarget {
    return { pos, vel: sk.vel, heading, tuck: sk.tuck, eye: this.sled ? EYE_SLED : undefined };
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
    if (this.opts.mode === 'training') for (const p of this.players) p.hud.message(`${this.sled ? 'Anschieben' : 'Abstossen'}: Enter / Leertaste / ✕ / A`, performance.now(), 3);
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
    audio.music.play(null);
    audio.stopRide();
  }

  /** Back to the start with a fresh simulation (keeps the live tuning of the debug overlay). */
  restart() {
    this.botSeed++;
    this.endFilm();
    this.endRescues();
    this.cheered = false;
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
    this.bots.forEach((b) => b.restart());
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

  /** Name of a player whose gamepad has just disappeared. */
  private lostPad() {
    const pads = gamepads();
    let lost: string | null = null;
    this.players.forEach((p, i) => {
      const { pad, allKeys } = p.setup.slot;
      const here = pad !== null && (allKeys ? pads.some(Boolean) : !!pads[pad]);
      if (this.padHere[i] && !here) lost = p.setup.name;
      this.padHere[i] = here;
    });
    return lost;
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
    if (this.opts.track.park) {
      if (Math.abs(c.trickX) > 0.5) buttons |= c.trickX > 0 ? BTN.spinR : BTN.spinL;
      if (Math.abs(c.trickY) > 0.5) buttons |= c.trickY > 0 ? BTN.flipF : BTN.flipB;
    }
    return makeInput(c.steer, c.tuck, c.brake, buttons);
  }

  private frame(dt: number) {
    this.debug?.frame(dt);
    const scale = this.renderScale.frame(dt);
    if (scale !== null) setRenderScale(scale);
    if (this.film) return this.playFilm(this.film, dt);
    if (this.paused) {
      this.render();
      return;
    }
    const lost = this.lostPad();
    if (lost !== null) {
      this.onPadLost(lost);
      if (this.paused) return;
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

    const sim = this.sim, net = this.opts.net, n = this.players.length;
    let events = sim.skiers.map(() => 0);
    let raceEvents = sim.skiers.map(() => 0);
    let first = true;
    if (net) this.acc = Math.max(0, net.simTick(sim) - sim.tick) * DT;
    else this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.players.forEach((p, i) => (p.prev = snap(sim.skiers[i])));
      this.bots.forEach((b) => b.beforeTick());
      sim.step([...controls.map((c, i) => this.inputFor(i, c, first)), ...this.botInputs()]);
      if (first) input.tickDone();
      first = false;
      events = events.map((e, i) => e | sim.skiers[i].events);
      raceEvents = raceEvents.map((e, i) => e | sim.racers[i].events);
    }
    if (net) {
      net.correct(sim, (k, hit) => (events[k] |= EV.bump | (hit === 'fall' ? EV.crash : 0)));
      net.sendInputs(sim);
    }

    const alpha = this.acc / DT;
    const now = performance.now();
    for (const o of this.others) o.update(dt, sim.track, sim.raceTick + alpha, alpha);
    this.ghost?.update(dt, sim.raceTick, alpha);
    const order = this.opts.track.park ? this.byPoints() : standings([...sim.racers.slice(0, n), ...this.others.map((o) => o.racer)], [...sim.skiers.slice(0, n), ...this.others].map((s) => s.s));
    const entrants = this.entrants();
    this.overview?.update(sim, order, entrants, dt);
    this.playRescues(dt, now, controls);
    const follow = order.find((i) => !entrants[i].racer.finishMs && !entrants[i].racer.dnf);
    for (const r of this.rescues) r?.watch?.update(sim, order, entrants, dt, follow);
    this.snow.update(dt);
    // a new best time of a player on this device brings the house down
    const best = this.opts.best;
    const record = raceEvents.slice(0, n).some((e, i) => e & RACE_EV.finish && best && sim.racers[i].finishMs < best.ms && !this.players[i].setup.help);
    const lead = Math.min(...[...sim.skiers, ...this.others].map((s) => Math.abs(sim.course.finishS - s.s)));
    this.view.animate(dt, record ? 2 : raceEvents.some((e) => e & RACE_EV.finish) ? 1 : 0, Math.max(0, 1 - lead / CROWD_HEARD), lead,
      [...sim.skiers.map((s) => s.pos), ...this.others.filter((o) => o.shown).map((o) => o.rider.model.group.position)]);
    this.view.showStart(sim.waiting ? Math.ceil((sim.startTick - sim.tick) / HZ) : 0, dt);
    const dots = [
      ...this.others.filter((o) => o.shown).map((o) => ({ at: o.rider.model.group.position, color: cssColor(o.color), i: -1 })),
      ...this.players.flatMap((p, i) => (this.gone(i) ? [] : [{ at: sim.skiers[i].pos, color: cssColor(p.color), i }])),
    ];
    this.players.forEach((p, i) => p.hud.drawMap(dots.map((d): MapDot => ({ x: d.at.x, z: d.at.z, color: d.color, me: d.i === i }))));
    this.players.forEach((p, i) => this.showPlayer(p, i, alpha, dt, now, events[i], raceEvents[i], order));
    // music while they wait in the start house, then only wind and skis
    audio.music.play(sim.waiting ? 'start' : null);
    // the wind follows player 1 (one set of loops is enough also in splitscreen)
    const s0 = sim.skiers[0];
    audio.ride(sim.waiting || this.gone(0) ? 0 : speedOf(s0), s0.slip, s0.grounded);
    // the crowd at the finish: audible from CROWD_HEARD metres before the line
    const toLine = Math.min(...sim.skiers.slice(0, n).map((s) => Math.abs(sim.course.finishS - s.s)));
    audio.crowd(Math.max(0, 1 - toLine / CROWD_HEARD), dt);
    if (!this.cheered && toLine < STADIUM) {
      this.cheered = true;
      audio.cheerUp();
    }
    if (raceEvents.some((e) => e & RACE_EV.finish)) audio.cheerUp(record);
    // result screen a moment after the last player crossed the line (network: when the server says so)
    if (this.opts.mode === 'race' && !net && sim.racers.slice(0, n).every((r) => r.finishMs || r.dnf)) {
      if (!this.doneAt) this.doneAt = now;
      else if (now - this.doneAt > RESULT_DELAY && !this.rescuing) {
        this.doneAt = Infinity;
        const results = this.results();
        this.celebrate(this.honours(results), () => this.onFinish(results));
      }
    }
    if (this.afterRescue && !this.rescuing) {
      const then = this.afterRescue;
      this.afterRescue = null;
      then();
    }
    this.render();
  }

  /** Fun park: who has the most points leads. */
  private byPoints() {
    const own = this.players.map((_, i) => ({ points: this.sim.skiers[i].trick?.score ?? 0, dnf: this.sim.racers[i].dnf }));
    return parkOrder([...own, ...this.others.map((o) => ({ points: o.points, dnf: o.racer.dnf }))]);
  }

  /** Everybody in the race in the order of the standings: players, then the others. */
  private entrants(): Entrant[] {
    const { sim } = this;
    return [
      ...this.players.map((p, i) => ({ name: p.setup.name, color: p.color, pos: sim.skiers[i].pos, s: sim.skiers[i].s, racer: sim.racers[i], points: sim.skiers[i].trick?.score })),
      ...this.others.map((o) => ({ name: o.name, color: o.color, pos: o.rider.model.group.position, s: o.s, racer: o.racer, points: this.opts.track.park ? o.points : undefined })),
    ];
  }

  /** Has the helicopter come for this player? */
  private gone(i: number) {
    const r = this.rescues[i];
    return !!r && (r.done || !!r.film);
  }

  /** Is anybody still waiting for the helicopter or hanging on its rope? */
  private get rescuing() {
    return this.players.some((_, i) => this.sim.hurt(i) && !this.rescues[i]?.done);
  }

  /** Runs `then` as soon as nobody is being rescued (results of a network race). */
  whenRescued(then: () => void) {
    if (this.rescuing) this.afterRescue = then;
    else then();
  }

  /** Third fall: the parked helicopter comes and takes the player away, one after another, while the others race on. */
  private playRescues(dt: number, now: number, controls: readonly Controls[]) {
    const { sim, players } = this;
    players.forEach((p, i) => {
      const r = this.rescues[i];
      if (!sim.hurt(i)) {
        // the server saw it differently
        if (r) this.endRescue(i);
        return;
      }
      if (!r) {
        p.hud.message('Sturz Nummer 3! Die Rettung kommt …', now, 0);
        this.rescues[i] = { since: now, film: null, box: null, watch: null, done: false };
      } else if (r.film) {
        const skip = controls[i].pushTapped || (players.length === 1 && input.anyPressed());
        if (!r.film.update(dt, skip)) return;
        this.stopRescue(r);
        r.done = true;
        r.watch = new Overview(this.hudLayer, this.rects[i]);
      } else if (!r.done && now - r.since > RESCUE_DELAY && !this.rescues.some((o) => o?.film)) {
        input.clearPressed();
        if (players.length > 1) {
          r.box = document.createElement('div');
          r.box.className = 'film-box';
          const [x, y, w, h] = this.rects[i];
          Object.assign(r.box.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
          this.hudLayer.appendChild(r.box);
        }
        p.hud.show(false);
        audio.helicopter(true);
        r.film = new Rescue(this.view.scene, this.view.heli, r.box ?? this.hudLayer, sim.track, sim.skiers[i], p.color, !this.sled);
      }
    });
  }

  private stopRescue(r: Rescued) {
    if (r.film) audio.helicopter(false);
    r.film?.dispose();
    r.box?.remove();
    r.film = r.box = null;
  }

  private endRescue(i: number) {
    const r = this.rescues[i];
    if (!r) return;
    this.stopRescue(r);
    r.watch?.dispose();
    this.players[i].hud.show(true);
    this.rescues[i] = null;
  }

  private endRescues() {
    this.afterRescue = null;
    this.rescues.forEach((_, i) => this.endRescue(i));
  }

  /** Award ceremony, then `then`; nobody to honour: straight on. */
  celebrate(honour: Honour | null, then: () => void) {
    if (!honour) return then();
    this.endFilm();
    this.endRescues();
    input.clearPressed();
    audio.music.play('finish');
    audio.cheerUp();
    this.film = { scene: new Ceremony(this.view.scene, this.hudLayer, this.sim.track, honour, this.view.sunDir), then };
  }

  private playFilm({ scene, then }: { scene: Film; then: () => void }, dt: number) {
    const step = this.paused ? 0 : dt;
    this.view.animate(step, scene.cheer, 0, 0, [scene.focus]);
    if (scene.cheer) {
      audio.ride(0, 0, true);
      audio.crowd(scene.cheer, step);
    }
    if (scene.update(step, !this.paused && input.anyPressed())) {
      this.endFilm();
      then();
      return;
    }
    renderViewports(this.view.scene, [{ camera: scene.camera, rect: [0, 0, 1, 1], before: () => {
      this.view.update(scene.focus);
      this.view.showNextGate(null, scene.camera.position);
      for (const r of this.riders()) r.model.group.visible = false;
    } }]);
  }

  private riders() {
    return [...this.players.map((p) => p.rider), ...this.others.map((o) => o.rider), ...(this.ghost ? [this.ghost.rider] : [])];
  }

  private endFilm() {
    if (!this.film) return;
    this.film.scene.dispose();
    this.film = null;
    input.clearPressed();
  }

  private botInputs() {
    const { sim, opts } = this, steer = opts.track.park ? parkInput : opponentInput;
    return this.bots.map((b) => (b.racer.finishMs || b.racer.dnf ? makeInput(0, 0, 1) : steer(sim, b.idx, opts.bots!.level, this.botSeed)));
  }

  /** Players first, then the computer opponents. */
  private results(): RunResult[] {
    // opponents still on their way ride on without a picture, so everybody has a time
    while (this.bots.length && !this.sim.done) this.sim.step([...this.players.map(() => makeInput(0, 0, 1)), ...this.botInputs()]);
    const own = this.players.map((p, i) => {
      const r = this.sim.racers[i];
      return { name: p.setup.name, look: this.looks[i], seat: p.setup.seat, color: p.color, profile: p.setup.profile, ms: r.finishMs, dnf: r.dnf, splits: r.splits, missed: r.missed, crashes: r.crashes, jump: r.bestJump, help: p.setup.help, ace: p.setup.ace, points: this.sim.skiers[i].trick?.score, trick: this.sim.skiers[i].trick?.best?.name };
    });
    const bots = this.bots.map((b, k) => {
      const r = this.sim.racers[b.idx], trick = this.sim.skiers[b.idx].trick;
      return { name: b.name, look: this.looks[b.idx], seat: BOT_SEAT + k, color: b.color, ms: r.finishMs, dnf: r.dnf, splits: r.splits, missed: r.missed, crashes: r.crashes, jump: r.bestJump, help: false, bot: true, points: trick?.score, trick: trick?.best?.name };
    });
    return [...own, ...bots];
  }

  /** The race for the leaderboard: everybody's inputs, because they depend on each other (slipstream, contacts). */
  submission(): Submission {
    const { sim, opts } = this;
    const end = Math.max(0, ...sim.racers.map((r) => r.endTicks));
    return {
      trackId: opts.track.id, discipline: opts.discipline, physics: PHYSICS, rescue: !!sim.opts.maxCrashes,
      runs: sim.racers.map((r, i) => ({
        ...(i < this.players.length ? { name: this.players[i].setup.name, help: this.players[i].setup.help } : { name: this.others[i - this.players.length].name, help: false, bot: true }),
        ms: r.finishMs, inputs: encodeInputs(sim.logs[i].slice(0, end)),
      })),
    };
  }

  /** The ride of one player as a ghost. */
  ghostOf(i: number): GhostRun {
    const r = this.sim.racers[i];
    return { name: this.players[i].setup.name, ms: r.finishMs, ...replayOf(this.sim, i, startLane(i, this.sim.skiers.length)) };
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
    if (this.gone(i)) return;
    const sim = this.sim, sk = sim.skiers[i], r = sim.racers[i];
    const pos = { x: mix(p.prev.pos.x, sk.pos.x, alpha), y: mix(p.prev.pos.y, sk.pos.y, alpha), z: mix(p.prev.pos.z, sk.pos.z, alpha) };
    const heading = p.prev.heading + angleDiff(p.prev.heading, sk.heading) * alpha;
    const nowAt = twistOf(sk), turned = (a: number, b: number) => a + angleDiff(a, b) * alpha;
    const twist = sk.trick ? { yaw: turned(p.prev.yaw, nowAt.yaw), flip: turned(p.prev.flip, nowAt.flip), grab: nowAt.grab } : {};
    p.rider.update(dt, sim.track, { ...poseOf(sk, pos, heading, sim.tuning.crashMs), ...twist }, {
      push: !!(ev & EV.push), land: ev & EV.land ? sk.lastImpact : undefined, crash: !!(ev & EV.crash), restart: !!(ev & EV.restart),
    });
    p.cam.update(dt, this.camTarget(sk, pos, heading), (x, z) => sim.track.heightAt(x, z, sk.hint).y);
    const speed = speedOf(sk);
    p.hud.update(speed * 3.6, sk.trick ? `${formatPoints(sk.trick.score)} P` : formatTime(raceMs(r, sim.tick, DT) / 1000), sk.s / sim.course.finishS, now);
    p.hud.setTimeLeft(r.finishMs || r.dnf ? Infinity : (sim.dnfTick - sim.tick) / HZ);
    p.hud.setPlace(order.indexOf(i) + 1, order.length);
    p.hud.setDraft(sk.draft > 0.3);
    this.gateHint(p, i, pos);
    // countdown: 3 – 2 – 1 – LOS!
    if (sim.waiting) p.hud.countdown(sim.tick ? String(Math.ceil((sim.startTick - sim.tick) / HZ)) : '');
    else if (sim.startTick > 0 && sim.tick - sim.startTick < HZ) p.hud.countdown('LOS!');
    else p.hud.countdown('');
    const tail = this.opts.mode === 'training' ? ' · Esc → Neustart' : this.opts.net && order.length > 1 ? ' · Warten auf die anderen' : '';
    raceFeedback(p, r, sim.course.gates.length, this.opts.best, raceEv, now, tail, sim.hurt(i));
    if (sim.opts.maxCrashes) p.hud.setFalls(r.crashes, sim.opts.maxCrashes);
    skierFeedback(p, sk, ev, speed, now, r.bestJump);
    if (sk.trick) parkFeedback(p, sk.trick, ev, !!(raceEv & RACE_EV.finish), now);
    if (ev & EV.start) p.hud.message(sim.raceTick <= PERFECT_START ? 'Perfekter Start!' : 'Guter Start!', now, 1.2);
    else if (raceEv & RACE_EV.go && sim.startedEarly(i)) p.hud.message(this.sled ? 'Zu früh angeschoben' : 'Zu früh abgestossen', now, 1.2);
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
    const riders = this.riders();
    const seen = this.others.map((o) => o.shown !== null);
    /** everybody visible except `own` in the helmet view; others close to the camera turn see-through */
    const show = (own: Rider | null, helmet: boolean, eye: THREE.Vector3 | null) =>
      riders.forEach((q, j) => {
        const k = j - this.players.length;
        q.model.group.visible = !(q === own && helmet) && (k < 0 ? !this.gone(j) : (seen[k] ?? true));
        const near = !eye || q === own ? 1 : Math.max(GHOST_MIN, Math.min(1, eye.distanceTo(q.model.group.position) / GHOST_NEAR));
        q.model.setOpacity(q.ghost ? Math.min(GHOST_MAX, near) : near);
      });
    /** a field with a camera that belongs to nobody on the piste */
    const field = (camera: THREE.PerspectiveCamera, focus: THREE.Vector3, rect: Viewport['rect']): Viewport => ({
      camera, rect,
      before: () => {
        this.view.update(focus);
        this.view.showNextGate(null, camera.position);
        this.snow.setViewportHeight(renderer.domElement.height * rect[3]);
        show(null, false, null);
      },
    });
    const views: Viewport[] = this.players.map((p, i) => {
      const c = p.cam, out = this.rescues[i];
      if (out?.film) return field(out.film.camera, out.film.focus, this.rects[i]);
      if (out?.watch) return field(out.watch.camera, out.watch.lead, this.rects[i]);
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
    if (o) views.push(field(o.camera, o.lead, this.rects[3]));
    renderViewports(this.view.scene, views);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.endFilm();
    this.endRescues();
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
