import { DISCIPLINE_NAMES, TRACKS, trackById, type BoardEntry, type Discipline } from '@spidi-ski/shared';
import { fetchBoard } from '../net/api';
import type { App } from './app';
import { html } from './html';
import { formatTime } from './hud';

/** Leaderboard of the server (concept 6.3): the best 50 of every course, the first ones with a ghost. */
export function showBoard(app: App, trackId: string = TRACKS[0].id, discipline: Discipline = app.prefs.discipline) {
  const def = trackById(trackId)!;
  const render = (list: BoardEntry[] | null, error = '') => {
    app.setScreen('board', html`
      <div class="menu panel wide">
        <h2>Rangliste</h2>
        <div class="toggle">${TRACKS.map((t) => html`<button class="${t.id === trackId ? 'sel' : ''}" data-a="track" data-id="${t.id}">${t.name}</button>`)}</div>
        <div class="toggle">${def.disciplines.map((d) => html`<button class="${d === discipline ? 'sel' : ''}" data-a="disc" data-id="${d}">${DISCIPLINE_NAMES[d]}</button>`)}</div>
        ${error ? html`<div class="error">${error}</div>` : ''}
        <div class="board">${list === null ? (error ? '' : html`<p class="hint">Lade …</p>`) : list.length === 0 ? html`<p>Noch keine Zeiten. Fahr das erste Rennen!</p>` : html`
          <table class="result-table ranking"><tr><th></th><th>Name</th><th>Zeit</th><th>Tore</th><th>Datum</th><th></th></tr>
            ${list.map((e, i) => html`<tr class="${i === 0 ? 'winner' : ''}"><td>${i + 1}.</td><td>${e.name}${e.online ? html` <small>Netz</small>` : ''}</td>
              <td>${formatTime(e.ms / 1000, true)}</td><td>${e.missed ? `${e.missed} verpasst` : 'alle'}</td><td>${e.date.split('-').reverse().join('.')}</td>
              <td>${e.ghost ? html`<button data-a="ghost" data-id="${e.id}" title="Allein gegen diese Fahrt antreten">Herausfordern</button>` : ''}</td></tr>`)}
          </table>`}</div>
        <div class="row"><button data-a="back">Zurück</button><span class="hint">Jede Zeit hat der Server nachgerechnet.</span></div>
      </div>`);
    app.bind({
      back: () => app.showMain(),
      track: (el) => showBoard(app, el.dataset.id, discipline),
      disc: (el) => showBoard(app, trackId, el.dataset.id as Discipline),
      ghost: (el) => void app.challenge(def, discipline, el.dataset.id!),
    });
  };
  app.backdrop.show();
  render(null);
  // the answer counts only while this very list is still open
  const open = app.ui.firstElementChild;
  const show = (list: BoardEntry[] | null, error?: string) => app.ui.firstElementChild === open && render(list, error);
  fetchBoard(trackId, discipline).then((l) => show(l), (e: Error) => show(null, e.message));
}
