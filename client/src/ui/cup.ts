import { cupStandings, DISCIPLINE_NAMES, shownName, TRACKS, type Discipline } from '@spidi-ski/shared';
import type { RunResult } from '../game';
import { cssColor } from '../render/skierModel';
import type { App } from './app';
import { html } from './html';
import { formatTime } from './hud';

/** A running World Cup (concept 6.1): all pistes in order, points by place. */
export interface Cup {
  discipline: Discipline;
  /** results of the races so far, players always in the same order */
  races: RunResult[][];
}

/** Table after a race, at the end the winner. */
export function showCup(app: App, cup: Cup) {
  const names = cup.races[0];
  const table = cupStandings(cup.races);
  const next = TRACKS[cup.races.length];
  const winner = names[table[0].i];
  app.setScreen('cup', html`
    <div class="menu panel overlay results">
      <h2>Weltcup · ${DISCIPLINE_NAMES[cup.discipline]}</h2>
      ${next ? html`<p>Nach ${cup.races.length} von ${TRACKS.length} Rennen</p>` : names.length > 1 ? html`<div class="result-record">🏆 ${winner.name} gewinnt den Weltcup!</div>` : html`<div class="result-record">🏆 Geschafft!</div>`}
      <table class="result-table ranking">
        <tr><th></th><th>Name</th>${cup.races.map((_, k) => html`<th>${k + 1}. Rennen</th>`)}<th>Punkte</th><th>Gesamtzeit</th></tr>
        ${table.map((r, k) => html`<tr class="${k === 0 ? 'winner' : ''}"><td>${k + 1}.</td><td><i class="dot" style="background:${cssColor(names[r.i].color)}"></i>${shownName(names[r.i])}</td>
          ${r.races.map((p) => html`<td>${p}</td>`)}<td>${r.points}</td><td>${r.ms ? formatTime(r.ms / 1000, true) : '–'}</td></tr>`)}
      </table>
      ${next
        ? html`<button class="big" data-a="next" autofocus>Weiter: ${next.name}</button><button class="big secondary" data-a="quit">Weltcup beenden</button>`
        : html`<button class="big" data-a="quit" autofocus>Hauptmenü</button>`}
    </div>`);
  app.ui.classList.add('dim');
  app.bind({ next: () => app.nextCupRace(), quit: () => app.quitGame() });
}
