import { DEFAULT_PORT, parseServerAddress } from '@spidi-ski/shared';
import { isBundled, openBundled, openServer } from '../android';
import type { App } from './app';
import { html } from './html';

const KEY = 'spidi-ski.server';

/** Android app: the address of the own server for network mode, leaderboard and profiles (concept M16). */
export function showServer(app: App, notice = '') {
  if (!isBundled()) {
    app.setScreen('server', html`
      <div class="menu panel">
        <h2>Server</h2>
        <p>Verbunden mit <b>${location.host}</b>. Netzwerk, Rangliste und Profile kommen von dort.</p>
        <div class="row"><button data-a="back">Zurück</button><button data-a="offline">Ohne Server spielen</button></div>
      </div>`);
    app.bind({ back: () => app.showMain(), offline: () => openBundled() });
    return;
  }
  app.setScreen('server', html`
    <div class="menu panel">
      <h2>Server</h2>
      <p>Allein und zu mehreren am selben Gerät geht es ohne Server. Für Netzwerk, Rangliste und Profile braucht es den Rechner, auf dem Spidi Ski läuft: die Windows-App oder Docker im gleichen Netz.</p>
      ${notice ? html`<div class="error">${notice}</div>` : ''}
      <form class="opts" id="server-form">
        <label>Adresse <input class="name" id="server-address" type="text" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="200" placeholder="192.168.1.20:${DEFAULT_PORT}" value="${localStorage.getItem(KEY) ?? ''}" /></label>
      </form>
      <p class="hint">Die Windows-App zeigt die Adresse unter «Netzwerk». Namen, Einstellungen und Bestzeiten speichert das Gerät für jeden Server getrennt.</p>
      <div class="row"><button data-a="back">Zurück</button><button class="go" data-a="connect">Verbinden ▶</button></div>
    </div>`);
  const connect = () => {
    const text = app.ui.querySelector<HTMLInputElement>('#server-address')!.value;
    const origin = parseServerAddress(text, DEFAULT_PORT);
    if (!origin) return showServer(app, 'Das ist keine gültige Adresse. Beispiel: 192.168.1.20');
    localStorage.setItem(KEY, text.trim());
    openServer(origin);
  };
  app.ui.querySelector('#server-form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    connect();
  });
  app.bind({ back: () => app.showMain(), connect });
}
