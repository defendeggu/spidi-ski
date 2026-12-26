/**
 * Trial run of the finished app: starts it, waits for the main menu and asks its server something.
 *   node scripts/smoke.mjs                      Windows: installs release/Spidi-Ski-Setup-*.exe silently first and
 *                                               tries the update from the credits at the end
 *   node scripts/smoke.mjs <program> [options]  starts a program that is already there
 * Used by .github/workflows/apps.yml. Needs nothing but Node.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const DEBUG_PORT = 9333;
const START_S = 60;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function install() {
  const release = join(import.meta.dirname, '../release');
  const setup = readdirSync(release).find((f) => /^Spidi-Ski-Setup-.*\.exe$/.test(f));
  if (!setup) throw new Error('Kein Installer in desktop/release');
  const dir = join(mkdtempSync(join(tmpdir(), 'spidi-ski-')), 'app');
  // NSIS: /D must be the last argument and must not be quoted
  const r = spawnSync(join(release, setup), ['/S', `/D=${dir}`], { windowsVerbatimArguments: true, timeout: 180_000 });
  if (r.error || r.status !== 0) throw new Error(`Installation fehlgeschlagen (${r.error?.message ?? r.status})`);
  console.log(`Installiert: ${setup}`);
  return join(dir, 'Spidi Ski.exe');
}

/** Evaluates an expression in the game window (DevTools protocol). */
async function evaluate(page, expression, timeout = 5000) {
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  try {
    return await new Promise((resolve, reject) => {
      ws.onerror = () => reject(new Error('Keine Verbindung zum Fenster'));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      ws.onmessage = (m) => {
        const answer = JSON.parse(m.data);
        if (answer.id === 1) resolve(answer.result?.result?.value);
      };
      setTimeout(() => reject(new Error('Das Fenster antwortet nicht')), timeout).unref();
    });
  } finally {
    ws.close();
  }
}

const ownInstall = process.argv.length < 3;
const [program = install(), ...options] = process.argv.slice(2);

function start() {
  const game = spawn(program, [`--remote-debugging-port=${DEBUG_PORT}`, ...options], { stdio: 'ignore' });
  const run = { game, failed: '' };
  game.on('error', (e) => (run.failed = e.message));
  game.on('exit', (code) => (run.failed ||= `Programm beendet (${code})`));
  return run;
}

/** Waits until the main menu is there and returns what the page knows, or an error text. */
async function mainMenu(run) {
  let last = 'kein Fenster';
  for (const end = Date.now() + START_S * 1000; !run.failed && Date.now() < end; await pause(500)) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
      const page = pages.find((p) => p.type === 'page');
      if (!page) continue;
      const state = await evaluate(page, `(async () => ({
        url: location.origin, title: document.title,
        buttons: document.querySelectorAll('#ui button').length,
        version: document.querySelector('.version')?.textContent,
        health: await fetch('/health').then((r) => r.text()),
        board: (await fetch('/api/leaderboard?track=uebungshang&discipline=abfahrt')).status,
        serverUpdate: (await (await fetch('/api/update')).json()).canUpdate,
        bridge: typeof window.spidiDesktop?.lanHost(), update: typeof window.spidiDesktop?.update, node: typeof require,
      }))()`);
      last = JSON.stringify(state);
      if (state?.buttons) return { page, state, last };
    } catch (e) {
      last = e.message;
    }
  }
  return { last: run.failed || last };
}

function stop(game) {
  // the game has several processes; Windows does not end the children with their parent
  if (process.platform !== 'win32') return void game.kill();
  try {
    execFileSync('taskkill', ['/pid', String(game.pid), '/t', '/f'], { stdio: 'ignore' });
  } catch {
    /* already gone */
  }
}

/**
 * The update for real: the installed app is made to believe it is version 0.x, then it has to load the newest
 * release from GitHub, install it over itself and start again. Returns an error text or ''.
 */
async function tryUpdate() {
  const asar = join(dirname(program), 'resources/app.asar');
  const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'));
  // same length, so the archive stays valid
  const old = version.replace(/^\d+/, (n) => '0'.repeat(n.length));
  const find = (v) => new RegExp(`"version":\\s*"${v.replaceAll('.', '\\.')}"`);
  const data = readFileSync(asar, 'latin1');
  if (!find(version).test(data)) return 'Version in app.asar nicht gefunden';
  writeFileSync(asar, data.replace(find(version), (m) => m.replace(version, old)), 'latin1');

  const run = start();
  const { page, last } = await mainMenu(run);
  if (!page) return `Start vor dem Update: ${last}`;
  const error = await evaluate(page, `window.spidiDesktop.update((s) => (window.lastShare = s)).then((e) => ({ e, share: window.lastShare }))`, 300_000);
  // shared addresses of the build machines: GitHub sometimes refuses them, that says nothing about the app
  if (/\((403|429)\)/.test(error?.e ?? '')) {
    console.log(`::warning::Update nicht geprüft: ${error.e}`);
    stop(run.game);
    return '';
  }
  if (!error || error.e !== null || error.share !== 1) return `Update: ${JSON.stringify(error)}`;
  for (const end = Date.now() + 180_000; Date.now() < end; await pause(2000)) {
    let now = null;
    try {
      now = /"version":\s*"(\d+\.\d+\.\d+)"/.exec(readFileSync(asar, 'latin1'))?.[1];
    } catch {
      continue; // just being replaced
    }
    const running = execFileSync('tasklist', ['/fi', 'imagename eq Spidi Ski.exe', '/nh'], { encoding: 'utf8' }).includes('Spidi Ski.exe');
    if (run.failed && now && now !== old && running) {
      console.log(`Das Update hat ${old} durch ${now} ersetzt und die App neu gestartet.`);
      return '';
    }
  }
  return 'Der Installer hat die App nicht ersetzt oder nicht neu gestartet';
}

const run = start();
const { state, last } = await mainMenu(run);
const ok = !run.failed && state?.health === 'ok' && state.board === 200 && state.serverUpdate === false && state.node === 'undefined'
  && state.bridge !== 'undefined' && state.update === 'function';
stop(run.game);
console.log(ok ? `Das Hauptmenü ist da: ${last}` : `FEHLER: ${last}`);
let error = '';
if (ok && ownInstall) {
  await pause(3000);
  error = await tryUpdate();
  if (error) console.log(`FEHLER: ${error}`);
}
process.exit(ok && !error ? 0 : 1);
