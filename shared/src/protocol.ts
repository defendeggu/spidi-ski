import { parseConditions, type ConditionsChoice } from './conditions';
import { cleanName } from './names';
import { parseLook, type Look } from './profile';
import { MAX_REPLAY_TICKS } from './replay';
import type { RacerState } from './race/race';
import type { SkierState } from './skier/skier';
import { twistOf } from './skier/tricks';
import type { Discipline } from './trackSchema';
import { venueById } from './tracks/index';

/**
 * Port of the game server. Spidi Race uses 8090 and Spidi Run 8091, so all three games can run side by side.
 */
export const DEFAULT_PORT = 8092;

/**
 * Network protocol (concept 6.2). Clients send only what their players press; the server rides every
 * skier itself with the same simulation and decides gates and times. Ticks on the wire are race ticks:
 * 1 = the first one after the start signal.
 */
export const NET = {
  /** skiers in one race, and per device (splitscreen and network combined) */
  maxSkiers: 8,
  maxPerClient: 2,
  /** the server sends the skiers every this many ms, clients send their inputs every this many ticks */
  snapMs: 33,
  inputEvery: 2,
  /** longest input message (ticks): enough to catch up after a hidden tab */
  maxInputTicks: 600,
  /** time between "start" and the start signal (ms): countdown plus loading the piste */
  startDelayMs: 6000,
  pingMs: 2000,
} as const;

/** One player as entered in the lobby. */
export interface NetPlayer {
  name: string;
  /** children's help mode */
  help: boolean;
  look: Look;
  /** rides with ACE_TUNING; counts for no list */
  ace?: boolean;
}

/** weather and light as the host chose them; in the message `start` as they were drawn */
export interface RoomSettings extends ConditionsChoice {
  trackId: string;
  discipline: Discipline;
}

export type ClientMsg =
  /** room null: open a new one */
  | { type: 'join'; room: string | null; players: NetPlayer[] }
  | { type: 'leave' }
  | { type: 'settings'; settings: RoomSettings }
  | { type: 'ready'; ready: boolean }
  /** host only */
  | { type: 'start' }
  | { type: 'abort' }
  | { type: 'ping'; t: number }
  /** inputs of the own skier k (0, 1) from race tick `from` on, encoded as in replay.ts */
  | { type: 'input'; k: number; from: number; data: string };

export interface RoomInfo {
  id: string;
  host: string;
  skiers: number;
  phase: 'lobby' | 'race';
  trackId: string;
}

export interface RoomClient {
  id: string;
  players: NetPlayer[];
  ready: boolean;
  /** rides in the race that is running right now */
  racing: boolean;
}

export interface NetSlot {
  /** index in the race: colour, start number, order of the snapshots */
  idx: number;
  owner: string;
  /** which player of its device */
  k: number;
  name: string;
  help: boolean;
  look: Look;
  ace?: boolean;
  /** lateral start position (m) */
  lane: number;
}

/** State of one skier as shown on the other devices. */
export interface NetSkier {
  tick: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  s: number;
  d: number;
  tuck: number;
  brake: number;
  lean: number;
  slip: number;
  /** ticks left of a fall */
  crash: number;
  grounded: boolean;
  /** through the finish or out */
  out: boolean;
  finishMs: number;
  dnf: boolean;
  /** fun park: turned around himself (twistOf) and points; 0 on the pistes */
  yaw: number;
  flip: number;
  grab: boolean;
  points: number;
}

export interface NetResult {
  idx: number;
  name: string;
  ms: number;
  dnf: boolean;
  splits: number[];
  missed: number;
  crashes: number;
  /** longest landed jump (m), 0 = none */
  jump: number;
  /** fun park: points and the best trick */
  points?: number;
  trick?: string;
}

export type ServerMsg =
  | { type: 'welcome'; id: string }
  | { type: 'rooms'; rooms: RoomInfo[] }
  | { type: 'room'; id: string; hostId: string; phase: 'lobby' | 'race'; settings: RoomSettings; clients: RoomClient[] }
  | { type: 'left' }
  | { type: 'error'; text: string }
  | { type: 'pong'; t: number; now: number }
  /** startAt: server time of the start signal */
  | { type: 'start'; settings: RoomSettings; startAt: number; slots: NetSlot[] }
  | { type: 'snap'; skiers: number[][] }
  /** the server rode the skier differently: its state after race tick `tick`; `hit`: because of another skier */
  | { type: 'fix'; k: number; tick: number; skier: SkierState; racer: RacerState; hit?: 'bump' | 'fall' }
  /** everybody still racing at this race tick is out */
  | { type: 'limit'; tick: number }
  | { type: 'end'; results: NetResult[] }
  | { type: 'aborted'; by: string };

const r = (v: number, f: number) => Math.round(v * f) / f;

/** Snapshot row of a skier (plain numbers, short on the wire). */
export function packSkier(sk: SkierState, racer: RacerState, tick: number): number[] {
  const { yaw, flip, grab } = twistOf(sk);
  const flags = (sk.grounded ? 1 : 0) | (racer.finishMs || racer.dnf ? 2 : 0) | (racer.dnf ? 4 : 0) | (grab ? 8 : 0);
  return [
    tick, r(sk.pos.x, 100), r(sk.pos.y, 100), r(sk.pos.z, 100), r(sk.vel.x, 100), r(sk.vel.y, 100), r(sk.vel.z, 100),
    r(sk.heading, 1000), r(sk.s, 10), r(sk.d, 100), r(sk.tuck, 100), r(sk.brake, 100), r(sk.lean, 100), r(sk.slip, 100),
    sk.crashTicks, flags, r(racer.finishMs, 100),
    ...(sk.trick ? [r(yaw, 100), r(flip, 100), sk.trick.score] : []),
  ];
}

export function unpackSkier(a: readonly number[]): NetSkier {
  const [tick, x, y, z, vx, vy, vz, heading, s, d, tuck, brake, lean, slip, crash, flags, finishMs, yaw = 0, flip = 0, points = 0] = a;
  return { tick, x, y, z, vx, vy, vz, heading, s, d, tuck, brake, lean, slip, crash, grounded: !!(flags & 1), out: !!(flags & 2), dnf: !!(flags & 4), finishMs, yaw, flip, grab: !!(flags & 8), points };
}

// ---------------------------------------------------------------- checking what clients send

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** A piste (or the fun park) that exists with a discipline that is raced there, or null. */
export function parseSettings(v: unknown): RoomSettings | null {
  const o = obj(v);
  const def = o && typeof o.trackId === 'string' ? venueById(o.trackId) : undefined;
  if (!o || !def) return null;
  const discipline = def.disciplines.find((d) => d === o.discipline);
  const conditions = parseConditions(o);
  return discipline && conditions ? { trackId: def.id, discipline, ...conditions } : null;
}

/** Reads a message from a client; null for everything that does not follow the protocol exactly. */
export function parseClientMsg(raw: string): ClientMsg | null {
  let o: Record<string, unknown> | null;
  try {
    o = obj(JSON.parse(raw));
  } catch {
    return null;
  }
  if (!o) return null;
  switch (o.type) {
    case 'join': {
      if (o.room !== null && (typeof o.room !== 'string' || !/^[A-Z0-9]{1,8}$/.test(o.room))) return null;
      if (!Array.isArray(o.players) || o.players.length < 1 || o.players.length > NET.maxPerClient) return null;
      const players = o.players.map((p, i) => {
        const x = obj(p);
        return x && { name: cleanName(x.name) || `Spieler ${i + 1}`, help: x.help === true, look: parseLook(x.look), ...(x.ace === true ? { ace: true } : {}) };
      });
      return players.every((p) => p !== null) ? { type: 'join', room: o.room, players } : null;
    }
    case 'leave':
    case 'start':
    case 'abort':
      return { type: o.type };
    case 'settings': {
      const settings = parseSettings(o.settings);
      return settings && { type: 'settings', settings };
    }
    case 'ready':
      return typeof o.ready === 'boolean' ? { type: 'ready', ready: o.ready } : null;
    case 'ping':
      return typeof o.t === 'number' && Number.isFinite(o.t) ? { type: 'ping', t: o.t } : null;
    case 'input': {
      const k = int(o.k, 0, NET.maxPerClient - 1), from = int(o.from, 1, MAX_REPLAY_TICKS);
      return k !== null && from !== null && typeof o.data === 'string' ? { type: 'input', k, from, data: o.data } : null;
    }
    default:
      return null;
  }
}
