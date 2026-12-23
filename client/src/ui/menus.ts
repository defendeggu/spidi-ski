import { buildTrack, DISCIPLINE_NAMES, medalTimes, TRACKS, type Discipline, type Medal, type TrackDef } from '@spidi-ski/shared';
import type { RunResult } from '../game';
import { cssColor } from '../render/skierModel';
import { padKindAt } from '../input/input';
import { requestTilt } from '../input/touch';
import { audio } from '../audio/audio';
import type { App } from './app';
import { bestTime, formatDiff, type BestTime } from './bestTimes';
import { html } from './html';
import { formatTime } from './hud';
import type { Award } from './players';
import type { GhostMode, GraphicsLevel } from './prefs';

export type Mode = 'training' | 'race';
/** what the piste choice is for */
export type PickMode = Mode | 'cup';

const GRAPHICS: { id: GraphicsLevel; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'Hoch' },
  { id: 'medium', label: 'Mittel' },
  { id: 'low', label: 'Niedrig' },
];

export function showMain(app: App) {
  app.backdrop.show();
  app.setScreen('main', html`
    <div class="menu main">
      <h1 class="logo">SPIDI<span>SKI</span></h1>
      <div class="tagline">Abfahrt, Carving, Sprünge – bis zu 4 auf der Couch, bis zu 8 im Netz</div>
      <button class="big" data-a="race" autofocus>Rennen</button>
      <button class="big" data-a="cup">Weltcup</button>
      <button class="big" data-a="network">Netzwerk</button>
      <button class="big" data-a="training">Training</button>
      <div class="toggle main-more"><button data-a="board">Rangliste</button><button data-a="profiles">Profile</button><button data-a="controls">Steuerung</button><button data-a="credits">Credits</button></div>
      ${graphicsToggle(app)}
      ${soundToggle(app)}
      ${app.debug ? html`<div class="notice">Debug-Modus aktiv</div>` : ''}
    </div>
    <div class="version">v${__APP_VERSION__}</div>`);
  bindMain(app, { race: () => app.showLobby('race'), training: () => app.showLobby('training'), network: () => app.showLobby('network'), cup: () => app.showLobby('cup'), board: () => app.showBoard(), profiles: () => app.showProfiles() });
}

export function graphicsToggle(app: App) {
  return html`<div class="toggle graphics" title="Hoch: Kantenglättung, feinere Schatten · Mittel: Laptop mit 4 Spielern · Niedrig: ohne Schatten, für Handys">
    <span>Grafik</span>
    ${GRAPHICS.map((g) => html`<button class="${app.prefs.graphics === g.id ? 'sel' : ''}" data-a="gfx" data-id="${g.id}">${g.label}</button>`)}
  </div>`;
}

const VOLUMES = [
  { v: 0, label: 'Aus' },
  { v: 0.25, label: 'Leise' },
  { v: 0.6, label: 'Normal' },
  { v: 1, label: 'Laut' },
];

/** Volume buttons (main menu and pause); `bindSound` makes them work without redrawing the screen. */
export function soundToggle(app: App) {
  return html`<div class="toggle graphics" title="Taste M: Ton aus / an">
    <span>Ton</span>
    ${VOLUMES.map((x) => html`<button class="${app.prefs.volume === x.v ? 'sel' : ''}" data-a="vol" data-v="${x.v}">${x.label}</button>`)}
  </div>`;
}

export function setVolume(app: App, v: number) {
  app.prefs.volume = v;
  app.savePrefs();
  audio.setVolume(v);
  app.ui.querySelectorAll<HTMLElement>('[data-a="vol"]').forEach((b) => b.classList.toggle('sel', Number(b.dataset.v) === v));
}

export const bindSound = (app: App) => ({
  vol: (el: HTMLElement) => {
    setVolume(app, Number(el.dataset.v));
    audio.menuOk();
  },
});

export function bindMain(app: App, more: Record<string, (el: HTMLElement) => void>) {
  app.bind({
    ...bindSound(app),
    ...more,
    controls: () => app.showControls(),
    credits: () => app.showCredits(),
    gfx: (el) => {
      const g = GRAPHICS.find((x) => x.id === el.dataset.id)?.id ?? 'auto';
      if (g === app.prefs.graphics) return;
      app.prefs.graphics = g;
      app.savePrefs();
      // antialiasing can only be set when the renderer is created
      location.reload();
    },
  });
}

const GHOSTS: { id: GhostMode; label: string }[] = [
  { id: 'off', label: 'aus' },
  { id: 'own', label: 'eigene Bestzeit' },
  { id: 'best', label: 'Rangliste Platz 1' },
];

/** Buttons for the discipline; `data-a="disc"`. */
export const disciplineToggle = (list: readonly Discipline[], chosen: Discipline) =>
  html`<div class="toggle"><span>Disziplin:</span>${list.map((d) => html`<button class="${d === chosen ? 'sel' : ''}" data-a="disc" data-id="${d}">${DISCIPLINE_NAMES[d]}</button>`)}</div>`;

const HINTS: Record<PickMode, string> = {
  race: 'Countdown, Tore (verpasst = +3 s) und Zwischenzeiten. Gute Zeiten kommen in die Rangliste des Servers.',
  training: 'Freie Fahrt zum Üben: Tore und Zeit laufen mit, ohne Countdown und ohne Wertung.',
  cup: 'Alle Pisten nacheinander. Punkte wie im Weltcup: 100, 80, 60, 50 …',
};

/** Choice of discipline and piste (concept 4.2). With `autostart` (from `?track=` / `?race=`) the piste starts at once. */
export function showTracks(app: App, mode: PickMode, autostart?: string) {
  const pick = TRACKS.find((t) => t.id === autostart);
  if (pick && mode !== 'cup') {
    app.startGame(pick, mode);
    return;
  }
  const { discipline, ghost } = app.prefs;
  const race = mode === 'race';
  app.backdrop.show();
  app.setScreen('tracks', html`
    <div class="menu panel wide">
      <h2>${{ race: 'Rennen · Piste wählen', training: 'Training · Piste wählen', cup: 'Weltcup' }[mode]}</h2>
      <p class="hint">${HINTS[mode]}</p>
      ${disciplineToggle(Object.keys(DISCIPLINE_NAMES) as Discipline[], discipline)}
      ${race && app.seats.count <= 1 ? html`<div class="toggle"><span>Ghost:</span>${GHOSTS.map((g) => html`<button class="${g.id === ghost ? 'sel' : ''}" data-a="ghost" data-id="${g.id}">${g.label}</button>`)}</div>` : ''}
      ${mode === 'cup' ? html`<p>${TRACKS.map((t, i) => `${i + 1}. ${t.name}`).join(' · ')}</p>` : html`<div class="tracks">
        ${TRACKS.map((t, i) => {
          const tr = buildTrack(t);
          const drop = tr.cy[0] - tr.cy[tr.n - 1];
          const best = race ? bestTime(t.id, discipline) : null;
          const gold = race ? medalTimes(t, discipline) : null;
          return html`<button class="track-pick" data-a="play" data-id="${t.id}" ${i === 0 ? html`autofocus` : ''}>
            <b>${t.name}</b><span>${t.description ?? ''}</span>
            <small>${Math.round(tr.length)} m · ${Math.round(drop)} m Höhendifferenz</small>
            ${gold ? html`<small>🥇 ${formatTime(gold[3] / 1000)} · 🥈 ${formatTime(gold[2] / 1000)} · 🥉 ${formatTime(gold[1] / 1000)}</small>` : ''}
            ${best ? html`<small class="best">Bestzeit ${formatTime(best.ms / 1000, true)} · ${best.name}</small>` : ''}
          </button>`;
        })}
      </div>`}
      <div class="row"><button data-a="back">Zurück</button>
        ${mode === 'cup' ? html`<button class="go" data-a="cup" autofocus>Weltcup starten ▶</button>` : html`<span class="hint">${app.seats.count > 1 ? `${app.seats.count} Spieler · Splitscreen` : '1 Spieler'}</span>`}</div>
    </div>`);
  const choose = (fn: (id: string) => void) => (el: HTMLElement) => {
    fn(el.dataset.id!);
    app.savePrefs();
    showTracks(app, mode);
  };
  app.bind({
    play: (el) => {
      const t = TRACKS.find((x) => x.id === el.dataset.id);
      if (t && race) void app.startRace(t, discipline);
      else if (t) app.startGame(t, 'training', discipline);
    },
    cup: () => app.startCup(discipline),
    disc: choose((id) => (app.prefs.discipline = id as Discipline)),
    ghost: choose((id) => (app.prefs.ghost = id as GhostMode)),
    back: () => app.showLobby(mode),
  });
}

const MEDAL_ICON: Record<Medal, string> = { 1: '🥉', 2: '🥈', 3: '🥇' };

/** Fills in the place on the leaderboard once the server has checked the ride. `row`: place in this race. */
export function showBoardPlace(app: App, row: number, text: string) {
  const el = app.ui.querySelector(`[data-board="${row}"]`);
  if (el) el.textContent = text;
}

/**
 * Result screen after a race (concept 5): one player sees time, penalties, falls and split times against
 * the best run; in splitscreen the ranking of all players. `results` and `awards` are sorted, fastest first.
 */
export function showResults(
  app: App,
  track: TrackDef,
  results: RunResult[],
  before: BestTime | null,
  recordSeat: number,
  awards: Award[],
  buttons: Record<string, { label: string; fn: () => void }>,
) {
  const t = (ms: number) => formatTime(ms / 1000, true);
  const diff = (ms: number, ref: number | undefined) =>
    ref ? html`<span class="${ms < ref ? 'faster' : 'slower'}">${formatDiff(ms - ref)}</span>` : '';
  const time = (r: RunResult) => (r.dnf ? 'nicht im Ziel' : t(r.ms));
  const medal = (k: number) => (awards[k]?.medal ? MEDAL_ICON[awards[k].medal] : '');
  const recordRun = results.find((r) => r.seat === recordSeat);
  const best = recordRun
    ? html`<div class="result-record">Neue Bestzeit${results.length > 1 ? html`: ${recordRun.name}` : ''}!${before ? html` <small>(vorher ${t(before.ms)})</small>` : ''}</div>`
    : before ? html`<div class="result-best">Bestzeit ${t(before.ms)} · ${before.name} ${results[0].dnf ? '' : diff(results[0].ms, before.ms)}</div>` : '';
  const unlocked = results.flatMap((r, k) => (awards[k]?.unlocked.length ? [`${r.name}: neu im Profil ${awards[k].unlocked.map((g) => g.name).join(', ')}`] : []));
  const me = results[0];
  const body = results.length === 1
    ? html`
      <div class="result-time">${medal(0)} ${time(me)}</div>
      ${best}
      <table class="result-table">
        ${me.splits.map((s, i) => html`<tr><td>Zwischenzeit ${i + 1}</td><td>${t(s)}</td><td>${diff(s, before?.splits[i])}</td></tr>`)}
        <tr><td>Tore verpasst</td><td>${me.missed}</td><td>${me.missed ? `+${me.missed * 3} s` : ''}</td></tr>
        <tr><td>Stürze</td><td>${me.crashes}</td><td></td></tr>
        <tr><td>Rangliste</td><td colspan="2" data-board="0"></td></tr>
      </table>`
    : html`
      ${best}
      <table class="result-table ranking">
        <tr><th></th><th>Name</th><th>Zeit</th><th>Abstand</th><th>Tore</th><th>Stürze</th><th>Rangliste</th></tr>
        ${results.map((r, k) => html`<tr class="${k === 0 ? 'winner' : ''}">
          <td>${k + 1}.</td><td><i class="dot" style="background:${cssColor(r.color)}"></i>${r.name} ${medal(k)}</td><td>${time(r)}</td>
          <td>${k && !r.dnf ? `+${((r.ms - me.ms) / 1000).toFixed(2)}` : ''}</td><td>${r.missed ? `${r.missed} verpasst` : 'alle'}</td><td>${r.crashes}</td><td data-board="${k}"></td></tr>`)}
      </table>`;
  app.setScreen('results', html`
    <div class="menu panel overlay results">
      <h2>${track.name} · Ziel</h2>
      ${body}
      ${unlocked.map((u) => html`<div class="notice">🎁 ${u}</div>`)}
      ${app.debug ? html`<p class="hint">Debug-Modus: Die Zeit zählt nirgends.</p>` : ''}
      ${results.some((r) => r.help) ? html`<p class="hint">Zeiten mit Hilfe zählen nicht für Bestzeit und Rangliste, es gibt höchstens Bronze.</p>` : ''}
      ${Object.entries(buttons).map(([a, b], i) => html`<button class="big ${i ? 'secondary' : ''}" data-a="${a}" ${i ? '' : html`autofocus`}>${b.label}</button>`)}
    </div>`);
  app.ui.classList.add('dim');
  app.bind(Object.fromEntries(Object.entries(buttons).map(([a, b]) => [a, b.fn])));
}

export function showControls(app: App, back: () => void = () => app.showMain()) {
  const k = (s: string) => html`<kbd>${s}</kbd>`;
  const p = app.prefs;
  const pad = padKindAt(0);
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  app.setScreen('controls', html`
    <div class="menu panel wide">
      <h2>Steuerung</h2>
      <table class="keys">
        <tr><th></th><th>Spieler 1</th><th>Spieler 2</th><th>PlayStation</th><th>Xbox</th></tr>
        <tr><td>Lenken</td><td>${k('A')} / ${k('D')}</td><td>← / →</td><td colspan="2">linker Stick (analog)</td></tr>
        <tr><td>Hocke <small>– schneller, aber träger in Kurven</small></td><td>${k('W')}</td><td>↑</td><td>R2 <small>(analog)</small></td><td>RT <small>(analog)</small></td></tr>
        <tr><td>Bremsen <small>(Pflug)</small></td><td>${k('S')}</td><td>↓</td><td>L2</td><td>LT</td></tr>
        <tr><td>Abstossen / Sprung</td><td>${k('Leertaste')}</td><td>${k('Enter')} / ${k('Strg rechts')}</td><td>✕</td><td>A</td></tr>
        <tr><td>Kamera wechseln</td><td>${k('C')}</td><td>${k('Shift rechts')}</td><td>△</td><td>Y</td></tr>
        <tr><td>Pause</td><td colspan="2">${k('Esc')} / ${k('P')}</td><td>Start / Options</td><td>Start</td></tr>
        <tr><td>Ton aus / an</td><td colspan="2">${k('M')}</td><td colspan="2">im Menü und in der Pause</td></tr>
      </table>
      <p class="hint">Handy und Tablet (quer halten): links lenken, rechts Hocke, Bremse und Sprung. Mehrere Spieler: im Rennen- oder Trainingsmenü
      drückt jeder seine Taste zum Beitreten – bis zu 4 im Splitscreen, Spieler 3 und 4 mit Gamepad.</p>
      <p class="hint">${pad ? `Gamepad erkannt (${pad === 'playstation' ? 'PlayStation' : 'Xbox / Standard'}).` : 'Kein Gamepad erkannt – eine Taste am Gamepad drücken, dann erscheint es hier.'}
      In den Menüs: Steuerkreuz wählt, ✕ / A bestätigt, ○ / B geht zurück. Spieler 3 und 4 brauchen ein Gamepad.</p>
      <div class="opts">
        <label>Toter Bereich Stick <span class="stepper"><button data-a="deadDown">−</button><b>${pct(p.deadZone)}</b><button data-a="deadUp">+</button></span></label>
        <label>Touch-Lenkung <span class="toggle">
          <button class="${p.touchSteer === 'pad' ? 'sel' : ''}" data-a="steerPad">Lenkfeld</button>
          <button class="${p.touchSteer === 'tilt' ? 'sel' : ''}" data-a="steerTilt">Neigen</button></span></label>
      </div>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  const change = (fn: () => void) => () => {
    fn();
    app.savePrefs();
    showControls(app, back);
  };
  const round = (v: number) => Math.round(v * 100) / 100;
  app.bind({
    back,
    deadDown: change(() => (p.deadZone = round(Math.max(0.05, p.deadZone - 0.05)))),
    deadUp: change(() => (p.deadZone = round(Math.min(0.5, p.deadZone + 0.05)))),
    steerPad: change(() => (p.touchSteer = 'pad')),
    steerTilt: () => {
      // iOS asks for the tilt permission in a tap
      void requestTilt().then((ok) => {
        if (ok) p.touchSteer = 'tilt';
        app.savePrefs();
        showControls(app, back);
      });
    },
  });
}

export function showCredits(app: App) {
  const link = (href: string, text: string) => html`<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  app.setScreen('credits', html`
    <div class="menu panel wide">
      <h2>Credits</h2>
      <p class="credits-head">
        <b>Spidi Ski</b> · Version ${__APP_VERSION__} <small>(${link('https://semver.org/lang/de/', 'SemVer')})</small><br />
        Created by <b>Adrian S.</b> and <b>Anthropic Claude</b> – Schwesterprojekt von ${link('https://github.com/defendeggu/spidi-race', 'Spidi Race')} und ${link('https://github.com/defendeggu/spidi-run', 'Spidi Run')}<br />
        Code unter MIT-Lizenz
      </p>
      <ul class="credits">
        <li>3D: ${link('https://threejs.org', 'Three.js')} (MIT)</li>
        <li>Himmel: Sky-Shader aus den Three.js-Beispielen (Preetham-Modell, MIT).</li>
        <li>Piste, Gelände, Bäume und Fahrer: prozedural erzeugt. Später nur CC0-Assets (Kenney, Quaternius, ambientCG).</li>
      </ul>
      <p class="hint">Sounds werden live im Browser synthetisiert. Fantasie-Pisten – keine echten Rennen, Marken oder Personen.</p>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({ back: () => app.showMain() });
}
