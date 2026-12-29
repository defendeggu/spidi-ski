import { DISCIPLINE_NAMES, disciplineOn, TRACKS, trackById, type BoardEntry, type Discipline, type JumpEntry, type ParkEntry } from '@spidi-ski/shared';
import { fetchBoard, fetchJumps, fetchPark } from '../net/api';
import type { App } from './app';
import { html } from './html';
import { formatJump, formatTime } from './hud';
import { formatPoints } from './parkRuns';

const swiss = (iso: string) => iso.split('-').reverse().join('.');

/** Buttons for the piste; the fun park has a list of its own. */
const venues = (chosen: string) => html`<div class="toggle">${TRACKS.map((t) => html`<button class="${t.id === chosen ? 'sel' : ''}" data-a="track" data-id="${t.id}">${t.name}</button>`)}
  <button class="${chosen === '' ? 'sel' : ''}" data-a="park">Funpark</button></div>`;

/** Buttons on the lists of a piste: piste, then discipline or jumps. */
function choice(trackId: string, chosen: Discipline | 'jumps') {
  const def = trackById(trackId)!;
  return html`${venues(trackId)}
    <div class="toggle">${def.disciplines.map((d) => html`<button class="${d === chosen ? 'sel' : ''}" data-a="disc" data-id="${d}">${DISCIPLINE_NAMES[d]}</button>`)}
      <button class="${chosen === 'jumps' ? 'sel' : ''}" data-a="jumps">Sprungweiten</button></div>`;
}

/** Leaderboard of the server (concept 6.3): the best 50 of every course, the first ones with a ghost. */
export function showBoard(app: App, trackId: string = TRACKS[0].id, wanted: Discipline = app.prefs.discipline) {
  const def = trackById(trackId)!, discipline = disciplineOn(def, wanted);
  const render = (list: BoardEntry[] | null, error = '') => {
    app.setScreen('board', html`
      <div class="menu panel wide">
        <h2>Rangliste</h2>
        ${choice(trackId, discipline)}
        ${error ? html`<div class="error">${error}</div>` : ''}
        <div class="board">${list === null ? (error ? '' : html`<p class="hint">Lade …</p>`) : list.length === 0 ? html`<p>Noch keine Zeiten. Fahr das erste Rennen!</p>` : html`
          <table class="result-table ranking"><tr><th></th><th>Name</th><th>Zeit</th><th>Tore</th><th>Datum</th><th></th></tr>
            ${list.map((e, i) => html`<tr class="${i === 0 ? 'winner' : ''}"><td>${i + 1}.</td><td>${e.name}${e.online ? html` <small>Netz</small>` : ''}</td>
              <td>${formatTime(e.ms / 1000, true)}</td><td>${e.missed ? `${e.missed} verpasst` : 'alle'}</td><td>${swiss(e.date)}</td>
              <td>${e.ghost ? html`<button data-a="ghost" data-id="${e.id}" title="Allein gegen diese Fahrt antreten">Herausfordern</button>` : ''}</td></tr>`)}
          </table>`}</div>
        <div class="row"><button data-a="back">Zurück</button><span class="hint">Jede Zeit hat der Server nachgerechnet.</span></div>
      </div>`);
    app.bind({
      back: () => app.showMain(),
      track: (el) => showBoard(app, el.dataset.id, discipline),
      jumps: () => showJumps(app, trackId, discipline),
      park: () => showParkBoard(app),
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

/** The longest landed jumps of a piste, best one per name. */
function showJumps(app: App, trackId: string, discipline: Discipline) {
  const render = (list: JumpEntry[] | null, error = '') => {
    app.setScreen('board', html`
      <div class="menu panel wide">
        <h2>Rangliste</h2>
        ${choice(trackId, 'jumps')}
        ${error ? html`<div class="error">${error}</div>` : ''}
        <div class="board">${list === null ? (error ? '' : html`<p class="hint">Lade …</p>`) : list.length === 0 ? html`<p>Noch keine Sprünge. Ab über die Schanze!</p>` : html`
          <table class="result-table ranking"><tr><th></th><th>Name</th><th>Weite</th><th>Datum</th></tr>
            ${list.map((e, i) => html`<tr class="${i === 0 ? 'winner' : ''}"><td>${i + 1}.</td><td>${e.name}${e.online ? html` <small>Netz</small>` : ''}</td><td>${formatJump(e.m)}</td><td>${swiss(e.date)}</td></tr>`)}
          </table>`}</div>
        <div class="row"><button data-a="back">Zurück</button><span class="hint">Von der Kante bis zur Landung. Nur gestandene Sprünge aus fertigen Rennen, vom Server gemessen.</span></div>
      </div>`);
    app.bind({
      back: () => app.showMain(),
      track: (el) => showJumps(app, el.dataset.id!, discipline),
      park: () => showParkBoard(app),
      disc: (el) => showBoard(app, trackId, el.dataset.id as Discipline),
    });
  };
  render(null);
  const open = app.ui.firstElementChild;
  const show = (list: JumpEntry[] | null, error?: string) => app.ui.firstElementChild === open && render(list, error);
  fetchJumps(trackId).then((l) => show(l), (e: Error) => show(null, e.message));
}

/** The best runs in the fun park, one per name (concept M21). */
export function showParkBoard(app: App, back: () => void = () => app.showMain()) {
  const render = (list: ParkEntry[] | null, error = '') => {
    app.setScreen('board', html`
      <div class="menu panel wide">
        <h2>Rangliste</h2>
        ${venues('')}
        ${error ? html`<div class="error">${error}</div>` : ''}
        <div class="board">${list === null ? (error ? '' : html`<p class="hint">Lade …</p>`) : list.length === 0 ? html`<p>Noch keine Punkte. Zeig den ersten Trick!</p>` : html`
          <table class="result-table ranking"><tr><th></th><th>Name</th><th>Punkte</th><th>Bester Trick</th><th>Datum</th></tr>
            ${list.map((e, i) => html`<tr class="${i === 0 ? 'winner' : ''}"><td>${i + 1}.</td><td>${e.name}${e.online ? html` <small>Netz</small>` : ''}</td><td>${formatPoints(e.points)}</td><td>${e.trick}</td><td>${swiss(e.date)}</td></tr>`)}
          </table>`}</div>
        <div class="row"><button data-a="back">Zurück</button><span class="hint">Der beste Lauf pro Name. Alle Punkte hat der Server nachgerechnet.</span></div>
      </div>`);
    app.bind({ back, track: (el) => showBoard(app, el.dataset.id) });
  };
  app.backdrop.show();
  render(null);
  const open = app.ui.firstElementChild;
  const show = (list: ParkEntry[] | null, error?: string) => app.ui.firstElementChild === open && render(list, error);
  fetchPark().then((l) => show(l), (e: Error) => show(null, e.message));
}
