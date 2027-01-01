import { GEAR, MAX_PROFILES, medalPoints, NAME_LENGTH, seatLook, cleanName, withEmblem, type Profile } from '@spidi-ski/shared';
import { fetchProfiles, removeProfile, storeProfile } from '../net/api';
import { cssColor, suitColor } from '../render/skierModel';
import type { App } from './app';
import { badgeRow, extraSwatches, wearExtra, wornExtras } from './extras';
import { html } from './html';

const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const count = (p: Profile, m: number) => Object.values(p.medals).filter((x) => x === m).length;
export const medalIcons = (p: Profile) => `🥇 ${count(p, 3)}  🥈 ${count(p, 2)}  🥉 ${count(p, 1)}`;

/** Player profiles (concept 6.4) of this browser; on request also kept on the server for other devices. */
export function showProfiles(app: App, notice = '') {
  const list = app.prefs.profiles;
  app.backdrop.show();
  app.setScreen('profiles', html`
    <div class="menu panel wide">
      <h2>Profile</h2>
      <p class="hint">Name, Anzug und Medaillen für jeden Spieler. In der Lobby wählt man sein Profil. Medaillen schalten Anzüge, Helme und Ski frei.</p>
      ${notice ? html`<div class="notice">${notice}</div>` : ''}
      <div class="tracks">
        ${list.map((p) => html`<button class="track-pick" data-a="edit" data-id="${p.id}"><b><i class="dot" style="background:${cssColor(suitColor({ ...p.look, extras: wornExtras(p.id) }))}"></i> ${withEmblem(p.name, wornExtras(p.id)?.emblem)}</b><span>${medalIcons(p)}</span><small>${p.help ? 'mit Hilfe' : ''}</small></button>`)}
        ${list.length < MAX_PROFILES ? html`<button class="track-pick" data-a="new" autofocus><b>+ Neues Profil</b><span>Für jedes Familienmitglied eines.</span></button>` : ''}
      </div>
      <div class="row"><button data-a="back">Zurück</button>${app.profileSync.active ? '' : html`<button data-a="load">Vom Server holen</button>`}</div>
    </div>`);
  app.bind({
    back: () => app.showMain(),
    new: () => {
      const p: Profile = { id: newId(), name: `Fahrer ${list.length + 1}`, look: seatLook(list.length), help: false, medals: {} };
      list.push(p);
      app.savePrefs();
      editProfile(app, p);
    },
    edit: (el) => {
      const p = list.find((x) => x.id === el.dataset.id);
      if (p) editProfile(app, p);
    },
    load: () => {
      fetchProfiles().then(
        (r) => app.screen === 'profiles' && chooseFromServer(app, r.enabled, r.profiles),
        (e: Error) => app.screen === 'profiles' && showProfiles(app, e.message),
      );
    },
  });
}

function chooseFromServer(app: App, enabled: boolean, profiles: Profile[]) {
  if (!enabled || !profiles.length) return showProfiles(app, enabled ? 'Auf dem Server sind noch keine Profile.' : 'Dieser Server speichert keine Profile.');
  app.setScreen('profiles-server', html`
    <div class="menu panel wide">
      <h2>Vom Server holen</h2>
      <p class="hint">Ein Profil, das es hier schon gibt, wird durch den Stand vom Server ersetzt. Die besseren Medaillen bleiben.</p>
      <div class="tracks">${profiles.map((p) => html`<button class="track-pick" data-a="take" data-id="${p.id}"><b><i class="dot" style="background:${cssColor(suitColor(p.look))}"></i> ${p.name}</b><span>${medalIcons(p)}</span></button>`)}</div>
      <div class="row"><button data-a="back">Zurück</button></div>
    </div>`);
  app.bind({
    back: () => showProfiles(app),
    take: (el) => {
      const p = profiles.find((x) => x.id === el.dataset.id);
      if (!p) return;
      const here = app.prefs.profiles.findIndex((x) => x.id === p.id);
      if (here >= 0) {
        for (const [k, m] of Object.entries(app.prefs.profiles[here].medals)) if (m > (p.medals[k] ?? 0)) p.medals[k] = m;
        app.prefs.profiles[here] = p;
      } else app.prefs.profiles.push(p);
      app.savePrefs();
      showProfiles(app, `${p.name} ist jetzt auf diesem Gerät.`);
    },
  });
}

const GEAR_LABEL = { suit: 'Anzug', helmet: 'Helm', ski: 'Ski' } as const;

function editProfile(app: App, p: Profile, notice = '', confirm = false) {
  const points = medalPoints(p);
  const row = (k: 'suit' | 'helmet' | 'ski') => html`<div class="gear"><span>${GEAR_LABEL[k]}</span>${GEAR[k].map((g, i) =>
    html`<button class="swatch ${p.look[k] === i && !(k !== 'helmet' && wornExtras(p.id)?.[k]) ? 'sel' : ''} ${g.pattern ?? ''}" style="background:${cssColor(g.color)}" data-a="gear" data-k="${k}" data-i="${i}"
      title="${g.need > points ? `${g.name}: ab ${g.need} Medaillenpunkten` : g.name}" aria-label="${GEAR_LABEL[k]} ${g.name}" ${g.need > points ? html`disabled` : ''}>${g.need > points ? '🔒' : ''}</button>`)}${k === 'helmet' ? '' : extraSwatches(p.id, k)}</div>`;
  app.setScreen('profile-edit', html`
    <div class="menu panel wide">
      <h2>Profil</h2>
      ${notice ? html`<div class="notice">${notice}</div>` : ''}
      <label class="opts">Name <input class="name" data-a="name" maxlength="${NAME_LENGTH}" value="${p.name}" /></label>
      ${(['suit', 'helmet', 'ski'] as const).map(row)}
      <div class="toggle"><span>Figur:</span><button class="${p.look.small ? '' : 'sel'}" data-a="big">gross</button><button class="${p.look.small ? 'sel' : ''}" data-a="small">klein</button>
        <button class="${p.look.female ? 'sel' : ''}" data-a="female">weiblich</button><button class="${p.look.female ? '' : 'sel'}" data-a="male">männlich</button></div>
      <div class="toggle"><span>Hilfe für Kinder:</span><button class="${p.help ? '' : 'sel'}" data-a="helpOff">aus</button><button class="${p.help ? 'sel' : ''}" data-a="helpOn">an</button></div>
      <p>${medalIcons(p)} · <b>${points}</b> Medaillenpunkte <span class="hint">(Gold 3, Silber 2, Bronze 1 pro Piste und Disziplin)</span></p>
      ${badgeRow(p.id)}
      <div class="row">
        <button data-a="back" autofocus>Fertig</button>
        ${app.profileSync.active ? '' : html`<button data-a="store" title="Damit es auch auf anderen Geräten zur Wahl steht">Auf dem Server sichern</button>`}
        <button data-a="delete">${confirm ? 'Wirklich löschen?' : 'Löschen'}</button>
      </div>
    </div>`);
  const wear = (slot: string, item: string | null) => {
    const show = (text = '') => app.screen === 'profile-edit' && editProfile(app, p, text);
    wearExtra(p.id, slot, item).then(() => show(), (e: Error) => show(e.message));
  };
  const change = (fn: (el: HTMLElement) => void) => (el: HTMLElement) => {
    fn(el);
    app.savePrefs();
    editProfile(app, p);
  };
  app.bind({
    back: () => app.showProfiles(),
    name: (el) => {
      p.name = cleanName((el as HTMLInputElement).value) || p.name;
      app.savePrefs();
    },
    gear: change((el) => {
      const k = el.dataset.k as 'suit' | 'helmet' | 'ski';
      p.look[k] = Number(el.dataset.i);
      // the normal gear again instead of the extra
      if (k !== 'helmet' && wornExtras(p.id)?.[k]) wear(k, null);
    }),
    extra: (el) => wear(el.dataset.slot!, el.dataset.id!),
    big: change(() => (p.look.small = false)),
    small: change(() => (p.look.small = true)),
    female: change(() => (p.look.female = true)),
    male: change(() => (p.look.female = false)),
    helpOff: change(() => (p.help = false)),
    helpOn: change(() => (p.help = true)),
    store: () => {
      const show = (text: string) => app.screen === 'profile-edit' && editProfile(app, p, text);
      storeProfile(p).then(() => show('Gesichert. Alle, die diesen Server öffnen, können das Profil holen.'), (e: Error) => show(e.message));
    },
    delete: () => {
      if (!confirm) return editProfile(app, p, 'Das Profil und seine Medaillen werden gelöscht, auch auf dem Server.', true);
      app.prefs.profiles = app.prefs.profiles.filter((x) => x !== p);
      app.prefs.seatProfile = app.prefs.seatProfile.map((id) => (id === p.id ? null : id));
      app.savePrefs();
      showProfiles(app);
      removeProfile(p.id).catch(() => app.screen === 'profiles' && showProfiles(app, 'Hier gelöscht. Der Server war nicht erreichbar, dort bleibt es, falls es gesichert war.'));
    },
  });
}
