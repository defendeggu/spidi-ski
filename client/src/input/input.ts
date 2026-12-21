import { loadPrefs } from '../ui/prefs';
import { isPlayStation, readPad, type PadKind, type PadState } from './padMapping';

/**
 * Keyboard layouts (concept 5.1). Player 1 on WASD + space, player 2 on the arrow keys + Enter / right Ctrl.
 * More than two players on one keyboard are not planned: players 3 and 4 need gamepads.
 */
export const KEYS = [
  { left: ['KeyA'], right: ['KeyD'], tuck: ['KeyW'], brake: ['KeyS'], push: ['Space'], camera: ['KeyC'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], tuck: ['ArrowUp'], brake: ['ArrowDown'], push: ['Enter', 'NumpadEnter', 'ControlRight'], camera: ['ShiftRight'] },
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
}

/** Which devices drive a skier: a keyboard layout (0, 1) and/or a gamepad (connection order). */
export interface DeviceSlot {
  keys: number | null;
  pad: number | null;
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

  clearPressed() {
    this.pressed.clear();
    this.latched.clear();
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
    let steer = 0, tuck = 0, brake = 0, push = false, camera = false, pause = false, usesPad = false;
    const id = `${slot.keys}:${slot.pad}`;
    if (slot.keys !== null) {
      const k = KEYS[slot.keys];
      const d = (codes: readonly string[]) => (this.isDown(codes) ? 1 : 0);
      steer = this.keySteer[slot.keys] = rampSteer(this.keySteer[slot.keys], d(k.right) - d(k.left), dt);
      tuck = d(k.tuck);
      brake = d(k.brake);
      push = this.isDown(k.push);
      if (this.consume(k.push)) this.latched.add(id);
      camera = this.consume(k.camera);
      pause = this.consume(PAUSE_KEYS);
    }
    if (slot.pad !== null) {
      const p = padState(slot.pad, this.prefs.deadZone);
      if (p) {
        if (p.moveX) steer = p.moveX;
        tuck = Math.max(tuck, p.tuck);
        brake = Math.max(brake, p.brake);
        push ||= p.push;
        if (this.consumePad(slot.pad, 'push')) this.latched.add(id);
        if (this.consumePad(slot.pad, 'camera')) camera = true;
        if (this.consumePad(slot.pad, 'pause')) pause = true;
        usesPad = !!(p.moveX || p.tuck || p.brake || p.push) || slot.keys === null;
      }
    }
    return { steer, tuck, brake, push, pushTapped: this.latched.has(id), camera, pause, usesPad };
  }

  /** The simulation consumed the latched presses. */
  tickDone() {
    this.latched.clear();
  }
}

/** Keyboard steering builds up in KEY_STEER_UP seconds and lets go faster (KEY_STEER_DOWN): taps steer finely. */
export const KEY_STEER_UP = 0.3;
export const KEY_STEER_DOWN = 0.12;

export function rampSteer(current: number, target: number, dt: number) {
  // releasing, or pressing the other side, first returns to the middle at the faster release rate
  const goal = current !== 0 && Math.sign(target) !== Math.sign(current) ? 0 : target;
  const rate = goal === 0 ? 1 / KEY_STEER_DOWN : 1 / KEY_STEER_UP;
  const step = rate * dt;
  return Math.abs(goal - current) <= step ? goal : current + Math.sign(goal - current) * step;
}

/**
 * Real gamepads in connection order. Skips sensor-only devices such as the
 * "Motion Sensors" node the Linux hid-sony driver creates for PS3/PS4 pads.
 */
export function gamepads(): Gamepad[] {
  const list = navigator.getGamepads?.() ?? [];
  return list.filter((p): p is Gamepad => !!p && p.connected && p.buttons.length >= 8 && !/motion sensors/i.test(p.id));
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
  const g = gamepads()[pad] as Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } };
  g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
}
