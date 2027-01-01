import { NET, shownName } from '@spidi-ski/shared';
import { audio } from '../audio/audio';
import { gamepads, input } from '../input/input';
import { isPlayStation } from '../input/padMapping';
import { availableDevices, deviceKey, deviceLabel, deviceOf, MAX_SEATS, type Device } from '../input/seats';
import { isTouchDevice, requestTilt } from '../input/touch';
import { cssColor, suitColor } from '../render/skierModel';
import { cheats } from '../cheats';
import type { App } from './app';
import { html } from './html';
import type { PickMode } from './menus';
import { chooseProfile, freeProfiles, seatPlayer } from './players';

/** A second press of the join button continues, but not right after joining (double presses). */
const CONTINUE_AFTER_MS = 400;

export type LobbyMode = PickMode | 'network' | 'funpark';
const TITLES: Record<LobbyMode, string> = { race: 'Rennen', training: 'Training', cup: 'Weltcup', network: 'Netzwerk', funpark: 'Funpark' };

/**
 * Local lobby (concept 5.4): every device that presses its button takes the next free seat (colour,
 * name, figure); ○ / B or Backspace leaves again. Pressing the button once more, Start / Options or
 * "Weiter" goes on to the piste choice. The lobby polls the devices itself (the menu navigation is off
 * here, ✕ joins instead of clicking).
 */
export function showLobby(app: App, mode: LobbyMode) {
  const seats = app.seats;
  const max = mode === 'network' ? NET.maxPerClient : MAX_SEATS;
  // more players than the network allows per device: the last ones step back
  for (let i = MAX_SEATS - 1; i >= 0 && seats.count > max; i--) seats.seats[i] = null;
  const joinedAt = new Map<number, number>();
  input.clearPressed();
  input.syncPads();
  const touch = isTouchDevice();

  const padPlaces = () => gamepads().flatMap((p, i) => (p ? [i] : []));
  const devices = () => availableDevices(padPlaces(), touch);
  const labelOf = (d: Device) => {
    const pad = d.kind === 'pad' ? gamepads()[d.index] : undefined;
    return deviceLabel(d, pad && isPlayStation(pad) ? 'PlayStation-Pad' : 'Gamepad');
  };
  /** the choice of the controls of a seat; a gamepad that was unplugged stays visible until something else is chosen */
  const deviceChoice = (seat: number, d: Device) => {
    const all = devices(), gone = !deviceOf(deviceKey(d), all);
    return html`<select class="seat-device ${gone ? 'gone' : ''}" data-a="device" data-seat="${seat}" aria-label="Steuerung Spieler ${seat + 1}">
      ${gone ? html`<option value="" selected>${labelOf(d)} (nicht verbunden)</option>` : ''}
      ${all.map((x) => {
        const other = seats.indexOf(x);
        return html`<option value="${deviceKey(x)}" ${other === seat ? html`selected` : ''}>${labelOf(x)}${other >= 0 && other !== seat ? ` ⇄ Spieler ${other + 1}` : ''}</option>`;
      })}
    </select>`;
  };

  let shownPads = '';
  const render = () => {
    const n = seats.count;
    shownPads = padPlaces().join();
    const spare = seats.unused(devices());
    const cards = seats.seats.map((d, i) => {
      const who = seatPlayer(app.prefs, i);
      const color = cssColor(suitColor(who.look));
      if (!d && n >= max) return '';
      if (!d) return html`<div class="seat free" style="--c:${color}"><b>Frei</b><small>Enter · Leertaste · ✕ / A${touch ? ' · Tippen' : ''}</small>
        ${spare ? html`<button class="seat-help" data-a="add" data-seat="${i}">+ Spieler</button>` : html`<small>Für mehr Spieler ein Gamepad anschliessen</small>`}</div>`;
      return html`<div class="seat taken" style="--c:${color}">
        <i class="seat-suit"></i>
        ${who.profile || who.ace ? html`<b>${shownName(who)}</b>` : html`<input class="name" data-a="name" data-seat="${i}" maxlength="16" value="${who.name}" aria-label="Name Spieler ${i + 1}" />`}
        ${app.prefs.profiles.length || cheats.odi ? html`<button class="seat-help" data-a="profile" data-seat="${i}" title="Nächstes Profil">${who.profile || who.ace ? 'Profil wechseln' : 'Gast · Profil wählen'}</button>` : ''}
        <label class="seat-controls"><small>Steuerung</small>${deviceChoice(i, d)}</label>
        <button class="seat-help ${app.prefs.help[i] ? 'sel' : ''}" data-a="help" data-seat="${i}" aria-pressed="${app.prefs.help[i] ? 'true' : 'false'}"
          title="Für Kinder: lenkt sanft zur Ideallinie, keine Stürze. Zählt nicht als Bestzeit.">Hilfe ${app.prefs.help[i] ? 'an' : 'aus'}</button>
        <button class="seat-leave" data-a="leave" data-seat="${i}" title="Austreten">✕ Austreten</button>
      </div>`;
    });
    app.setScreen('lobby', html`
      <div class="menu panel wide lobby">
        <h2>${TITLES[mode]} · Spieler${mode === 'network' ? ' an diesem Gerät' : ''}</h2>
        <p class="hint">Jeder drückt seine Taste zum Beitreten: <kbd>Enter</kbd> (Pfeiltasten), <kbd>Leertaste</kbd> (WASD),
          ✕ / A am Gamepad${touch ? ', oder unten tippen' : ''}. Austreten mit ○ / B oder <kbd>Rücktaste</kbd>.
          Nochmals drücken oder Start: weiter. Unter <b>Steuerung</b> wählt jeder sein Gerät. <b>Hilfe</b> ist für Kinder: Lenkhilfe und keine Stürze.</p>
        <div class="seats">${cards}</div>
        ${n === 2 ? html`<div class="toggle split"><span>2 Spieler:</span>
          <button class="${app.prefs.split2 === 'stacked' ? 'sel' : ''}" data-a="split" data-id="stacked">übereinander</button>
          <button class="${app.prefs.split2 === 'side' ? 'sel' : ''}" data-a="split" data-id="side">nebeneinander</button></div>` : ''}
        ${n === 1 ? html`<p class="hint">Wer allein fährt, kann alle Geräte benutzen. Die Wahl der Steuerung zählt ab 2 Spielern.</p>` : ''}
        ${n === 3 ? html`<p class="hint">Bei 3 Spielern zeigt das vierte Feld den Führenden von oben und den Stand.</p>` : ''}
        <div class="row">
          <button data-a="back">Zurück</button>
          ${touch && n < max ? html`<button class="big" data-a="touch">Hier tippen zum Beitreten</button>` : ''}
          <button class="go" data-a="go" ${n === 0 ? html`disabled` : ''}>Weiter ▶</button>
        </div>
      </div>`);
    // a name or a list must not get the keys on its own: Enter and Space are for joining
    const active = document.activeElement as HTMLElement | null;
    if (active && ['INPUT', 'SELECT'].includes(active.tagName)) active.blur();
    app.bind({
      name: (el) => {
        const seat = Number(el.dataset.seat);
        const v = (el as HTMLInputElement).value.trim().slice(0, 16);
        app.prefs.names[seat] = v || `Spieler ${seat + 1}`;
        app.savePrefs();
      },
      profile: (el) => {
        // guest → first profile → … → guest; the ones of the other seats are left out
        const seat = Number(el.dataset.seat);
        const now = app.prefs.seatProfile[seat];
        const taken = seats.seats.flatMap((s, i) => (s && i !== seat ? [app.prefs.seatProfile[i]] : []));
        const free = freeProfiles(app.prefs, seat, taken);
        chooseProfile(app.prefs, seat, free[(free.indexOf(now) + 1) % free.length]);
        app.savePrefs();
        render();
      },
      help: (el) => {
        const seat = Number(el.dataset.seat);
        app.prefs.help[seat] = !app.prefs.help[seat];
        app.savePrefs();
        render();
      },
      device: (el) => {
        const d = deviceOf((el as HTMLSelectElement).value, devices());
        if (d) choose(Number(el.dataset.seat), d);
      },
      add: (el) => {
        const d = seats.unused(devices());
        if (d && seats.count < max) choose(Number(el.dataset.seat), d);
      },
      leave: (el) => {
        const d = seats.seats[Number(el.dataset.seat)];
        if (d) leave(d);
      },
      split: (el) => {
        app.prefs.split2 = el.dataset.id === 'side' ? 'side' : 'stacked';
        app.savePrefs();
        render();
      },
      touch: () => {
        if (app.prefs.touchSteer === 'tilt') void requestTilt();
        press({ kind: 'touch' });
      },
      back: () => close(() => app.showMain()),
      go: () => go(),
    });
  };

  const join = (d: Device) => {
    if (seats.count >= max) return;
    const seat = seats.join(d);
    if (seat < 0) return;
    joinedAt.set(seat, performance.now());
    audio.menuOk();
    render();
  };
  const choose = (seat: number, d: Device) => {
    if (d.kind === 'touch' && app.prefs.touchSteer === 'tilt') void requestTilt();
    if (!seats.assign(seat, d)) return;
    audio.menuOk();
    render();
  };
  const leave = (d: Device) => {
    if (seats.leave(d) < 0) return;
    audio.menuMove();
    render();
  };
  /** the join button: joins, or goes on when the device sits already */
  const press = (d: Device) => {
    const seat = seats.indexOf(d);
    if (seat < 0) join(d);
    else if (performance.now() - (joinedAt.get(seat) ?? 0) > CONTINUE_AFTER_MS) go();
  };
  const go = () => {
    if (seats.count === 0) return;
    audio.menuOk();
    close(() => (mode === 'network' ? app.showNetwork() : mode === 'funpark' ? app.showFunpark() : app.showTracks(mode)));
  };

  // Space and Enter join here: they must not click the focused button as well
  const keys = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT') return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') e.preventDefault();
  };
  window.addEventListener('keydown', keys, true);

  let raf = 0;
  const close = (next: () => void) => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keys, true);
    next();
  };
  const poll = () => {
    raf = requestAnimationFrame(poll);
    if (app.screen !== 'lobby') {
      close(() => {});
      return;
    }
    // a gamepad was plugged in or out: the choices change (not while someone is typing a name)
    if (padPlaces().join() !== shownPads && document.activeElement?.tagName !== 'INPUT') render();
    if (input.consume(['Enter', 'NumpadEnter', 'ControlRight'])) press({ kind: 'keys', index: 0 });
    if (input.consume(['Space'])) press({ kind: 'keys', index: 1 });
    if (input.consume(['Backspace'])) {
      const k = seats.lastKeyboard();
      if (k) leave(k);
    }
    if (input.consume(['Escape'])) close(() => app.showMain());
    padPlaces().forEach((i) => {
      const d: Device = { kind: 'pad', index: i };
      if (input.consumePad(i, 'push')) press(d);
      if (input.consumePad(i, 'back')) {
        if (seats.indexOf(d) >= 0) leave(d);
        else if (seats.count === 0) close(() => app.showMain());
      }
      if (input.consumePad(i, 'pause')) go();
    });
  };
  render();
  raf = requestAnimationFrame(poll);
}
