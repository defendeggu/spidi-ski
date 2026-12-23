import type { Discipline, TrackDef } from '@spidi-ski/shared';
import { audio } from '../audio/audio';
import { Game, type GameOptions, type RunResult } from '../game';
import { input } from '../input/input';
import { Backdrop } from './backdrop';
import { bestTime, submitTime } from './bestTimes';
import { Seats } from '../input/seats';
import { showLobby, type LobbyMode } from './lobby';
import { html, setHtml, type SafeHtml } from './html';
import { MenuNav } from './menuNav';
import { bindSound, setVolume, showControls, showCredits, soundToggle, showMain, showResults, showTracks, type Mode } from './menus';
import { NetworkSession } from './network';
import { DEFAULT_PREFS, savePrefs } from './prefs';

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
  /** who plays on this device (lobby, concept 5.4); kept between races */
  readonly seats = new Seats();

  constructor() {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    audio.setVolume(this.prefs.volume);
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
      if (document.hidden && net) audio.stopRide();
      else if (document.hidden) this.pause();
      else if (net && !this.game?.paused) audio.startRide();
    });
    // the lobby reads the gamepads itself (✕ joins there instead of clicking)
    this.nav = new MenuNav(this.ui, () => this.screen !== 'game' && this.screen !== 'lobby');
    // `?track=<id>` jumps straight onto a piste for training, `?race=<id>` into a race (development)
    const direct = /[?&](track|race)=([a-z0-9-]+)/.exec(location.search);
    if (direct) showTracks(this, direct[1] === 'race' ? 'race' : 'training', direct[2]);
    else this.showMain();
  }

  savePrefs() {
    savePrefs(this.prefs);
  }

  setScreen(name: string, content: SafeHtml) {
    this.screen = name;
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

  showMain() { showMain(this); }
  showControls() { showControls(this); }
  showCredits() { showCredits(this); }
  showTracks(mode: Mode) { showTracks(this, mode); }
  showLobby(mode: LobbyMode) { showLobby(this, mode); }
  /** network mode with the players of the lobby; the session ends itself */
  showNetwork() { new NetworkSession(this); }
  soundHtml() { return soundToggle(this); }
  soundActions() { return bindSound(this); }

  // ---------------------------------------------------------------- running a session

  /**
   * Training (free riding) or a race on a piste with the players of the lobby (splitscreen with 2–4).
   * Without a lobby (`?race=`) one player drives with keyboard 1, the first gamepad and touch.
   * Only the downhill is raced so far (concept 3.1).
   */
  startGame(track: TrackDef, mode: Mode) {
    const discipline: Discipline = 'abfahrt';
    const seated = this.seats.count ? this.seats.players() : [{ seat: 0, slot: { keys: 0, pad: 0, touch: true } }];
    const game = this.runGame({
      track, mode, discipline,
      players: seated.map((p) => ({ name: this.prefs.names[p.seat], slot: p.slot, seat: p.seat, help: this.prefs.help[p.seat] })),
    }, () => this.pause());
    game.onFinish = (results) => this.finished(track, discipline, results);
  }

  /** Starts a session on a piste, whatever mode it is. */
  runGame(opts: Pick<GameOptions, 'track' | 'mode' | 'discipline' | 'players' | 'net'>, onPause: () => void) {
    this.backdrop.hide();
    this.game?.dispose();
    const game = new Game(this.hudLayer, {
      ...opts,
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
    game.onPrefsChanged = () => this.savePrefs();
    game.start();
    return game;
  }

  /** Race over: store a new best time, show the result screen over the frozen scene. */
  private finished(track: TrackDef, discipline: Discipline, results: RunResult[]) {
    const g = this.game;
    if (!g) return;
    const before = bestTime(track.id, discipline);
    // fastest first; a run with missed gates still counts (arcade rules: +3 s per gate)
    const ranked = [...results].sort((a, b) => Number(a.dnf) - Number(b.dnf) || a.ms - b.ms);
    // debug mode (tuning sliders, teleport) and the children's help never set a best time
    const recordSeat = this.debug ? -1 : ranked.find((r) => !r.dnf && !r.help && submitTime(track.id, discipline, { ms: r.ms, splits: r.splits, name: r.name }))?.seat ?? -1;
    g.pause();
    showResults(this, track, ranked, before, recordSeat, {
      again: () => {
        g.restart();
        // the next run compares with the (possibly new) best time
        g.opts.best = bestTime(track.id, discipline);
        this.resume();
      },
      other: () => {
        this.quitGame(false);
        this.showTracks('race');
      },
      quit: () => this.quitGame(),
    });
  }

  private pause() {
    const g = this.game;
    if (!g || this.screen !== 'game') return;
    g.pause();
    this.setScreen('pause', html`
      <div class="menu panel overlay">
        <h2>Pause</h2>
        <button class="big" data-a="resume">Weiter</button>
        <button class="big" data-a="restart">Neustart</button>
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
