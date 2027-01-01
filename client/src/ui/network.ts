import { conditionsText, DISCIPLINE_NAMES, disciplineOn, drawConditions, distinctLooks, NET, RACE, VENUES, venueById, shownName, type ConditionsChoice, type Discipline, type NetResult, type RoomInfo, type RoomSettings, type ServerMsg } from '@spidi-ski/shared';
import { audio } from '../audio/audio';
import { RESULT_DELAY } from '../game';
import { desktopHost } from '../desktop';
import { Net } from '../net/net';
import { NetRace } from '../net/netRace';
import { cssColor, suitColor } from '../render/skierModel';
import type { App } from './app';
import { raceHonour } from './honours';
import { html, type SafeHtml } from './html';
import { formatJump, formatTime } from './hud';
import { formatPoints } from './parkRuns';
import { conditionsToggle, disciplineToggle } from './menus';
import { seatedPlayers } from './players';

type RoomMsg = Extract<ServerMsg, { type: 'room' }>;

/**
 * Network mode (concept 6.2): connection, list of rooms, room lobby, race and results. Lives from the
 * moment the players of this device are chosen until they leave.
 */
export class NetworkSession {
  private net = new Net();
  private rooms: RoomInfo[] = [];
  private room: RoomMsg | null = null;
  private results: NetResult[] | null = null;
  private notice = '';
  private resultTimer = 0;
  private closed = false;

  constructor(private readonly app: App) {
    app.backdrop.show();
    app.setScreen('net-connect', html`<div class="menu panel"><h2>Netzwerk</h2><p>Verbinde mit dem Server …</p><button data-a="back">Abbrechen</button></div>`);
    app.bind({ back: () => this.quit() });
    this.net.on((m) => this.receive(m));
    this.net.onClose = () => this.fail('Die Verbindung zum Server ist abgebrochen.');
    this.net.connect().then(
      () => !this.closed && this.showRooms(),
      (e: Error) => this.fail(e.message),
    );
  }

  private players() {
    return seatedPlayers(this.app.prefs, this.app.seats).slice(0, NET.maxPerClient);
  }

  private receive(m: ServerMsg) {
    switch (m.type) {
      case 'rooms':
        this.rooms = m.rooms;
        if (this.app.screen === 'net-rooms') this.showRooms();
        break;
      case 'room':
        this.room = m;
        this.notice = '';
        // not over a running race or its results
        if (this.app.screen === 'net-rooms' || this.app.screen === 'net-room') this.showRoom();
        break;
      case 'left':
        this.room = null;
        if (this.net.id) this.showRooms();
        break;
      case 'error':
        this.notice = m.text;
        this.showRooms();
        break;
      case 'start':
        this.startRace(m);
        break;
      case 'aborted':
        this.notice = m.by === 'Server' ? 'Das Rennen wurde wegen eines Fehlers abgebrochen.' : `${m.by} hat das Rennen abgebrochen.`;
        this.backToRoom();
        break;
      case 'end':
        this.results = m.results;
        this.resultTimer = window.setTimeout(() => {
          // whoever hangs on the helicopter's rope may watch to the end
          const g = this.app.game;
          if (g) g.whenRescued(() => this.celebrate());
          else this.celebrate();
        }, RESULT_DELAY);
        break;
    }
  }

  // ---------------------------------------------------------------- screens

  private noticeHtml() {
    return this.notice ? html`<div class="notice">${this.notice}</div>` : '';
  }

  private showRooms() {
    const join = (room: string | null) => {
      this.notice = '';
      this.net.send({ type: 'join', room, players: this.players().map(({ name, help, look, ace }) => ({ name, help, look, ...(ace ? { ace } : {}) })) });
    };
    const host = desktopHost();
    this.app.setScreen('net-rooms', html`
      <div class="menu panel wide">
        <h2>Netzwerk · Raum wählen</h2>
        <p class="hint">${host ? html`Die anderen Geräte öffnen <b>http://${host}</b> im Browser.` : 'Alle Geräte öffnen die gleiche Adresse im Browser.'} Jemand eröffnet einen Raum, die anderen treten bei. Pro Gerät 1 bis 2 Spieler, höchstens ${NET.maxSkiers} im Rennen.</p>
        ${this.noticeHtml()}
        <div class="tracks">
          <button class="track-pick" data-a="new" autofocus><b>+ Neuer Raum</b><span>Du wählst die Piste und startest das Rennen.</span></button>
          ${this.rooms.map((r) => html`<button class="track-pick" data-a="join" data-id="${r.id}">
            <b>Raum ${r.id}</b><span>von ${r.host} · ${venueById(r.trackId)?.name ?? ''}</span>
            <small>${r.skiers} / ${NET.maxSkiers} Fahrer${r.phase === 'race' ? ' · Rennen läuft' : ''}</small></button>`)}
        </div>
        <div class="row"><button data-a="back">Zurück</button></div>
      </div>`);
    this.app.bind({ new: () => join(null), join: (el) => join(el.dataset.id!), back: () => this.quit() });
  }

  private showRoom() {
    const m = this.room!;
    const me = this.net.id, host = m.hostId === me;
    const own = m.clients.find((c) => c.id === me);
    const waiting = m.clients.filter((c) => c.id !== m.hostId && !c.ready).length;
    const looks = distinctLooks(m.clients.flatMap((c) => c.players.map((p) => p.look)));
    let idx = 0;
    const list = m.clients.map((c) => html`<div class="net-client">
      ${c.players.map((p) => html`<b><i class="dot" style="background:${cssColor(suitColor(looks[idx++]))}"></i>${shownName(p)}${p.help ? html` <small>Hilfe</small>` : ''}</b>`)}
      <span>${c.racing ? 'fährt gerade' : c.id === m.hostId ? 'Host' : c.ready ? 'Bereit ✔' : 'noch nicht bereit'}</span></div>`);
    this.app.setScreen('net-room', html`
      <div class="menu panel wide">
        <h2>Raum ${m.id}</h2>
        ${this.noticeHtml()}
        <div class="net-clients">${list}</div>
        ${this.settingsHtml(m.settings, host)}
        ${m.phase === 'race' ? html`<p class="hint">Es läuft gerade ein Rennen. Beim nächsten seid ihr dabei.</p>` : ''}
        <div class="row">
          <button data-a="leave">Raum verlassen</button>
          ${host
            ? html`<button class="go" data-a="start" autofocus ${m.phase === 'race' ? html`disabled` : ''}>${waiting ? `Starten (${waiting} nicht bereit)` : 'Starten ▶'}</button>`
            : html`<button class="go" data-a="ready" autofocus>${own?.ready ? 'Doch nicht bereit' : 'Bereit ✔'}</button>`}
        </div>
      </div>`);
    const set = (s: Partial<RoomSettings>) => this.net.send({ type: 'settings', settings: { ...m.settings, ...s } });
    this.app.bind({
      leave: () => this.net.send({ type: 'leave' }),
      start: () => this.net.send({ type: 'start' }),
      ready: () => this.net.send({ type: 'ready', ready: !own?.ready }),
      weather: (el) => set({ weather: el.dataset.id as ConditionsChoice['weather'] }),
      light: (el) => set({ light: el.dataset.id as ConditionsChoice['light'] }),
      disc: (el) => set({ discipline: el.dataset.id as Discipline }),
      track: (el) => {
        const def = venueById(el.dataset.id!);
        if (def) set({ trackId: def.id, discipline: disciplineOn(def, m.settings.discipline) });
      },
    });
  }

  private settingsHtml(s: RoomSettings, host: boolean): SafeHtml {
    const def = venueById(s.trackId), kind = def?.park ? 'Tricks' : DISCIPLINE_NAMES[s.discipline];
    if (!host) return html`<p>Piste: <b>${def?.name ?? ''} · ${kind}${conditionsText(s) && ` · ${conditionsText(s)}`}</b> <span class="hint">(wählt der Host)</span></p>`;
    return html`<div class="toggle"><span>Piste:</span>${VENUES.map((t) => html`<button class="${t.id === s.trackId ? 'sel' : ''}" data-a="track" data-id="${t.id}">${t.name}</button>`)}</div>
      ${def?.park ? html`<p class="hint">Tricks geben Punkte, die Zeit zählt nicht. Wer nach dem Ersten nicht innert ${RACE.dnfAfterFirstMs / 1000} Sekunden im Ziel ist, fällt ans Ende.</p>` : disciplineToggle(def?.disciplines ?? [], s.discipline)}
      ${conditionsToggle(s)}`;
  }

  // ---------------------------------------------------------------- race

  private startRace(m: Extract<ServerMsg, { type: 'start' }>) {
    const track = venueById(m.settings.trackId);
    const race = new NetRace(this.net, m);
    // joined while the race was starting
    if (!track || !race.own.length) return race.dispose();
    this.results = null;
    this.notice = '';
    const devices = this.players();
    this.app.runGame({
      track, mode: 'race', discipline: m.settings.discipline, net: race,
      // drawn by the server: the same for everybody
      conditions: drawConditions(m.settings, Math.random),
      players: race.own.map((s) => ({ name: s.name, help: s.help, look: s.look, ace: s.ace, seat: s.idx, slot: devices[s.k].slot })),
    }, () => this.showMenu());
    audio.menuOk();
  }

  /** Esc during the race: it goes on, the menu lies on top. */
  private showMenu() {
    const g = this.app.game;
    if (!g || this.app.screen !== 'game') return;
    g.menuOpen = true;
    const host = this.room?.hostId === this.net.id;
    this.app.setScreen('net-menu', html`
      <div class="menu panel overlay">
        <h2>Menü</h2>
        <p class="hint">Das Rennen läuft weiter.</p>
        <button class="big" data-a="resume" autofocus>Weiter</button>
        ${host ? html`<button class="big secondary" data-a="abort">Rennen abbrechen</button>` : ''}
        <button class="big secondary" data-a="leave">Raum verlassen</button>
        ${this.app.soundHtml()}
      </div>`);
    this.app.ui.classList.add('dim');
    this.app.bind({
      ...this.app.soundActions(),
      resume: () => this.app.resume(),
      abort: () => this.net.send({ type: 'abort' }),
      leave: () => {
        this.app.endGame();
        this.app.backdrop.show();
        this.net.send({ type: 'leave' });
      },
    });
  }

  /** Award ceremony on this device, unless its menu is open. */
  private celebrate() {
    const g = this.app.game, slots = g?.opts.net?.slots, track = g?.opts.track;
    if (!g || !slots || !track || !this.results || track.park || !this.app.prefs.ceremony || this.app.screen !== 'game') return this.showResults();
    const looks = distinctLooks(slots.map((s) => s.look));
    const list = this.results.map((r) => ({ name: r.name, look: looks[r.idx], seat: r.idx, ms: r.ms, dnf: r.dnf, help: slots[r.idx].help }));
    g.celebrate(raceHonour(track, g.opts.discipline, list), () => this.showResults());
  }

  private showResults() {
    const g = this.app.game, list = this.results;
    if (!g || !list) return;
    g.pause();
    const slots = g.opts.net?.slots ?? [];
    const own = new Set(g.opts.net?.own.map((s) => s.idx));
    const looks = distinctLooks(slots.map((s) => s.look));
    const t = (ms: number) => formatTime(ms / 1000, true);
    const dot = (r: NetResult) => html`<i class="dot" style="background:${cssColor(suitColor(looks[r.idx]))}"></i>`;
    this.app.setScreen('net-results', html`
      <div class="menu panel overlay results">
        <h2>${g.opts.track.name} · Ziel</h2>
        ${g.opts.track.park ? html`<table class="result-table ranking"><tr><th></th><th>Name</th><th>Punkte</th><th>Bester Trick</th><th>Stürze</th></tr>
          ${list.map((r, k) => html`<tr class="${k === 0 && !r.dnf ? 'winner' : ''}${own.has(r.idx) ? ' own' : ''}">
            <td>${k + 1}.</td><td>${dot(r)}${shownName({ name: r.name, look: looks[r.idx] })}</td><td>${formatPoints(r.points ?? 0)}${r.dnf ? html` <small>nicht im Ziel</small>` : ''}</td><td>${r.trick ?? '–'}</td><td>${r.crashes}</td></tr>`)}
        </table>` : html`<table class="result-table ranking">
          <tr><th></th><th>Name</th><th>Zeit</th><th>Abstand</th><th>Tore</th><th>Stürze</th><th>Sprung</th></tr>
          ${list.map((r, k) => html`<tr class="${k === 0 && !r.dnf ? 'winner' : ''}${own.has(r.idx) ? ' own' : ''}">
            <td>${k + 1}.</td><td>${dot(r)}${shownName({ name: r.name, look: looks[r.idx] })}</td>
            <td>${r.dnf ? 'nicht im Ziel' : t(r.ms)}</td><td>${k && !r.dnf ? `+${((r.ms - list[0].ms) / 1000).toFixed(2)}` : ''}</td>
            <td>${r.missed ? `${r.missed} verpasst` : 'alle'}</td><td>${r.crashes}</td><td>${r.jump ? formatJump(r.jump) : '–'}</td></tr>`)}
        </table>`}
        <button class="big" data-a="room" autofocus>Zurück zum Raum</button>
      </div>`);
    this.app.ui.classList.add('dim');
    this.app.bind({ room: () => this.backToRoom() });
  }

  private backToRoom() {
    clearTimeout(this.resultTimer);
    this.results = null;
    this.app.endGame();
    this.app.backdrop.show();
    if (this.room) this.showRoom();
    else this.showRooms();
  }

  // ---------------------------------------------------------------- end

  private fail(text: string) {
    if (this.closed) return;
    this.dispose();
    this.app.endGame();
    this.app.backdrop.show();
    this.app.setScreen('net-error', html`<div class="menu panel"><h2>Netzwerk</h2><div class="error">${text}</div>
      <button class="big" data-a="again" autofocus>Nochmals verbinden</button><button class="big secondary" data-a="back">Hauptmenü</button></div>`);
    this.app.bind({ again: () => this.app.showNetwork(), back: () => this.app.showMain() });
  }

  private quit() {
    this.dispose();
    this.app.showMain();
  }

  private dispose() {
    this.closed = true;
    clearTimeout(this.resultTimer);
    this.net.close();
  }
}
