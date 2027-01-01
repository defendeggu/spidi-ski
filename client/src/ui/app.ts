import { disciplineOn, drawConditions, funpark, parkOrder, TRACKS, trackById, type Conditions, type Discipline, type TrackDef } from '@spidi-ski/shared';
import { audio } from '../audio/audio';
import { ODI, typeCheat } from '../cheats';
import { Game, type GameOptions, type RunResult } from '../game';
import { input } from '../input/input';
import { Backdrop } from './backdrop';
import type { GhostRun } from '../game/others';
import { MAX_SEATS, Seats } from '../input/seats';
import { fetchBoard, fetchGhost, submitRace } from '../net/api';
import { bestTime, ownGhost, saveGhost, submitTime } from './bestTimes';
import { showBoard, showParkBoard } from './board';
import { showCup, type Cup } from './cup';
import { showLobby, type LobbyMode } from './lobby';
import { cupHonour, raceHonour } from './honours';
import { html, setHtml, type SafeHtml } from './html';
import { showFunpark, showParkResults } from './funpark';
import { addParkRun } from './parkRuns';
import { MenuNav } from './menuNav';
import { bindSound, setVolume, showControls, showCredits, soundToggle, showBoardPlace, showMain, showResults, showTracks, type Mode, type PickMode } from './menus';
import { NetworkSession } from './network';
import { award, seatedPlayers, type Award } from './players';
import { showProfiles } from './profiles';
import { serverFailed } from '../android';
import { showServer } from './server';
import { newExtras, refreshExtras } from './extras';
import { DEFAULT_PREFS, savePrefs } from './prefs';
import { ProfileSync } from './profileSync';

const RESULT_SCREENS = new Set(['results', 'cup', 'net-results']);

/**
 * Menu and game orchestration (like Spidi Race / Spidi Run). The screens live in menus.ts; they receive
 * the App and reach each other only through its methods.
 */
export class App {
  readonly ui = document.getElementById('ui')!;
  readonly hudLayer = document.getElementById('hud')!;
  readonly backdrop = new Backdrop();
  /** the input manager owns the preferences (the dead zone is read every frame) */
  readonly prefs = input.prefs;
  readonly debug = /[?&]debug=1\b/.test(location.search);
  readonly nav: MenuNav;
  game: Game | null = null;
  screen = '';
  /** the World Cup being ridden */
  private cup: Cup | null = null;
  /** who plays on this device (lobby, concept 5.4); kept between races */
  readonly seats = new Seats();

  readonly profileSync = new ProfileSync();

  constructor() {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    audio.setVolume(this.prefs.volume);
    audio.music.setVolume(this.prefs.music);
    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'main' || e.repeat || !typeCheat(e.key)) return;
      audio.unlockRider();
      this.prefs.seatProfile[0] = ODI.id;
      this.showMain('Fahrer Odi ist freigeschaltet und startet im Einzelrennen. In der Lobby über „Profil wählen“.');
    });
    // M: sound off / on everywhere, back to the volume from before
    let loud = this.prefs.volume || DEFAULT_PREFS.volume;
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyM' || e.repeat || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      if (this.prefs.volume) loud = this.prefs.volume;
      setVolume(this, this.prefs.volume ? 0 : loud);
    });
    // another tab or app in front: pause, otherwise wind and crowd go on without a picture
    document.addEventListener('visibilitychange', () => {
      const net = !!this.game?.opts.net;
      audio.music.setHidden(document.hidden);
      if (document.hidden && net) audio.stopRide();
      else if (document.hidden) this.pause();
      else if (net && !this.game?.paused) audio.startRide();
    });
    // the lobby reads the gamepads itself (✕ joins there instead of clicking)
    this.nav = new MenuNav(this.ui, () => this.screen !== 'game' && this.screen !== 'lobby');
    // `?track=<id>` jumps straight onto a piste for training, `?race=<id>` into a race (development)
    const direct = /[?&](track|race)=([a-z0-9-]+)/.exec(location.search);
    if (direct?.[2] === funpark.id) this.startPark();
    else if (direct) showTracks(this, direct[1] === 'race' ? 'race' : 'training', direct[2]);
    else if (serverFailed()) this.showServer('Der Server ist nicht erreichbar. Läuft Spidi Ski dort, und ist das Gerät im gleichen Netz?');
    else this.showMain();
  }

  savePrefs() {
    savePrefs(this.prefs);
  }

  setScreen(name: string, content: SafeHtml) {
    this.screen = name;
    // party music over the results, silence in the pause menus of a race
    if (RESULT_SCREENS.has(name)) audio.music.play('finish');
    else if (!this.game) audio.music.play('menu');
    this.ui.className = '';
    setHtml(this.ui, content);
    this.nav.focusFirst(name);
  }

  bind(actions: Record<string, (el: HTMLElement) => void>) {
    this.ui.querySelectorAll<HTMLElement>('[data-a]').forEach((el) => {
      const fn = actions[el.dataset.a!];
      if (fn) el.addEventListener(el.tagName === 'SELECT' || el.tagName === 'INPUT' ? 'change' : 'click', () => fn(el));
    });
  }

  showMain(notice = '') {
    this.cup = null;
    showMain(this, notice);
    void this.catchUp('main').then(() => {
      // never over another message
      const news = this.screen === 'main' && !notice ? newExtras(this.prefs.profiles) : [];
      if (news.length) showMain(this, news.join(' '));
    });
  }
  /** Profiles and extras from the server, in the background; true if `screen` is still open and out of date. */
  async catchUp(screen: string) {
    const [profiles, extras] = await Promise.all([this.profileSync.run(this.prefs, () => this.savePrefs()), refreshExtras()]);
    return (profiles || extras) && this.screen === screen;
  }
  showBoard() { showBoard(this); }
  /** list of the fun park, back to its entrance */
  showParkBoard() { showParkBoard(this, () => this.showFunpark()); }
  showProfiles() {
    showProfiles(this);
    void this.catchUp('profiles').then((news) => news && showProfiles(this));
  }
  showControls() { showControls(this); }
  showCredits() { showCredits(this); }
  /** Android app only */
  showServer(notice = '') { showServer(this, notice); }
  showTracks(mode: PickMode) { showTracks(this, mode); }
  showLobby(mode: LobbyMode) { showLobby(this, mode); }
  showFunpark() { showFunpark(this); }
  /** network mode with the players of the lobby; the session ends itself */
  showNetwork() { new NetworkSession(this); }
  soundHtml() { return soundToggle(this); }
  soundActions() { return bindSound(this); }

  // ---------------------------------------------------------------- running a session

  /** Training (free riding) or a race on a piste with the players of the lobby (splitscreen with 2–4). */
  startGame(track: TrackDef, mode: Mode, discipline: Discipline = disciplineOn(track, this.prefs.discipline), ghost?: GhostRun) {
    // against a ghost the opponents stay at home
    const bots = ghost ? undefined : { count: this.prefs.bots, level: this.prefs.botLevel };
    const game = this.runGame({ track, mode, discipline, ghost, bots, single: mode === 'race' && !this.cup, players: seatedPlayers(this.prefs, this.seats) }, () => this.pause());
    game.onFinish = (results) => this.finished(game, results);
    game.honours = (results) => {
      if (mode !== 'race' || !this.prefs.ceremony) return null;
      const cup = this.cup;
      if (!cup) return raceHonour(track, discipline, results);
      // in the World Cup only at the very end, for the overall standings
      return cup.races.length + 1 === TRACKS.length ? cupHonour(discipline, [...cup.races, results]) : null;
    };
  }

  /** Fun park with the players of the lobby: points instead of times, with a list of its own on the server. */
  startPark() {
    this.cup = null;
    const game = this.runGame({ track: funpark, mode: 'race', discipline: funpark.disciplines[0], bots: { count: this.prefs.bots, level: this.prefs.botLevel }, players: seatedPlayers(this.prefs, this.seats) }, () => this.pause());
    game.onFinish = (results) => this.parkFinished(game, results);
  }

  private parkFinished(g: Game, results: RunResult[]) {
    const order = parkOrder(results.map((r) => ({ points: r.points ?? 0, dnf: r.dnf })));
    const ranked = order.map((i) => results[i]);
    const counts = (r: RunResult) => !r.dnf && !r.help && !r.bot && !r.ace && !!r.points;
    const date = new Date().toISOString().slice(0, 10);
    const runs = ranked.map((r) => (this.debug || !counts(r) ? null : { name: r.name, points: r.points ?? 0, trick: r.trick ?? '–', date }));
    // entered one after another, best first: the places stay right
    const places = runs.map((r) => (r ? addParkRun(r) : 0));
    g.pause();
    showParkResults(this, ranked, places, {
      again: { label: 'Nochmal', fn: () => {
        g.restart();
        this.resume();
      } },
      other: { label: 'Zum Eingang', fn: () => {
        this.quitGame(false);
        this.showFunpark();
      } },
      quit: { label: 'Hauptmenü', fn: () => this.quitGame() },
    });
    if (this.debug || results.some((r) => r.ace) || !results.some(counts)) return;
    this.submit(g, results, order);
  }

  /** The server rides the race again and enters it; its places appear on the open result screen. `order`: rows of that screen. */
  private submit(g: Game, results: RunResult[], order: readonly number[]) {
    const screen = this.ui.firstElementChild;
    const show = (text: (i: number) => string, jump: (i: number) => string = () => '') => {
      if (this.ui.firstElementChild === screen) order.forEach((i, k) => results[i].bot || showBoardPlace(this, k, text(i), jump(i)));
    };
    submitRace(g.submission()).then(
      (r) => show((i) => (r[i].rank ? `Rang ${r[i].rank}` : r[i].error ?? ''), (i) => (r[i].jump?.rank ? `Sprungliste Rang ${r[i].jump.rank}` : '')),
      (e: Error) => show(() => e.message),
    );
  }

  /** One player only, whoever sat in the lobby last. */
  private sitAlone() {
    for (let k = MAX_SEATS - 1; k >= 0 && this.seats.count > 1; k--) this.seats.seats[k] = null;
  }

  /** Straight from the main menu into a race: last piste, discipline, opponents, profile and device. */
  startSolo() {
    const track = trackById(this.prefs.track) ?? TRACKS[0];
    this.sitAlone();
    void this.startRace(track, disciplineOn(track, this.prefs.discipline));
  }

  /** A race from the piste choice: a single player without opponents gets the ghost he has chosen. */
  async startRace(track: TrackDef, discipline: Discipline) {
    this.prefs.track = track.id;
    this.savePrefs();
    const alone = this.seats.count <= 1 && !this.prefs.bots;
    let ghost = alone && this.prefs.ghost !== 'off' ? ownGhost(track.id, discipline) : null;
    if (alone && this.prefs.ghost === 'best') {
      const screen = this.ui.firstElementChild;
      const best = await fetchBoard(track.id, discipline).then((l) => {
        // older entries have lost their replay: the fastest one that still has it
        const first = l.find((e) => e.ghost);
        return first ? fetchGhost(first.id) : null;
      }).catch(() => null);
      // gone elsewhere in the meantime
      if (this.ui.firstElementChild !== screen) return;
      ghost = best ?? ghost;
    }
    this.startGame(track, 'race', discipline, ghost ?? undefined);
  }

  /** Race alone against an entry of the leaderboard. */
  async challenge(track: TrackDef, discipline: Discipline, id: string) {
    const screen = this.ui.firstElementChild;
    const ghost = await fetchGhost(id).catch(() => null);
    if (!ghost || this.ui.firstElementChild !== screen) return;
    this.sitAlone();
    this.startGame(track, 'race', discipline, ghost);
  }

  startCup(discipline: Discipline) {
    this.cup = { discipline, races: [] };
    this.nextCupRace();
  }

  nextCupRace() {
    const track = this.cup && TRACKS[this.cup.races.length];
    if (track) this.startGame(track, 'race', this.cup!.discipline);
  }

  /** Starts a session on a piste, whatever mode it is. */
  runGame(opts: Pick<GameOptions, 'track' | 'mode' | 'discipline' | 'players' | 'net' | 'ghost' | 'bots' | 'single'> & { conditions?: Conditions }, onPause: () => void) {
    this.backdrop.hide();
    this.game?.dispose();
    const game = new Game(this.hudLayer, {
      ...opts,
      conditions: drawConditions(opts.conditions ?? this.prefs, Math.random),
      best: bestTime(opts.track.id, opts.discipline),
      debug: this.debug,
      split2: this.prefs.split2,
      touchSteer: this.prefs.touchSteer,
    });
    this.game = game;
    // debug: reachable from the browser console
    if (this.debug) (window as unknown as { game?: Game }).game = game;
    this.ui.className = 'hidden';
    this.ui.innerHTML = '';
    this.screen = 'game';
    game.onPause = onPause;
    // a network race goes on without him; here everybody waits until the gamepad is back
    game.onPadLost = (name) => {
      const text = `Gamepad von ${name} getrennt. Am Gamepad eine Taste drücken, dann weiter.`;
      if (opts.net) for (const p of game.players) p.hud.message(text, performance.now(), 5);
      else this.pause(text);
    };
    game.onPrefsChanged = () => this.savePrefs();
    game.start();
    return game;
  }

  /** Race over: best time, medals and leaderboard; the result screen lies over the frozen scene. */
  private finished(g: Game, results: RunResult[]) {
    const counts = (r: RunResult) => !r.dnf && !r.help && !r.bot && !r.ace;
    const { track, discipline } = g.opts;
    const before = bestTime(track.id, discipline);
    // fastest first; a run with missed gates still counts (arcade rules: +3 s per gate)
    const order = results.map((_, i) => i).sort((a, b) => Number(results[a].dnf) - Number(results[b].dnf) || results[a].ms - results[b].ms);
    const ranked = order.map((i) => results[i]);
    let recordSeat = -1, newGhost = false;
    let awards: Award[] = [];
    // debug mode (tuning sliders, teleport) counts nowhere
    if (!this.debug) {
      awards = ranked.map((r) => award(this.prefs.profiles, track, discipline, r));
      this.savePrefs();
      if (awards.some((a) => a.medal)) void this.profileSync.run(this.prefs, () => this.savePrefs());
      // the children's help never sets a best time
      const best = order.find((i) => counts(results[i]));
      if (best !== undefined) {
        if (submitTime(track.id, discipline, results[best])) recordSeat = results[best].seat;
        newGhost = saveGhost(track.id, discipline, g.ghostOf(best));
      }
    }
    g.pause();
    const cup = this.cup;
    if (cup) cup.races.push(results);
    showResults(this, track, ranked, before, recordSeat, awards, cup
      ? { next: { label: 'Weiter zur Weltcup-Wertung', fn: () => showCup(this, cup) } }
      : {
        again: { label: 'Nochmal', fn: () => {
          // the new best run becomes the own ghost, or the first one to ride against
          if (newGhost && results.length === 1 && (this.prefs.ghost === 'own' || (this.prefs.ghost === 'best' && !g.opts.ghost))) return void this.startRace(track, discipline);
          g.restart();
          // the next run compares with the (possibly new) best time
          g.opts.best = bestTime(track.id, discipline);
          this.resume();
        } },
        other: { label: 'Andere Piste', fn: () => {
          this.quitGame(false);
          this.showTracks('race');
        } },
        quit: { label: 'Hauptmenü', fn: () => this.quitGame() },
      });
    // a rider with other values: the server could not ride this race again
    if (this.debug || results.some((r) => r.ace) || !results.some(counts)) return;
    this.submit(g, results, order);
  }

  private pause(notice = '') {
    const g = this.game;
    if (!g || this.screen !== 'game') return;
    g.pause();
    this.setScreen('pause', html`
      <div class="menu panel overlay">
        <h2>Pause</h2>
        ${notice ? html`<div class="notice">${notice}</div>` : ''}
        <button class="big" data-a="resume">Weiter</button>
        ${this.cup ? '' : html`<button class="big" data-a="restart">Neustart</button>`}
        <button class="big secondary" data-a="controls">Steuerung</button>
        <button class="big secondary" data-a="quit">Hauptmenü</button>
        ${soundToggle(this)}
      </div>`);
    this.ui.classList.add('dim');
    this.bind({
      ...bindSound(this),
      resume: () => this.resume(),
      restart: () => {
        g.restart();
        this.resume();
      },
      controls: () => showControls(this, () => this.pauseAgain()),
      quit: () => this.quitGame(),
    });
  }

  /** back from the controls screen opened in the pause menu */
  private pauseAgain() {
    this.screen = 'game';
    this.pause();
  }

  resume() {
    if (!this.game) return;
    this.ui.className = 'hidden';
    this.ui.innerHTML = '';
    this.screen = 'game';
    this.game.resume();
  }

  endGame() {
    this.game?.dispose();
    this.game = null;
  }

  quitGame(toMain = true) {
    this.endGame();
    if (toMain) this.showMain();
  }
}
