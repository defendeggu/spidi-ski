/**
 * Trial run of the finished app: starts it, waits for the main menu and asks its server something.
 *   node scripts/smoke.mjs                      Windows: installs release/Spidi-Ski-Setup-*.exe silently first
 *   node scripts/smoke.mjs <program> [options]  starts a program that is already there
 * Used by .github/workflows/desktop.yml. Needs nothing but Node.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
async function evaluate(page, expression) {
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  try {
    return await new Promise((resolve, reject) => {
      ws.onerror = () => reject(new Error('Keine Verbindung zum Fenster'));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      ws.onmessage = (m) => {
        const answer = JSON.parse(m.data);
        if (answer.id === 1) resolve(answer.result?.result?.value);
      };
      setTimeout(() => reject(new Error('Das Fenster antwortet nicht')), 5000).unref();
    });
  } finally {
    ws.close();
  }
}

const [program = install(), ...options] = process.argv.slice(2);
const game = spawn(program, [`--remote-debugging-port=${DEBUG_PORT}`, ...options], { stdio: 'ignore' });
let failed = '';
game.on('error', (e) => (failed = e.message));
game.on('exit', (code) => (failed ||= `Programm beendet (${code})`));

let state = null, last = 'kein Fenster';
for (const end = Date.now() + START_S * 1000; !state?.buttons && !failed && Date.now() < end; await pause(500)) {
  try {
    const pages = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
    const page = pages.find((p) => p.type === 'page');
    if (!page) continue;
    state = await evaluate(page, `(async () => ({
      url: location.origin, title: document.title,
      buttons: document.querySelectorAll('#ui button').length,
      version: document.querySelector('.version')?.textContent,
      health: await fetch('/health').then((r) => r.text()),
      board: (await fetch('/api/leaderboard?track=uebungshang&discipline=abfahrt')).status,
      bridge: typeof window.spidiDesktop?.lanHost(), node: typeof require,
    }))()`);
    last = JSON.stringify(state);
  } catch (e) {
    last = e.message;
  }
}
// the game has several processes; Windows does not end the children with their parent
if (process.platform === 'win32') {
  try {
    execFileSync('taskkill', ['/pid', String(game.pid), '/t', '/f'], { stdio: 'ignore' });
  } catch {
    /* already gone */
  }
} else game.kill();

const ok = !failed && state?.buttons > 0 && state.health === 'ok' && state.board === 200 && state.node === 'undefined' && state.bridge !== 'undefined';
console.log(ok ? `Das Hauptmenü ist da: ${last}` : `FEHLER: ${failed || last}`);
process.exit(ok ? 0 : 1);
