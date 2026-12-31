import { DT, raceMs, speedOf, START_S, tuningFor, TUNING_SLIDERS, type Tuning } from '@spidi-ski/shared';
import type { Game } from '../game';
import { FLAKES } from '../render/snowfall';
import { html, setHtml } from './html';

/**
 * Debug overlay (`?debug=1`, concept 10): FPS, state of skier 1, tuning sliders that change the running
 * simulation live, racing line, jumps along the piste. Every new mechanic gets an entry here.
 */
export class DebugOverlay {
  private root: HTMLDivElement;
  private stats!: HTMLElement;
  private frames = 0;
  private elapsed = 0;
  private fps = 0;
  private line = false;

  constructor(
    parent: HTMLElement,
    private game: Game,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'debug';
    parent.appendChild(this.root);
    this.renderPanel();
  }

  private map = false;

  private renderPanel() {
    const t = this.game.sim.tuning;
    // the server rides with the standard values: no sliders and no teleport in a network race
    const net = !!this.game.opts.net;
    setHtml(this.root, html`
      <div class="debug-head">Debug</div>
      <pre class="debug-stats" data-d="stats"></pre>
      <label class="debug-check"><input type="checkbox" data-d="line" ${this.line ? html`checked` : ''} /> Ideallinie (durch die Tore)</label>
      ${this.game.opts.track.geo ? html`<label class="debug-check"><input type="checkbox" data-d="map" ${this.map ? html`checked` : ''} /> Linie aus OpenStreetMap</label>` : ''}
      ${net ? '' : html`<div><button data-d="start">Zum Start</button><button data-d="mid">Zur Mitte</button><button data-d="end">Vor das Ziel</button>${this.game.sim.track.jumps.length ? html`<button data-d="kicker">Vor die Schanze</button>` : ''}${this.game.opts.track.park ? '' : html`<button data-d="award">Siegerehrung</button>`}</div>
      <details open>
        <summary>Fahrgefühl (tuning.ts)</summary>
        ${TUNING_SLIDERS.map((s) => html`
          <label class="debug-slider"><span>${s.label}</span>
            <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${t[s.key]}" data-k="${s.key}" />
            <b data-v="${s.key}">${t[s.key]}</b></label>`)}
        <button data-d="reset">Standardwerte</button>
        <button data-d="copy">Als JSON kopieren</button>
      </details>`}`);
    this.stats = this.root.querySelector<HTMLElement>('[data-d="stats"]')!;
    // keys typed on the panel must not steer
    this.root.onkeydown = (e) => e.stopPropagation();
    this.root.querySelector<HTMLInputElement>('[data-d="line"]')!.addEventListener('change', (e) => {
      this.line = (e.target as HTMLInputElement).checked;
      this.game.view.showRacingLine(this.line);
    });
    this.root.querySelector<HTMLInputElement>('[data-d="map"]')?.addEventListener('change', (e) => {
      this.map = (e.target as HTMLInputElement).checked;
      this.game.view.showMapLine(this.map);
    });
    if (net) return;
    const on = (d: string, fn: () => void) => this.root.querySelector(`[data-d="${d}"]`)!.addEventListener('click', fn);
    const len = this.game.sim.track.length;
    on('start', () => this.game.teleport(START_S));
    on('mid', () => this.game.teleport(len / 2));
    on('end', () => this.game.teleport(len - 120));
    const jump = this.game.sim.track.jumps[0];
    if (jump) on('kicker', () => this.game.teleport(jump.start - 60));
    if (!this.game.opts.track.park) on('award', () => this.award());
    this.root.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((el) => {
      el.addEventListener('input', () => {
        const key = el.dataset.k as keyof Tuning;
        this.game.sim.tuning[key] = Number(el.value);
        this.root.querySelector(`[data-v="${key}"]`)!.textContent = el.value;
      });
    });
    on('reset', () => {
      Object.assign(this.game.sim.tuning, tuningFor(this.game.opts.track, this.game.opts.discipline));
      this.renderPanel();
    });
    on('copy', () => navigator.clipboard?.writeText(JSON.stringify(this.game.sim.tuning, null, 2)).catch(() => {}));
  }

  /** The film after the race with everybody who plays, without having to win first; then the race goes on. */
  private award() {
    const people = this.game.players.slice(0, 3).map(({ setup }, i) => ({ name: setup.name, look: setup.look, number: i + 1 }));
    this.game.celebrate({ title: this.game.opts.track.name, text: `${people[0].name} gewinnt!`, medal: 3, people }, () => {});
  }

  /** How many animals live here and how far the nearest one is. */
  private wild(p: { x: number; z: number }) {
    const list = this.game.view.wildlife?.animals ?? [];
    return list.length ? `${list.length}  nächstes ${Math.min(...list.map((a) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z))).toFixed(0)} m` : '–';
  }

  frame(dt: number) {
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 0.25) return;
    this.fps = Math.round(this.frames / this.elapsed);
    this.frames = 0;
    this.elapsed = 0;
    const sim = this.game.sim;
    const sk = sim.skiers[0];
    const r = sim.racers[0];
    const n = sim.track.normalAt(sk.pos.x, sk.pos.z, sk.hint);
    const gate = sim.course.gates[r.nextGate];
    const f = (v: number, d = 2) => v.toFixed(d).padStart(7);
    this.stats.textContent = [
      `FPS     ${this.fps}   Tick ${sim.tick}   Auflösung ${Math.round(this.game.renderScale.scale * 100)} %`,
      `Zustand ${sk.grounded ? 'Boden' : `Luft (${sk.airTicks})`}${sk.onPiste ? '' : '  Tiefschnee'}`,
      `Tempo   ${(speedOf(sk) * 3.6).toFixed(1)} km/h`,
      `Hang    ${((Math.acos(n.y) * 180) / Math.PI).toFixed(1)}°`,
      `Piste   s ${f(sk.s, 1)} / ${sim.track.length.toFixed(0)} m  d ${f(sk.d, 1)}`,
      `Hocke ${f(sk.tuck)}  Bremse ${f(sk.brake)}  Stöcke ${sk.tuck > sim.tuning.pushTuckMax ? 'Hocke' : speedOf(sk) * 3.6 < sim.tuning.pushMaxSpeed ? 'ja' : 'zu schnell'}`,
      `Rutsch ${f(sk.slip)}  Neigung ${f(sk.lean)}`,
      `Landung ${sk.lastImpact.toFixed(1)} m/s`,
      `Sturz   ${sk.crashTicks ? `${sk.crashTicks} Ticks` : '–'}  Pre-Jump ${sk.jumpBuffer ? 'bereit' : '–'}`,
      `Start   ${sk.startWindow ? `Fenster ${sk.startWindow} Ticks` : '–'}${sim.startedEarly(0) ? '  zu früh' : ''}`,
      `Sprung  ${sk.jumpFrom ? 'läuft' : '–'}  letzter ${sk.jumpM.toFixed(1)} m  weitester ${r.bestJump.toFixed(1)} m`,
      `Netz-/Torsturz ab ${sim.tuning.netCrashSpeed} m/s / ${sim.tuning.poleHit} m`,
      `Kontakt ${sim.hits[0].length}${sim.hits[0].length ? `  letzter ${this.lastHit()}` : ''}  Sturz ab ${sim.tuning.bumpCrashSpeed} m/s${sk.graceTicks ? `  geschützt ${sk.graceTicks} Ticks` : ''}`,
      `Gegner  ${this.game.botCount ? `${this.game.botCount} × ${this.game.opts.bots?.level}  Tempo ${sim.skiers.slice(this.game.players.length).map((b) => (speedOf(b) * 3.6).toFixed(0)).join(' / ')} km/h` : '–'}`,
      `Rennen  ${(raceMs(r, sim.tick, DT) / 1000).toFixed(2)} s  Tor ${r.nextGate}/${sim.course.gates.length}  verpasst ${r.missed}  Stürze ${r.crashes}${sim.opts.maxCrashes ? `/${sim.opts.maxCrashes}` : ''}${r.dnf ? '  DNF' : ''}${sim.hurt(0) ? '  Rettung' : ''}`,
      `Nächstes Tor  ${gate ? `s ${gate.s.toFixed(0)} m  d ${gate.d.toFixed(1)} m  breit ${gate.width.toFixed(1)} m  noch ${(gate.s - sk.s).toFixed(0)} m` : '–'}`,
      `Quer    ${(Math.atan(-sim.track.bankSlope[Math.min(sim.track.n - 1, Math.round(sk.s))]) * 180 / Math.PI).toFixed(1)}° (+ = fällt nach rechts)`,
      `Windsch. ${f(sk.draft)}  Hilfe ${this.game.players[0].setup.help ? 'an' : 'aus'}`,
      ...this.parkLines(),
      ...this.netLines(),
      `Limit   ${sim.dnfTick < Infinity ? `${((sim.dnfTick - sim.tick) * DT).toFixed(0)} s` : '–'}`,
      `Wetter  ${this.game.opts.conditions.weather} / ${this.game.opts.conditions.light}  Dunst ${this.game.view.air.haze}  Flocken ${this.game.view.air.flakes ? FLAKES : 0}`,
      `Tiere   ${this.wild(sk.pos)}`,
      `Fans    ${this.game.view.fans ? `Stimmung ${f(this.game.view.fans.mood)}` : '–'}`,
      `Effekte Schnee ${this.game.snow.live}  Spur ${this.game.players[0].rider.trail.points} Punkte`,
      `Pos ${f(sk.pos.x, 1)} ${f(sk.pos.y, 1)} ${f(sk.pos.z, 1)}`,
    ].join('\n');
  }

  private parkLines() {
    const k = this.game.sim.skiers[0].trick;
    if (!k) return [];
    const deg = (a: number) => `${((a * 180) / Math.PI).toFixed(0)}°`;
    return [
      `Trick   Drehung ${deg(k.spin)}  Salto ${deg(k.flip)}  Luft ${k.air}  Grab ${k.grab}${k.fakie ? '  rückwärts' : ''}`,
      `Rail    ${k.rail < 0 ? '–' : `${k.rail + 1}  ${k.railM.toFixed(1)} m, quer ${k.railCross.toFixed(1)} m`}  Punkte ${k.score}`,
      ...(this.game.others.length ? [`Punkte der anderen  ${this.game.others.map((o) => o.points).join(' / ')}`] : []),
    ];
  }

  private lastHit() {
    const [, vx, vz, , , , fall] = this.game.sim.hits[0].at(-1)!;
    return `${(Math.hypot(vx, vz) / 100).toFixed(1)} m/s${fall ? ' (Sturz)' : ''}`;
  }

  private netLines() {
    const net = this.game.opts.net;
    if (!net) return [];
    const delay = [...net.remotes.values()].map((r) => `${Math.round((r.delay * 1000) / 60)}`).join(' / ');
    return [`Netz    Ping ${net.net.clock.rtt.toFixed(0)} ms  Uhr ${net.net.clock.offset.toFixed(0)} ms  Korrekturen ${net.fixes}`, `Andere  ${delay || '–'} ms verzögert`];
  }

  dispose() {
    this.game.view.showRacingLine(false);
    this.root.remove();
  }
}
