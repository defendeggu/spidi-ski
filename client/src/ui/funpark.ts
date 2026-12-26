import { funpark, PARK_MEDALS, parkMedal, type ConditionsChoice } from '@spidi-ski/shared';
import type { RunResult } from '../game';
import { cssColor } from '../render/skierModel';
import type { App } from './app';
import { html } from './html';
import { conditionsToggle } from './menus';
import { formatPoints, parkRuns } from './parkRuns';

const MEDAL = { 1: '🥉', 2: '🥈', 3: '🥇' } as const;
const swiss = (iso: string) => iso.split('-').reverse().join('.');

/** Entrance of the fun park: how the tricks work, medals, best runs. */
export function showFunpark(app: App) {
  const runs = parkRuns();
  app.backdrop.show();
  app.setScreen('funpark', html`
    <div class="menu panel wide">
      <h2>${funpark.name}</h2>
      <p class="hint">${funpark.description} Links ist es leicht, rechts schwer. Wer den gleichen Trick wiederholt, bekommt weniger. Ein Sturz kostet den Trick.</p>
      <table class="keys">
        <tr><th>In der Luft</th><th>Tastatur</th><th>Gamepad</th></tr>
        <tr><td>Drehen</td><td>lenken</td><td>linker oder rechter Stick</td></tr>
        <tr><td>Frontflip / Backflip</td><td>Hocke / Bremse</td><td>R2 / L2 oder rechter Stick hoch / runter</td></tr>
        <tr><td>Grab</td><td>Sprungtaste halten</td><td>✕ / A halten</td></tr>
        <tr><th>Auf dem Rail</th><th></th><th></th></tr>
        <tr><td>Quer rutschen <small>(doppelte Punkte)</small></td><td>lenken halten</td><td>Stick halten</td></tr>
        <tr><td>Abspringen</td><td>Sprungtaste</td><td>✕ / A</td></tr>
      </table>
      <p class="hint">Rechtzeitig loslassen: Dann richtet sich der Fahrer für die Landung aus. Auf ein Rail fährt man am Anfang gerade auf oder springt darauf.</p>
      <p>🥇 ${formatPoints(PARK_MEDALS[3])} · 🥈 ${formatPoints(PARK_MEDALS[2])} · 🥉 ${formatPoints(PARK_MEDALS[1])} Punkte</p>
      ${runs.length ? html`<table class="result-table ranking"><tr><th></th><th>Name</th><th>Punkte</th><th>Bester Trick</th><th>Datum</th></tr>
        ${runs.slice(0, 5).map((r, i) => html`<tr class="${i ? '' : 'winner'}"><td>${i + 1}.</td><td>${r.name}</td><td>${formatPoints(r.points)}</td><td>${r.trick}</td><td>${swiss(r.date)}</td></tr>`)}</table>` : ''}
      ${conditionsToggle(app.prefs)}
      <div class="row start-row"><button data-a="back">Zurück</button><span class="hint">${app.seats.count > 1 ? `${app.seats.count} Spieler · Splitscreen` : '1 Spieler'}</span>
        <button class="go" data-a="play" autofocus>Los geht's ▶</button></div>
    </div>`);
  const choose = (fn: (id: string) => void) => (el: HTMLElement) => {
    fn(el.dataset.id!);
    app.savePrefs();
    showFunpark(app);
  };
  app.bind({
    weather: choose((id) => (app.prefs.weather = id as ConditionsChoice['weather'])),
    light: choose((id) => (app.prefs.light = id as ConditionsChoice['light'])),
    back: () => app.showLobby('funpark'), play: () => app.startPark(),
  });
}

/** Result of a run, most points first; `places`: place on the list of this device per result, 0 = none. */
export function showParkResults(app: App, results: RunResult[], places: number[], buttons: Record<string, { label: string; fn: () => void }>) {
  const medal = (r: RunResult) => {
    const m = r.dnf || r.ace ? null : parkMedal(r.points ?? 0, r.help);
    return m ? MEDAL[m] : '';
  };
  const place = (k: number) => (places[k] ? `Platz ${places[k]}` : '–');
  const me = results[0];
  app.setScreen('results', html`
    <div class="menu panel overlay results">
      <h2>${funpark.name} · Ziel</h2>
      ${results.length === 1 ? html`
        <div class="result-time">${medal(me)} ${formatPoints(me.points ?? 0)} Punkte</div>
        ${places[0] === 1 ? html`<div class="result-record">Neuer Rekord!</div>` : ''}
        <table class="result-table">
          <tr><td>Bester Trick</td><td>${me.trick ?? '–'}</td></tr>
          <tr><td>Stürze</td><td>${me.crashes}</td></tr>
          <tr><td>Bestenliste</td><td>${place(0)}</td></tr>
        </table>` : html`
        <table class="result-table ranking"><tr><th></th><th>Name</th><th>Punkte</th><th>Bester Trick</th><th>Stürze</th><th>Bestenliste</th></tr>
          ${results.map((r, k) => html`<tr class="${k ? '' : 'winner'}"><td>${k + 1}.</td><td><i class="dot" style="background:${cssColor(r.color)}"></i>${r.name} ${medal(r)}</td>
            <td>${formatPoints(r.points ?? 0)}</td><td>${r.trick ?? '–'}</td><td>${r.crashes}</td><td>${place(k)}</td></tr>`)}</table>`}
      ${results.some((r) => r.dnf) ? html`<p class="hint">Wer nicht ins Ziel kommt, steht nicht in der Bestenliste.</p>` : ''}
      ${app.debug ? html`<p class="hint">Debug-Modus: Die Punkte zählen nirgends.</p>` : ''}
      ${results.some((r) => r.ace) ? html`<p class="hint">Mit Odi zählt dieser Lauf für keine Liste.</p>` : ''}
      ${results.some((r) => r.help) ? html`<p class="hint">Läufe mit Hilfe kommen nicht in die Bestenliste, es gibt höchstens Bronze.</p>` : ''}
      ${Object.entries(buttons).map(([a, b], i) => html`<button class="big ${i ? 'secondary' : ''}" data-a="${a}" ${i ? '' : html`autofocus`}>${b.label}</button>`)}
    </div>`);
  app.ui.classList.add('dim');
  app.bind(Object.fromEntries(Object.entries(buttons).map(([a, b]) => [a, b.fn])));
}
