import { buildTrack, TRACKS } from '@spidi-ski/shared';
import { padKindAt } from '../input/input';
import type { App } from './app';
import { html } from './html';
import type { GraphicsLevel } from './prefs';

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
      <div class="tagline">Abfahrt, Carving, Sprünge – bis zu 4 auf der Couch</div>
      <button class="big" data-a="training" autofocus>Training</button>
      <button class="big" disabled title="folgt in Meilenstein M2">Rennen <small class="soon">bald</small></button>
      <button class="big secondary" data-a="controls">Steuerung</button>
      <button class="big secondary" data-a="credits">Credits</button>
      ${graphicsToggle(app)}
      ${app.debug ? html`<div class="notice">Debug-Modus aktiv</div>` : ''}
    </div>
    <div class="version">v${__APP_VERSION__}</div>`);
  bindMain(app, { training: () => app.showTracks() });
}

export function graphicsToggle(app: App) {
  return html`<div class="toggle graphics" title="Hoch: Kantenglättung, weiche Schatten · Mittel: Laptop mit 4 Spielern · Niedrig: ohne Schatten, für Handys">
    <span>Grafik</span>
    ${GRAPHICS.map((g) => html`<button class="${app.prefs.graphics === g.id ? 'sel' : ''}" data-a="gfx" data-id="${g.id}">${g.label}</button>`)}
  </div>`;
}

export function bindMain(app: App, more: Record<string, (el: HTMLElement) => void>) {
  app.bind({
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

/** Piste choice (concept 4.2). With `autostart` (from `?track=`) the piste starts at once. */
export function showTracks(app: App, autostart?: string) {
  const pick = TRACKS.find((t) => t.id === autostart);
  if (pick) {
    app.startTraining(pick);
    return;
  }
  app.backdrop.show();
  app.setScreen('tracks', html`
    <div class="menu panel wide">
      <h2>Training · Piste wählen</h2>
      <p class="hint">Freie Fahrt ohne Zeitwertung. Tore, Countdown und Rangliste folgen mit dem Rennmodus.</p>
      <div class="tracks">
        ${TRACKS.map((t, i) => {
          const tr = buildTrack(t);
          const drop = tr.cy[0] - tr.cy[tr.n - 1];
          return html`<button class="track-pick" data-a="play" data-id="${t.id}" ${i === 0 ? html`autofocus` : ''}>
            <b>${t.name}</b><span>${t.description ?? ''}</span>
            <small>${Math.round(tr.length)} m · ${Math.round(drop)} m Höhendifferenz</small>
          </button>`;
        })}
      </div>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({
    play: (el) => {
      const t = TRACKS.find((x) => x.id === el.dataset.id);
      if (t) app.startTraining(t);
    },
    back: () => app.showMain(),
  });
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
      </table>
      <p class="hint">${pad ? `Gamepad erkannt (${pad === 'playstation' ? 'PlayStation' : 'Xbox / Standard'}).` : 'Kein Gamepad erkannt – eine Taste am Gamepad drücken, dann erscheint es hier.'}
      In den Menüs: Steuerkreuz wählt, ✕ / A bestätigt, ○ / B geht zurück. Spieler 3 und 4 brauchen ein Gamepad.</p>
      <div class="opts">
        <label>Toter Bereich Stick <span class="stepper"><button data-a="deadDown">−</button><b>${pct(p.deadZone)}</b><button data-a="deadUp">+</button></span></label>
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
