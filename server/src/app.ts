import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { pipeline } from 'node:stream';
import { extname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { createGzip } from 'node:zlib';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { WebSocketServer } from 'ws';
import { createApi } from './api';
import type { UpdateOptions } from './kit/updateServer';
import { clientIp, Hub, LIMITS, sameOrigin } from './hub';
import { fromLan } from './lan';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.md': 'text/markdown; charset=utf-8',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};
/** text formats worth compressing (models and images are already compact) */
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.md']);

/** No WebAssembly needed: the ski physics is plain TypeScript (concept 7.1). GitHub only for the update check in the credits. */
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss: https://api.github.com; media-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
};

export interface AppOptions {
  staticDir: string;
  /** folder of the permanent data (leaderboard, replays, profiles) */
  dataDir: string;
  /** offer to keep player profiles on the server */
  profiles?: boolean;
  /** the devices keep their profiles in step with the server on their own (Docker) */
  syncProfiles?: boolean;
  /** addresses of the own reverse proxy, whose X-Forwarded-For is believed */
  trustProxy?: string[];
  /** update from the credits (Docker only) */
  update?: UpdateOptions;
}

/**
 * HTTP server (static client, health check) and the WebSocket of the network mode at /ws; not yet
 * listening. Taken from Spidi Race / Spidi Run.
 */
export function createApp({ staticDir, dataDir, profiles = true, syncProfiles, trustProxy = [], update }: AppOptions) {
  const api = createApi({ dataDir, profiles, syncProfiles, ip: (req) => clientIp(req, trustProxy), update });

  function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string) {
    let file = normalize(join(staticDir, pathname));
    // the resolved file must stay inside the static folder (no sibling folders with the same prefix)
    const rel = relative(staticDir, file);
    if (rel.startsWith('..') || isAbsolute(rel)) {
      res.writeHead(403, SECURITY_HEADERS).end();
      return;
    }
    if (!existsSync(file) || statSync(file).isDirectory()) {
      // a missing build file is a real 404: an old tab after an update must not get HTML as JavaScript
      if (/^\/assets\//.test(pathname)) {
        res.writeHead(404, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end('Nicht gefunden');
        return;
      }
      file = join(staticDir, 'index.html');
    }
    if (!existsSync(file)) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' })
        .end('Client nicht gebaut – bitte "npm run build" ausführen oder im Dev-Modus Port 5173 verwenden.');
      return;
    }
    const st = statSync(file);
    const ext = extname(file);
    const gzip = COMPRESSIBLE.has(ext) && st.size > 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}${gzip ? '-gz' : ''}"`;
    const headers: Record<string, string> = {
      ...SECURITY_HEADERS,
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      'cache-control': relative(staticDir, file).startsWith(`assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      etag,
      'last-modified': st.mtime.toUTCString(),
      vary: 'Accept-Encoding',
    };
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers).end();
      return;
    }
    if (gzip) headers['content-encoding'] = 'gzip';
    else headers['content-length'] = String(st.size);
    if (req.method === 'HEAD') {
      res.writeHead(200, headers).end();
      return;
    }
    const stream = createReadStream(file);
    // unreadable, or too many open files: answer instead of crashing on an unhandled error
    stream.once('error', () => {
      if (!res.headersSent) res.writeHead(503, SECURITY_HEADERS).end();
    });
    stream.once('open', () => {
      if (res.destroyed) {
        stream.destroy();
        return;
      }
      res.writeHead(200, headers);
      // pipeline closes the file when the browser aborts the download (pipe() would leave it open)
      const done = () => {};
      if (gzip) pipeline(stream, createGzip(), res, done);
      else pipeline(stream, res, done);
    });
  }

  const server = createServer((req, res) => {
    if (!fromLan(req)) {
      res.writeHead(403, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', connection: 'close' })
        .end('Spidi Ski läuft nur im Heimnetz.');
      return;
    }
    let url: URL, pathname: string;
    try {
      url = new URL(req.url ?? '/', 'http://localhost');
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400, SECURITY_HEADERS).end();
      return;
    }
    if (pathname === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      return;
    }
    if (pathname.startsWith('/api/')) {
      api.handle(req, res, url).catch((e) => {
        console.error('[api]', e);
        if (!res.headersSent) res.writeHead(500, SECURITY_HEADERS);
        res.end();
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, SECURITY_HEADERS).end();
      return;
    }
    try {
      serveStatic(req, res, pathname);
    } catch {
      // the file vanished between two checks
      if (!res.headersSent) res.writeHead(500, SECURITY_HEADERS);
      res.end();
    }
  });

  const hub = new Hub(api.addNetRace);
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.messageBytes, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    if (!fromLan(req)) return refuse('403 Forbidden');
    if (!/^\/ws(\?|$)/.test(req.url ?? '')) return refuse('404 Not Found');
    if (!sameOrigin(req)) return refuse('403 Forbidden');
    const ip = clientIp(req, trustProxy);
    if (!hub.accepts(ip)) return refuse('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => hub.add(ws, ip));
  });

  return { server, hub, api };
}
