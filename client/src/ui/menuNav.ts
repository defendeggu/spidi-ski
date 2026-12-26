import { audio } from '../audio/audio';
import { gamepads, input } from '../input/input';
import { readPad } from '../input/padMapping';

/**
 * Menus with the gamepad (and arrow keys): the d-pad or left stick moves the focus to the nearest
 * button in that direction, ✕ / A presses it, ○ / B goes back (the button with data-a="back").
 * Every connected pad may navigate. Inactive while a game runs.
 */

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]';

type Dir = 'up' | 'down' | 'left' | 'right';

function candidates(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null && el.getClientRects().length > 0);
}

/** Nearest element in a direction: distance along the direction plus a penalty for sideways offset. */
export function pickNext(from: DOMRect, dir: Dir, rects: { el: HTMLElement; r: DOMRect }[]): HTMLElement | null {
  const cx = from.left + from.width / 2, cy = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const { el, r } of rects) {
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const dx = x - cx, dy = y - cy;
    const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    const side = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    if (along <= 4) continue;
    const score = along + side * 2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

export class MenuNav {
  private raf = 0;
  /** per pad: direction held and time of the next repeat */
  private held = new Map<number, { dir: Dir | null; next: number; ok: boolean; back: boolean }>();
  /** last focus target, restored when a screen is re-rendered with the same buttons */
  private lastKey = '';
  /** screen the remembered focus belongs to: another screen starts at its own first button */
  private lastScreen = '';
  private screen = '';

  constructor(
    private root: HTMLElement,
    private active: () => boolean,
  ) {
    let was = false;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const on = this.active();
      // buttons still held from the lobby or the game must not press the first menu button
      if (on && !was) this.syncHeld();
      was = on;
      if (on) this.poll(now);
    };
    this.raf = requestAnimationFrame(loop);
    window.addEventListener('keydown', (e) => {
      if (!this.active()) return;
      const dir: Dir | null = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, Dir>)[e.code] ?? null;
      const el = document.activeElement;
      // text fields and sliders keep left / right, selects keep all arrows
      const ownsSideways = el instanceof HTMLInputElement && ['text', 'password', 'range'].includes(el.type);
      if (dir && !(el instanceof HTMLSelectElement) && !(ownsSideways && (dir === 'left' || dir === 'right'))) {
        e.preventDefault();
        this.move(dir);
      } else if (e.code === 'Escape' && !e.repeat) {
        this.back();
      }
    });
    document.addEventListener('focusin', (e) => {
      const el = e.target as HTMLElement;
      if (this.root.contains(el)) {
        this.lastKey = keyOf(el);
        this.lastScreen = this.screen;
      }
    });
  }

  /** Called after a screen was rendered: focus the remembered button or the first one. */
  focusFirst(screen = this.screen) {
    this.screen = screen;
    const list = candidates(this.root);
    const again = screen === this.lastScreen ? list.find((el) => keyOf(el) === this.lastKey) : undefined;
    const auto = this.root.querySelector<HTMLElement>('[autofocus]');
    (again ?? auto ?? list[0])?.focus({ preventScroll: false });
  }

  private syncHeld() {
    gamepads().forEach((pad, i) => {
      if (!pad) return;
      const s = readPad(pad, 0.5);
      const st = this.held.get(i) ?? { dir: null, next: 0, ok: false, back: false };
      st.ok = s.push;
      st.back = s.back;
      this.held.set(i, st);
    });
  }

  private poll(now: number) {
    const pads = gamepads();
    pads.forEach((pad, i) => {
      if (!pad) return;
      const s = readPad(pad, 0.5);
      const dir: Dir | null =
        s.dpadY > 0 || s.moveY > 0.5 ? 'up' : s.dpadY < 0 || s.moveY < -0.5 ? 'down' : s.dpadX < 0 || s.moveX < -0.5 ? 'left' : s.dpadX > 0 || s.moveX > 0.5 ? 'right' : null;
      const st = this.held.get(i) ?? { dir: null, next: 0, ok: false, back: false };
      if (dir && (dir !== st.dir || now >= st.next)) {
        this.move(dir);
        st.next = now + (dir !== st.dir ? 380 : 140);
      }
      st.dir = dir;
      if (s.push && !st.ok) this.press();
      if (s.back && !st.back) this.back();
      st.ok = s.push;
      st.back = s.back;
      this.held.set(i, st);
    });
  }

  private move(dir: Dir) {
    const cur = document.activeElement as HTMLElement | null;
    const list = candidates(this.root);
    if (!list.length) return;
    if (!cur || !this.root.contains(cur)) {
      list[0].focus();
      return;
    }
    // a range slider and a select change their value with left / right
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (dir === 'left' || dir === 'right')) {
      dir === 'left' ? cur.stepDown() : cur.stepUp();
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      cur.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const next = pickNext(cur.getBoundingClientRect(), dir, list.filter((el) => el !== cur).map((el) => ({ el, r: el.getBoundingClientRect() })));
    if (next) {
      next.focus();
      audio.menuMove();
    }
  }

  private press() {
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !this.root.contains(cur)) {
      this.focusFirst();
      return;
    }
    audio.unlock();
    audio.menuOk();
    if (cur instanceof HTMLInputElement && cur.type === 'checkbox') cur.click();
    else if (cur instanceof HTMLInputElement) cur.focus();
    else cur.click();
  }

  private back() {
    const b = this.root.querySelector<HTMLElement>('[data-a="back"], [data-a="resume"]');
    if (b) {
      input.clearPressed();
      b.click();
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }
}

function keyOf(el: HTMLElement) {
  return `${el.dataset.a ?? el.tagName}:${el.dataset.id ?? ''}:${el.dataset.k ?? ''}`;
}
