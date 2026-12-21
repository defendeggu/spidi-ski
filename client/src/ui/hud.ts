import { html, setHtml } from './html';

/** HUD of one viewport (concept 7.4: HTML overlay per field, absolutely positioned). */
export class Hud {
  readonly root: HTMLDivElement;
  private speed: HTMLElement;
  private time: HTMLElement;
  private bar: HTMLElement;
  private msg: HTMLElement;
  private msgUntil = 0;

  constructor(parent: HTMLElement, trackName: string, hint: string) {
    this.root = document.createElement('div');
    this.root.className = 'hud ski-hud';
    setHtml(this.root, html`
      <div class="hud-tl">
        <div class="hud-track">${trackName}</div>
        <div class="hud-time" data-h="time">0:00.0</div>
      </div>
      <div class="hud-progress"><div data-h="bar"></div></div>
      <div class="hud-br"><span data-h="speed">0</span><small>km/h</small></div>
      <div class="hud-msg" data-h="msg"></div>
      <div class="hud-hint">${hint}</div>`);
    parent.appendChild(this.root);
    const q = (k: string) => this.root.querySelector<HTMLElement>(`[data-h="${k}"]`)!;
    this.speed = q('speed');
    this.time = q('time');
    this.bar = q('bar');
    this.msg = q('msg');
  }

  /** Position and size of the viewport in fractions of the window. */
  place(rect: [number, number, number, number]) {
    const [x, y, w, h] = rect;
    Object.assign(this.root.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
    this.root.classList.toggle('compact', w < 1 || h < 1);
  }

  update(kmh: number, time: string, progress: number, now: number) {
    this.speed.textContent = String(Math.round(kmh));
    this.time.textContent = time;
    this.bar.style.width = `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`;
    if (this.msgUntil && now > this.msgUntil) {
      this.msg.classList.remove('show');
      this.msgUntil = 0;
    }
  }

  message(text: string, now: number, seconds = 2) {
    this.msg.textContent = text;
    this.msg.classList.add('show');
    this.msgUntil = seconds > 0 ? now + seconds * 1000 : 0;
  }

  dispose() {
    this.root.remove();
  }
}

export function formatTime(s: number) {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}
