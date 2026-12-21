import type { TrackDef } from '@spidi-ski/shared';
import { audio } from '../audio/audio';
import { Game } from '../game';
import { input } from '../input/input';
import { Backdrop } from './backdrop';
import { html, setHtml, type SafeHtml } from './html';
import { MenuNav } from './menuNav';
import { showControls, showCredits, showMain, showTracks } from './menus';
import { savePrefs } from './prefs';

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

  constructor() {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.nav = new MenuNav(this.ui, () => this.screen !== 'game');
    // `?track=<id>` jumps straight onto a piste (development)
    const direct = /[?&]track=([a-z0-9-]+)/.exec(location.search)?.[1];
    if (direct) showTracks(this, direct);
    else this.showMain();
  }

  savePrefs() {
    savePrefs(this.prefs);
  }

  setScreen(name: string, content: SafeHtml) {
    this.screen = name;
    this.ui.className = '';
    setHtml(this.ui, content);
    this.nav.focusFirst();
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
  showTracks() { showTracks(this); }

  // ---------------------------------------------------------------- running a session

  /** Free training on a piste (M1): one player on keyboard 1 and the first gamepad. */
  startTraining(track: TrackDef) {
    this.backdrop.hide();
    this.game?.dispose();
    const game = new Game(this.hudLayer, { track, debug: this.debug, players: [{ name: this.prefs.name, slot: { keys: 0, pad: 0 } }] });
    this.game = game;
    this.ui.className = 'hidden';
    this.ui.innerHTML = '';
    this.screen = 'game';
    game.onPause = () => this.pause();
    game.onPrefsChanged = () => this.savePrefs();
    game.start();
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
      </div>`);
    this.ui.classList.add('dim');
    this.bind({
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

  private resume() {
    if (!this.game) return;
    this.ui.className = 'hidden';
    this.ui.innerHTML = '';
    this.screen = 'game';
    this.game.resume();
  }

  quitGame() {
    this.game?.dispose();
    this.game = null;
    this.showMain();
  }
}
