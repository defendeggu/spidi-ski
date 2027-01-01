/**
 * Trial run of the Android app on a connected device or emulator (adb):
 *   node android/smoke.mjs <test.apk> <server> [release.apk]
 * Installs the test build, checks menu, race, Back key and the way to a server and back; then installs the
 * release build and looks whether it stays alive. <server>: address of a running Spidi Ski server as the device
 * sees it (emulator: 10.0.2.2:8092). Screenshots go to android/build/. Used by .github/workflows/apps.yml.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const APP = 'io.github.defendeggu.spidiski';
const PORT = 9334;
const [testApk, server, releaseApk] = process.argv.slice(2);
const out = join(import.meta.dirname, 'build');
mkdirSync(out, { recursive: true });

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** adb sometimes never comes back (seen with the releases 1.15.0 and 1.16.0); usually it takes a few seconds */
const ADB_LIMIT = 120_000;
/** the error of a call that took too long */
class Hung extends Error {}
function run(args, encoding, limit = ADB_LIMIT) {
  try {
    return execFileSync('adb', args, { encoding, maxBuffer: 64 * 1024 * 1024, timeout: limit, killSignal: 'SIGKILL' });
  } catch (e) {
    if (e.code === 'ETIMEDOUT') throw new Hung(`adb ${args.join(' ')}: nach ${limit / 1000} s abgebrochen`);
    throw e;
  }
}
const adb = (...args) => run(args, 'utf8');
const shot = (name) => writeFileSync(join(out, `${name}.png`), run(['exec-out', 'screencap', '-p']));
const pid = () => {
  try {
    return adb('shell', 'pidof', APP).trim();
  } catch (e) {
    if (e instanceof Hung) throw e;
    return '';
  }
};
const start = () => adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`);

/** Evaluates an expression in the page of the app (DevTools protocol, test build only). */
async function evaluate(expression) {
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid()}`);
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(5000) })).json();
  const page = pages.find((p) => p.type === 'page');
  if (!page) throw new Error('keine Seite');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Die Seite antwortet nicht')), 10_000);
      ws.onerror = () => reject(new Error('Keine Verbindung zur Seite'));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      ws.onmessage = (m) => {
        const answer = JSON.parse(m.data);
        if (answer.id !== 1) return;
        clearTimeout(timer);
        if (answer.result?.exceptionDetails) reject(new Error(answer.result.exceptionDetails.exception?.description ?? 'Fehler in der Seite'));
        else resolve(answer.result?.result?.value);
      };
    });
  } finally {
    ws.close();
  }
}

/** After a restart of adb the device is "offline" for a moment: waits until it answers again. */
async function deviceBack() {
  let last = '';
  for (const end = Date.now() + ADB_LIMIT; Date.now() < end; await pause(2000)) {
    try {
      if (run(['shell', 'getprop', 'sys.boot_completed'], 'utf8', 10_000).trim() === '1') return;
      last = 'noch nicht gestartet';
    } catch (e) {
      last = e.message.trim();
    }
  }
  throw new Error(`Das Gerät kommt nach dem Neustart von adb nicht zurück: ${last}`);
}

/** The signed app in place of the test build, which has another key. */
async function tryRelease() {
  if (adb('shell', 'pm', 'list', 'packages', APP).includes(APP)) adb('uninstall', APP);
  adb('install', releaseApk);
  start();
  await pause(15_000);
  if (!pid()) throw new Error('Die fertige App läuft nicht');
  shot('release');
}

/** Repeats the expression until it is true. */
async function until(what, expression, seconds = 60) {
  let last = '';
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await pause(1000)) {
    try {
      const value = await evaluate(expression);
      if (value === true) return console.log(`✔ ${what}`);
      last = JSON.stringify(value);
    } catch (e) {
      if (e instanceof Hung) throw e;
      last = e.message;
    }
  }
  throw new Error(`${what}: ${last}`);
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const menu = `!!document.querySelector('.menu.main [data-a="server"]')`;

try {
  adb('install', '-r', testApk);
  // Android's own hint at the first full screen would take the Back key
  adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
  start();
  await until('Hauptmenü aus der App', `${menu} && location.host === 'appassets.androidplatform.net'`, 120);
  console.log(await evaluate(`navigator.userAgent + ' | ' + innerWidth + 'x' + innerHeight + ' | ' + document.querySelector('.version').textContent`));
  shot('menu');

  await click('[data-a="credits"]');
  await until('Credits mit Update-Knopf', `!!document.querySelector('#update button')`);
  adb('shell', 'input', 'keyevent', '4');
  await until('Zurück führt ins Hauptmenü', menu);

  await click('[data-a="solo"]');
  await until('Rennen mit Bild', `!!document.querySelector('canvas') && !document.querySelector('.menu') && document.getElementById('hud').childElementCount > 0`, 120);
  await pause(8000);
  shot('race');
  adb('shell', 'input', 'keyevent', '4');
  await until('Zurück macht Pause', `!!document.querySelector('#ui .menu, #ui .overlay')`);

  await evaluate(`location.assign('spidi-ski://server?url=' + encodeURIComponent('http://${server}'))`);
  await until('Spiel vom Server', `${menu} && location.host === '${server}' && fetch('/health').then((r) => r.text()).then((t) => t === 'ok')`);
  await evaluate(`location.assign('spidi-ski://offline')`);
  await until('zurück zum eigenen Spiel', `${menu} && location.host === 'appassets.androidplatform.net'`);
  await evaluate(`location.assign('spidi-ski://server?url=' + encodeURIComponent('http://${server.split(':')[0]}:9'))`);
  await until('Server weg: Meldung', `location.search === '?server=weg' && !!document.querySelector('#server-address') && !!document.querySelector('.error')`);
  shot('server');

  if (releaseApk) {
    try {
      await tryRelease();
    } catch (e) {
      // only a hanging adb gets a second chance, an app that does not run stays an error
      if (!(e instanceof Hung)) throw e;
      console.log(`WARNUNG: ${e.message}; zweiter Versuch`);
      adb('kill-server');
      await deviceBack();
      await tryRelease();
    }
    console.log('✔ Fertige App läuft');
  }
} catch (e) {
  console.log(`FEHLER: ${e.message}`);
  try {
    shot('fehler');
    console.log(adb('logcat', '-d', '-s', 'SpidiSki', 'chromium', 'AndroidRuntime').slice(-6000));
    console.log(adb('logcat', '-d', '-t', '300', '*:W').slice(-12_000));
  } catch {
    /* no device any more */
  }
  process.exit(1);
}
