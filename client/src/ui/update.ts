import { isNewer, parseRelease, RELEASE_API, RELEASE_PAGE, type Release, type ServerUpdate } from '@spidi-ski/shared';
import { androidVersion, isBundled } from '../android';
import { desktopUpdate } from '../desktop';
import { fetchServerUpdate, startServerUpdate } from '../net/api';
import { html, setHtml, type SafeHtml } from './html';

const POLL_MS = 3000;
/** the helper on the host normally takes a request at once */
const HELPER_MS = 30_000;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Asks GitHub, only after a click: the game does not contact anybody on its own. */
async function fetchRelease(): Promise<Release> {
  const res = await fetch(RELEASE_API, { cache: 'no-store', referrerPolicy: 'no-referrer', headers: { accept: 'application/vnd.github+json' } }).catch(() => null);
  if (!res) throw new Error('GitHub ist nicht erreichbar.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub nimmt gerade keine Anfragen mehr an. Bitte in einer Stunde nochmals versuchen.');
  const release = res.ok ? parseRelease(await res.json().catch(() => null)) : null;
  if (!release) throw new Error('Bei GitHub ist keine Version zu finden.');
  return release;
}

const releaseLink = (text: string) => html`<a href="${RELEASE_PAGE}" target="_blank" rel="noopener">${text}</a>`;
const searchButton = (text = 'Nach Update suchen') => html`<button data-u="check">${text}</button>`;

export const updateBox = () => html`<div id="update" class="update" aria-live="polite">${searchButton()}</div>`;

/** Update button in the credits (concept M16): what it can do depends on where the game runs. */
export function bindUpdate(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>('#update')!;

  function show(content: SafeHtml) {
    if (!box.isConnected) return;
    // the pressed button disappears: keep the focus here for gamepad and keyboard
    const focused = box.contains(document.activeElement);
    setHtml(box, content);
    box.querySelector('[data-u="check"]')?.addEventListener('click', () => void check());
    if (focused) box.querySelector<HTMLElement>('button, input, a')?.focus();
  }
  const fail = (text: string) => show(html`<span class="error">${text}</span> ${searchButton('Nochmals versuchen')}`);

  async function check() {
    show(html`<span>Suche nach einer neuen Version …</span>`);
    let release: Release;
    try {
      release = await fetchRelease();
    } catch (e) {
      return fail((e as Error).message);
    }
    const install = desktopUpdate(), phone = androidVersion();
    if (install) return isNewer(release.version, __APP_VERSION__) ? offerInstaller(release, install) : upToDate(__APP_VERSION__);
    if (phone && isNewer(release.version, phone)) return offerApk(release, phone);
    if (isBundled()) return upToDate(phone ?? __APP_VERSION__);
    const server = await fetchServerUpdate().catch(() => null);
    const current = server?.current ?? __APP_VERSION__;
    if (isNewer(release.version, current)) offerServer(release, current, server);
    else upToDate(current);
  }

  const upToDate = (version: string) => show(html`<span>Version ${version} ist die neueste. ✔</span>`);

  function offerInstaller(release: Release, install: NonNullable<ReturnType<typeof desktopUpdate>>) {
    if (!release.files.windows) return show(html`<span>Version ${release.version} ist da, aber noch ohne Installer. ${releaseLink('Zum Release')}</span>`);
    show(html`<span>Version ${release.version} ist da (installiert: ${__APP_VERSION__}).</span> <button class="go" data-u="install">Jetzt installieren</button>`);
    box.querySelector('[data-u="install"]')?.addEventListener('click', async () => {
      const progress = (share: number) => show(share < 1
        ? html`<span>Lädt Version ${release.version} … ${Math.floor(share * 100)} %</span>`
        : html`<span>Die App schliesst sich, installiert Version ${release.version} und startet danach neu.</span>`);
      progress(0);
      const error = await install(progress).catch(() => 'Das Update ist fehlgeschlagen.');
      if (error) fail(error);
    });
  }

  function offerApk(release: Release, installed: string) {
    const file = release.files.android;
    if (!file) return show(html`<span>Version ${release.version} ist da, aber noch ohne APK. ${releaseLink('Zum Release')}</span>`);
    show(html`<span>Version ${release.version} ist da (installiert: ${installed}).
      <a href="${file.url}" target="_blank" rel="noopener">APK herunterladen</a>, danach die Datei öffnen und die Installation bestätigen.</span>`);
  }

  function offerServer(release: Release, current: string, server: ServerUpdate | null) {
    const news = html`Version ${release.version} ist da (auf dem Server: ${current}).`;
    if (!server?.canUpdate) return show(html`<span>${news} Aktualisieren kann, wer den Server betreibt. ${releaseLink('Zum Release')}</span>`);
    if (server.status?.state === 'waiting' || server.status?.state === 'running') return void follow(current);
    show(html`<span>${news}</span>
      <form class="opts"><label>Passwort <input class="name" type="password" autocomplete="current-password" maxlength="200" required /></label>
      <button class="go" type="submit">Server aktualisieren</button></form>`);
    box.querySelector('form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = box.querySelector('input')!.value;
      show(html`<span>Einen Moment …</span>`);
      try {
        await startServerUpdate(password);
      } catch (err) {
        return fail((err as Error).message);
      }
      void follow(current);
    });
  }

  /** Watches the helper until the server answers with another version. */
  async function follow(before: string) {
    const start = performance.now();
    while (box.isConnected) {
      // no answer: the server is just being replaced
      const now = await fetchServerUpdate().catch(() => null);
      if (!box.isConnected) return;
      if (now && now.current !== before) {
        show(html`<span>Version ${now.current} läuft. Die Seite lädt neu …</span>`);
        await pause(1500);
        location.reload();
        return;
      }
      const s = now?.status;
      if (s?.state === 'failed') return fail(`${s.text}.`);
      if (s?.state === 'done' || s?.state === 'ready') return show(html`<span>${s.text}. ✔</span>`);
      const late = s?.state === 'waiting' && performance.now() - start > HELPER_MS;
      show(html`<span>${late ? 'Der Helfer auf dem Server antwortet nicht. Läuft der Dienst spidi-ski-update.path?' : `${s?.text || 'Der Server startet das Update'} …`}</span>`);
      await pause(POLL_MS);
    }
  }

  box.querySelector('[data-u="check"]')!.addEventListener('click', () => void check());
}
