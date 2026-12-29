import { roundJump } from '@spidi-ski/shared';
import { html, setHtml } from './html';
import type { MapDot, Minimap } from './minimap';

const SPEEDLINES_FROM = 75;
const SPEEDLINES_FULL = 125;

/** HUD of one viewport (concept 7.4: HTML overlay per field, absolutely positioned). */
export class Hud {
  readonly root: HTMLDivElement;
  private speed: HTMLElement;
  private time: HTMLElement;
  private bar: HTMLElement;
  private msg: HTMLElement;
  private msgUntil = 0;
  private count: HTMLElement;
  private split: HTMLElement;
  private splitUntil = 0;
  private gates: HTMLElement;
  private place: HTMLElement;
  private lastCount = '';
  private lastPlace = '';

  /** `player`: name and suit colour, shown in splitscreen so everybody finds his field */
  constructor(parent: HTMLElement, trackName: string, hint: string, player?: { name: string; color: string }) {
    this.root = document.createElement('div');
    this.root.className = 'hud ski-hud';
    setHtml(this.root, html`
      <div class="hud-vignette"></div>
      <div class="hud-speedlines" data-h="lines"></div>
      <div class="hud-tl">
        ${player ? html`<div class="hud-player" style="--c:${player.color}"><i></i>${player.name}</div>` : ''}
        <div class="hud-track">${trackName}</div>
        <div class="hud-time" data-h="time">0:00.0</div>
        <div class="hud-split" data-h="split"></div>
        <div class="hud-gates" data-h="gates"></div>
        <div class="hud-falls" data-h="falls"></div>
      </div>
      <div class="hud-limit" data-h="limit"></div>
      <div class="hud-gate" data-h="gate"><i></i><span></span></div>
      <div class="hud-draft" data-h="draft">Windschatten</div>
      <div class="hud-count" data-h="count"></div>
      <div class="hud-progress"><div data-h="bar"></div></div>
      <div class="hud-section" data-h="section"></div>
      <div class="hud-place" data-h="place"></div>
      <div class="hud-br"><span data-h="speed">0</span><small>km/h</small></div>
      <div class="hud-jump" data-h="jump"></div>
      <div class="hud-msg" data-h="msg"></div>
      <div class="hud-hint">${hint}</div>`);
    parent.appendChild(this.root);
    const q = (k: string) => this.root.querySelector<HTMLElement>(`[data-h="${k}"]`)!;
    this.speed = q('speed');
    this.time = q('time');
    this.bar = q('bar');
    this.msg = q('msg');
    this.count = q('count');
    this.split = q('split');
    this.gates = q('gates');
    this.place = q('place');
    this.lines = q('lines');
    this.limit = q('limit');
    this.gate = q('gate');
    this.draft = q('draft');
    this.jump = q('jump');
  }

  private jump: HTMLElement;
  private jumpUntil = 0;
  private lines: HTMLElement;
  private draft: HTMLElement;
  private limit: HTMLElement;
  private gate: HTMLElement;
  private lastGate = '';

  /** Arrow to the next gate: `angle` from the view direction (rad, positive = right), distance in m. null: hidden. */
  setNextGate(angle: number | null, dist = 0) {
    // steps of 5 m and 5 degrees: calm to read and few changes of the page
    const deg = angle === null ? 0 : Math.round((angle * 180) / Math.PI / 5) * 5;
    const text = angle === null ? '' : `${Math.max(5, Math.round(dist / 5) * 5)} m`;
    const key = `${deg}|${text}`;
    if (key === this.lastGate) return;
    this.lastGate = key;
    this.gate.classList.toggle('show', angle !== null);
    (this.gate.firstElementChild as HTMLElement).style.transform = `rotate(${deg}deg)`;
    this.gate.lastElementChild!.textContent = text;
  }

  /** Label while riding in a slipstream. */
  setDraft(on: boolean) {
    this.draft.classList.toggle('show', on);
  }

  private map: Minimap | null = null;

  /** Map at the top right; the placing moves below it. */
  setMap(map: Minimap) {
    this.map = map;
    this.root.appendChild(map.canvas);
  }

  drawMap(dots: readonly MapDot[]) {
    this.map?.draw(dots);
  }

  private sections: { at: number; name: string }[] = [];
  private section = '';

  /** Names of the parts of the piste under the progress bar; `at` as a fraction of the way to the finish. */
  setSections(list: { at: number; name: string }[]) {
    this.sections = list;
    this.root.classList.toggle('sections', list.length > 0);
    for (const x of list.slice(1)) {
      const tick = document.createElement('i');
      tick.style.left = `${x.at * 100}%`;
      this.bar.parentElement!.appendChild(tick);
    }
  }

  private showSection(progress: number) {
    const name = sectionAt(this.sections, progress);
    if (name === this.section) return;
    this.section = name;
    const el = this.root.querySelector<HTMLElement>('[data-h="section"]')!;
    el.textContent = name;
    // restart the animation for every new name
    el.classList.remove('show');
    void el.offsetWidth;
    if (name) el.classList.add('show');
  }

  /** Hidden while the player only watches. */
  show(on: boolean) {
    this.root.style.display = on ? '' : 'none';
  }

  /** Falls so far, when only a few are allowed. */
  setFalls(n: number, max: number) {
    const el = this.root.querySelector<HTMLElement>('[data-h="falls"]')!, text = n ? `Stürze ${n}/${max}` : '';
    if (el.textContent !== text) el.textContent = text;
  }

  private lastLimit = '';
  private lastLines = -1;

  /** Time limit of the race (s): shown for the last minute. */
  setTimeLeft(s: number) {
    const text = s <= 60 ? `Noch ${Math.max(0, Math.ceil(s))} s` : '';
    if (text === this.lastLimit) return;
    this.lastLimit = text;
    this.limit.textContent = text;
  }

  /** Live placing in splitscreen ("2. / 4"), empty for a single player. */
  setPlace(place: number, of: number) {
    const text = of > 1 ? `${place}.` : '';
    if (text === this.lastPlace) return;
    this.lastPlace = text;
    setHtml(this.place, of > 1 ? html`${text}<small>/ ${of}</small>` : html``);
  }

  /** Position and size of the viewport in fractions of the window. */
  placeAt(rect: [number, number, number, number]) {
    const [x, y, w, h] = rect;
    Object.assign(this.root.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
    this.root.classList.toggle('compact', w < 1 || h < 1);
  }

  update(kmh: number, time: string, progress: number, now: number) {
    this.speed.textContent = String(Math.round(kmh));
    // speed lines from SPEEDLINES_FROM km/h on (concept 9), full at SPEEDLINES_FULL
    const lines = Math.round(Math.min(1, Math.max(0, (kmh - SPEEDLINES_FROM) / (SPEEDLINES_FULL - SPEEDLINES_FROM))) * 20) / 20;
    if (lines !== this.lastLines) {
      this.lastLines = lines;
      this.lines.style.opacity = String(lines * 0.55);
    }
    this.time.textContent = time;
    this.bar.style.width = `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`;
    if (this.sections.length) this.showSection(progress);
    if (this.msgUntil && now > this.msgUntil) {
      this.msg.classList.remove('show');
      this.msgUntil = 0;
    }
    if (this.jumpUntil && now > this.jumpUntil) {
      this.jump.classList.remove('show');
      this.jumpUntil = 0;
    }
    if (this.splitUntil && now > this.splitUntil) {
      this.split.classList.remove('show');
      this.splitUntil = 0;
    }
  }

  /** Countdown: '3', '2', '1', 'LOS!' or '' (hidden). */
  countdown(text: string) {
    if (text === this.lastCount) return;
    this.lastCount = text;
    this.count.textContent = text;
    // restart the pop animation for every new number
    this.count.classList.remove('show');
    if (text) {
      void this.count.offsetWidth;
      this.count.classList.add('show');
    }
  }

  /** Length of a landed jump, big for a moment. */
  showJump(m: number, best: boolean, now: number) {
    setHtml(this.jump, html`${formatJump(m)}<small>${best ? 'Weitester Sprung' : 'Sprungweite'}</small>`);
    this.jump.classList.add('show');
    this.jumpUntil = now + 2500;
  }

  /** A scored trick of the fun park. */
  showTrick(points: string, name: string, now: number) {
    setHtml(this.jump, html`+${points}<small>${name}</small>`);
    this.jump.classList.add('show');
    this.jumpUntil = now + 2000;
  }

  /** Split time with the difference to the best run (green = faster). */
  showSplit(time: string, diff: string | null, faster: boolean, now: number) {
    this.split.textContent = diff ? `${time}  ${diff}` : time;
    this.split.classList.toggle('faster', !!diff && faster);
    this.split.classList.toggle('slower', !!diff && !faster);
    this.split.classList.add('show');
    this.splitUntil = now + 4000;
  }

  /** Gates passed / all, and missed ones (penalty). */
  setGates(done: number, all: number, missed: number) {
    this.gates.textContent = all ? `Tore ${done}/${all}${missed ? ` · ${missed} verpasst` : ''}` : '';
    this.gates.classList.toggle('missed', missed > 0);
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

/** Name of the part of the piste at this progress (0..1), '' = none. */
export const sectionAt = (list: readonly { at: number; name: string }[], progress: number) => [...list].reverse().find((x) => x.at <= progress)?.name ?? '';

/** "43.5 m" */
export const formatJump = (m: number) => `${roundJump(m).toFixed(1)} m`;

/** 1:02.3 (tenths while running), with `hundredths` 1:02.34 (results). */
export function formatTime(s: number, hundredths = false) {
  const digits = hundredths ? 2 : 1;
  const f = 10 ** digits;
  // floor, so a displayed time never runs ahead of the real one
  const total = Math.floor(s * f + 1e-6) / f;
  const m = Math.floor(total / 60);
  const rest = total - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(digits)}`;
}
