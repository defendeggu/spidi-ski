import { loadPrefs } from '../ui/prefs';
import { isPlayStation, readPad, type PadKind, type PadState } from './padMapping';
import { PadSlots } from './padSlots';
import { rampSteer } from './keyRamp';
import type { TouchControls } from './touch';

/**
 * Keyboard layouts (concept 5.1). Player 1 on the arrow keys + Enter / right Ctrl, player 2 on WASD + space.
 * More than two players on one keyboard are not planned: players 3 and 4 need gamepads.
 */
export const KEYS = [
  { left: ['ArrowLeft'], right: ['ArrowRight'], tuck: ['ArrowUp'], brake: ['ArrowDown'], push: ['Enter', 'NumpadEnter', 'ControlRight'], camera: ['ShiftRight'] },
  { left: ['KeyA'], right: ['KeyD'], tuck: ['KeyW'], brake: ['KeyS'], push: ['Space'], camera: ['KeyC'] },
] as const;

export const PAUSE_KEYS = ['Escape', 'KeyP'];

const BLOCKED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'F1']);

/** What one skier gets from its devices in one frame. */
export interface Controls {
  /** −1 (left) .. 1 (right) */
  steer: number;
  /** 0..1 each: tuck (deeper = faster), brake (snowplough) */
  tuck: number;
  brake: number;
  /** push off / jump: held now, and pressed since the last tick (short taps count too) */
  push: boolean;
  pushTapped: boolean;
  /** switch between chase and helmet camera */
  camera: boolean;
  pause: boolean;
  /** keyboard vs. gamepad (for hints) */
  usesPad: boolean;
  /** right stick: tricks in the fun park, x right, y up */
  trickX: number;
  trickY: number;
}

/** Which devices drive a skier: a keyboard layout (0, 1), a gamepad (its fixed place, see padSlots.ts) and/or the touch controls. */
export interface DeviceSlot {
  keys: number | null;
  /** a single player: both keyboard layouts at once */
  allKeys?: boolean;
  pad: number | null;
  touch?: boolean;
}

class InputManager {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private padHeld = new Set<string>();
  /** push presses since the last simulation tick, per device slot key */
  private latched = new Set<string>();
  readonly prefs = loadPrefs();
  /** set by the game: arrow keys / space are game keys, not page scrolling */
  inGame = false;
  /** on-screen controls of a phone or tablet while a game runs (one touch player) */
  touch: TouchControls | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (BLOCKED.has(e.code) && this.inGame) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }

  isDown(codes: readonly string[]) {
    return codes.some((c) => this.down.has(c));
  }

  /** True once per key press. */
  consume(codes: readonly string[]) {
    let hit = false;
    for (const c of codes) if (this.pressed.delete(c)) hit = true;
    return hit;
  }

  /** Any key or a button of any gamepad pressed since the last call. */
  anyPressed() {
    const hit = this.pressed.size > 0;
    this.pressed.clear();
    return gamepads().map((_, i) => (['push', 'back', 'pause'] as const).map((k) => this.consumePad(i, k)).some(Boolean)).some(Boolean) || hit;
  }

  clearPressed() {
    this.pressed.clear();
    this.latched.clear();
  }

  /** Buttons held right now count as already pressed (a new screen must not react to the press that opened it). */
  syncPads() {
    this.padHeld.clear();
    gamepads().forEach((p, i) => {
      if (!p) return;
      const s = readPad(p, this.prefs.deadZone);
      for (const k of ['push', 'back', 'pause', 'camera'] as const) if (s[k]) this.padHeld.add(`${i}:${k}`);
    });
  }

  /** True once per gamepad button press. */
  consumePad(pad: number, action: keyof PadState) {
    const s = padState(pad, this.prefs.deadZone);
    const key = `${pad}:${action}`;
    const now = !!s?.[action];
    const was = this.padHeld.has(key);
    if (now) this.padHeld.add(key);
    else this.padHeld.delete(key);
    return now && !was;
  }

  /** smoothed keyboard steering per keyboard layout (keys are digital, skis are not) */
  private keySteer = [0, 0];

  /** Reads the devices of one skier for a frame of `dt` seconds. */
  controls(slot: DeviceSlot, dt = 1 / 60): Controls {
    let steer = 0, tuck = 0, brake = 0, trickX = 0, trickY = 0, push = false, camera = false, pause = false, usesPad = false;
    const id = `${slot.keys}:${slot.pad}`;
    if (slot.keys !== null) {
      const sets = slot.allKeys ? KEYS : [KEYS[slot.keys]];
      const all = (what: keyof (typeof KEYS)[number]) => sets.flatMap((s) => [...s[what]]);
      const d = (codes: readonly string[]) => (this.isDown(codes) ? 1 : 0);
      steer = this.keySteer[slot.keys] = rampSteer(this.keySteer[slot.keys], d(all('right')) - d(all('left')), dt);
      tuck = d(all('tuck'));
      brake = d(all('brake'));
      push = this.isDown(all('push'));
      if (this.consume(all('push'))) this.latched.add(id);
      camera = this.consume(all('camera'));
      pause = this.consume(PAUSE_KEYS);
    }
    if (slot.pad !== null) {
      // alone: whichever gamepad is there, if the own one is missing
      const pad = slot.allKeys && !gamepads()[slot.pad] ? Math.max(0, gamepads().findIndex(Boolean)) : slot.pad;
      const p = padState(pad, this.prefs.deadZone);
      if (p) {
        if (p.moveX) steer = p.moveX;
        tuck = Math.max(tuck, p.tuck);
        brake = Math.max(brake, p.brake);
        push ||= p.push;
        [trickX, trickY] = [p.camX, p.camY];
        if (this.consumePad(pad, 'push')) this.latched.add(id);
        if (this.consumePad(pad, 'camera')) camera = true;
        if (this.consumePad(pad, 'pause')) pause = true;
        usesPad = !!(p.moveX || p.tuck || p.brake || p.push) || slot.keys === null;
      }
    }
    const t = slot.touch ? this.touch : null;
    if (t) {
      if (t.state.steer) steer = t.state.steer;
      tuck = Math.max(tuck, t.state.tuck);
      brake = Math.max(brake, t.state.brake);
      push ||= t.state.push;
      if (t.pushTapped) this.latched.add(id);
      if (t.consume('camera')) camera = true;
      if (t.consume('pause')) pause = true;
    }
    return { steer, tuck, brake, push, pushTapped: this.latched.has(id), camera, pause, usesPad, trickX, trickY };
  }

  /** The simulation consumed the latched presses. */
  tickDone() {
    this.latched.clear();
    if (this.touch) this.touch.pushTapped = false;
  }
}

/**
 * Real gamepads, each at its fixed place (null: gone at the moment). Skips sensor-only devices such as the
 * "Motion Sensors" node the Linux hid-sony driver creates for PS3/PS4 pads.
 */
const slots = new PadSlots();
export function gamepads(): (Gamepad | null)[] {
  const list = navigator.getGamepads?.() ?? [];
  return slots.update(list.filter((p): p is Gamepad => !!p && p.connected && p.buttons.length >= 8 && !/motion sensors/i.test(p.id)));
}

export function padState(slot: number, deadZone = 0.15): PadState | null {
  const p = gamepads()[slot];
  return p ? readPad(p, deadZone) : null;
}

export const input = new InputManager();

/** Layout of the n-th gamepad, or null if none is connected (for showing gamepad instead of keyboard hints). */
export function padKindAt(slot: number): PadKind | null {
  const p = gamepads()[slot];
  return p ? (isPlayStation(p) ? 'playstation' : 'xbox') : null;
}

/** Vibration (landing, drift, crash; concept 5.2), if the pad supports it. */
export function rumble(pad: number | null, strong: number, weak: number, ms: number) {
  if (pad === null) return;
  const g = gamepads()[pad] as (Gamepad | null) & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } };
  g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
}
