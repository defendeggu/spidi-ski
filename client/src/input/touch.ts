import { html, setHtml } from '../ui/html';

export type TouchAction = 'camera' | 'pause';
export type TouchSteer = 'pad' | 'tilt';

/** A phone or tablet: the touch controls are shown in games. */
export function isTouchDevice() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
}

/** Full lock at this tilt of the device (degrees). */
export const TILT_FULL = 28;
/** Tilts smaller than this are ignored (degrees), so holding the phone a bit crooked does not steer. */
export const TILT_DEAD = 3;

/**
 * Steering from the device tilt in landscape (concept 5.3): turning the phone like a steering wheel
 * changes `beta`; which way is right depends on which side the phone was turned to.
 */
export function tiltSteer(beta: number, screenAngle: number) {
  const side = screenAngle === 270 || screenAngle === -90 ? -1 : 1;
  const a = beta * side;
  const mag = Math.max(0, Math.abs(a) - TILT_DEAD) / (TILT_FULL - TILT_DEAD);
  return Math.sign(a) * Math.min(1, mag);
}

/** iOS asks for permission before it reports the tilt; must run in a tap. Resolves true if allowed. */
export async function requestTilt(): Promise<boolean> {
  const ev = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (!ev?.requestPermission) return true;
  try {
    return (await ev.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/**
 * On-screen controls for phones and tablets (landscape, like Spidi Race): a steering pad on the left
 * (drag sideways) or tilt steering, big buttons for tuck, brake and jump on the right, small buttons
 * for camera and pause. Several fingers at once (pointer events per finger).
 */
export class TouchControls {
  readonly state = { steer: 0, tuck: 0, brake: 0, push: false };
  /** a tap of the jump button since the last simulation tick (short taps must not get lost) */
  pushTapped = false;
  private root: HTMLDivElement;
  private pressed = new Set<TouchAction>();
  private steerId: number | null = null;
  private steerX0 = 0;
  private knob: HTMLElement;
  private onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta === null) return;
    const angle = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 90;
    this.state.steer = tiltSteer(e.beta, angle);
    this.knob.style.transform = `translateX(${this.state.steer * 60}px)`;
  };

  constructor(
    parent: HTMLElement,
    readonly mode: TouchSteer,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    setHtml(this.root, html`
      <div class="touch-steer ${mode === 'tilt' ? 'tilt' : ''}" data-t="steer"><div class="touch-track"></div><div class="touch-knob" data-t="knob"></div>
        ${mode === 'tilt' ? html`<div class="touch-tilt-hint">Gerät neigen zum Lenken</div>` : ''}</div>
      <div class="touch-right">
        <button class="touch-btn jump" data-t="push">SPRUNG<small>abstossen</small></button>
        <button class="touch-btn brake" data-t="brake">BREMSE</button>
        <button class="touch-btn tuck" data-t="tuck">HOCKE</button>
      </div>
      <div class="touch-top">
        <button class="touch-mini" data-t="camera">📷</button>
        <button class="touch-mini" data-t="pause">⏸</button>
      </div>
      <div class="touch-rotate">Bitte das Gerät quer halten 🔄</div>`);
    parent.appendChild(this.root);
    const q = (k: string) => this.root.querySelector<HTMLElement>(`[data-t="${k}"]`)!;
    this.knob = q('knob');

    if (mode === 'tilt') window.addEventListener('deviceorientation', this.onTilt);
    else {
      // steering: the finger's sideways offset from where it touched down
      const pad = q('steer');
      pad.addEventListener('pointerdown', (e) => {
        if (this.steerId !== null) return;
        this.steerId = e.pointerId;
        this.steerX0 = e.clientX;
        pad.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      pad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.steerId) return;
        const range = Math.max(50, window.innerWidth * 0.08);
        this.state.steer = Math.max(-1, Math.min(1, (e.clientX - this.steerX0) / range));
        this.knob.style.transform = `translateX(${this.state.steer * 60}px)`;
      });
      const release = (e: PointerEvent) => {
        if (e.pointerId !== this.steerId) return;
        this.steerId = null;
        this.state.steer = 0;
        this.knob.style.transform = '';
      };
      pad.addEventListener('pointerup', release);
      pad.addEventListener('pointercancel', release);
    }

    // held buttons
    const hold = (key: string, on: (down: boolean) => void) => {
      const el = q(key);
      const set = (down: boolean) => {
        on(down);
        el.classList.toggle('on', down);
      };
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
        set(true);
      });
      el.addEventListener('pointerup', () => set(false));
      el.addEventListener('pointercancel', () => set(false));
    };
    hold('tuck', (d) => (this.state.tuck = d ? 1 : 0));
    hold('brake', (d) => (this.state.brake = d ? 1 : 0));
    hold('push', (d) => {
      this.state.push = d;
      if (d) this.pushTapped = true;
    });
    for (const a of ['camera', 'pause'] as TouchAction[]) {
      q(a).addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.pressed.add(a);
      });
    }
    // no context menu, no text selection on long presses
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.classList.add('touch-on');
  }

  /** True once per tap of the button. */
  consume(a: TouchAction) {
    return this.pressed.delete(a);
  }

  dispose() {
    window.removeEventListener('deviceorientation', this.onTilt);
    document.body.classList.remove('touch-on');
    this.root.remove();
  }
}
