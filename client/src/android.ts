/**
 * Android app (android/): a WebView that carries the game with it. It is recognised by its user agent. The page
 * talks to it only through addresses of the scheme spidi-ski:// (see MainActivity.java), there is no other bridge.
 */

/** version of the installed app, null in a browser */
export const androidVersion = () => /\bSpidiSkiApp\/(\d+\.\d+\.\d+)\b/.exec(navigator.userAgent)?.[1] ?? null;

/** the game from the app itself, without a server behind it (MainActivity.HOST) */
export const isBundled = () => location.host === 'appassets.androidplatform.net';

/** opens the game of a server; the app returns to its own game with ?server=weg if nobody answers */
export const openServer = (origin: string) => location.assign(`spidi-ski://server?url=${encodeURIComponent(origin)}`);
export const openBundled = () => location.assign('spidi-ski://offline');
export const serverFailed = () => isBundled() && new URLSearchParams(location.search).get('server') === 'weg';
