import { existsSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app';

let port = 0;
let root = '';
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'spidi-ski-app-'));
  const dist = join(root, 'dist');
  mkdirSync(join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Spidi Ski</title>');
  writeFileSync(join(dist, 'assets', 'app.js'), 'console.log("spidi");\n'.repeat(200));
  // big and incompressible, so an abort hits a running download
  writeFileSync(join(dist, 'assets', 'big.js'), randomBytes(3_000_000).toString('base64'));
  // a sibling folder whose name starts like the static folder
  mkdirSync(join(root, 'dist-secret'));
  writeFileSync(join(root, 'dist-secret', 'secret.txt'), 'geheim');
  app = createApp({ staticDir: dist, dataDir: join(root, 'data') });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  port = (app.server.address() as { port: number }).port;
});

afterAll(async () => {
  await new Promise((r) => app.server.close(r));
  rmSync(root, { recursive: true, force: true });
});

/** Raw request (fetch would normalise the paths we want to send). */
function raw(path: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers, method }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('http server', () => {
  it('answers /health and malformed URLs with 400 instead of crashing', async () => {
    const h = await raw('/health');
    expect(h.status).toBe(200);
    expect(h.body.toString()).toBe('ok');
    expect((await raw('/%E0%A4%A')).status).toBe(400);
  });

  it('serves the client and falls back to index.html', async () => {
    const r = await raw('/irgendwo');
    expect(r.status).toBe(200);
    expect(r.body.toString()).toContain('Spidi Ski');
  });

  it('never serves files outside the static folder', async () => {
    const r = await raw('/..%2fdist-secret/secret.txt');
    expect(r.status).toBe(403);
    expect(r.body.toString()).not.toContain('geheim');
  });

  it('answers 404 for a missing build file instead of the start page', async () => {
    const r = await raw('/assets/alt-1234.js');
    expect(r.status).toBe(404);
    expect(r.body.toString()).not.toContain('<!doctype');
  });

  // /proc exists on Linux only (CI and Docker)
  it.skipIf(!existsSync('/proc/self/fd'))('closes the file when the browser aborts the download', async () => {
    const abort = (gzip: boolean) =>
      new Promise<void>((resolve, reject) => {
        const s = connect(port, '127.0.0.1', () => s.write(`GET /assets/big.js HTTP/1.1\r\nHost: x\r\n${gzip ? 'Accept-Encoding: gzip\r\n' : ''}\r\n`));
        s.once('data', () => {
          s.destroy();
          resolve();
        });
        s.once('error', reject);
      });
    for (let i = 0; i < 2000; i += 20) await Promise.all(Array.from({ length: 20 }, (_, k) => abort(k % 2 === 0)));
    const open = () =>
      readdirSync('/proc/self/fd').filter((fd) => {
        try {
          return readlinkSync(`/proc/self/fd/${fd}`).endsWith('big.js');
        } catch {
          return false;
        }
      }).length;
    for (let i = 0; i < 50 && open() > 0; i++) await new Promise((r) => setTimeout(r, 50));
    expect(open()).toBe(0);
    expect((await raw('/health')).status).toBe(200);
  }, 60_000);

  it('refuses other methods than GET and HEAD', async () => {
    expect((await raw('/', {}, 'POST')).status).toBe(405);
    expect((await raw('/', {}, 'HEAD')).status).toBe(200);
  });

  it('compresses text, sends ETags and 304s, and a strict CSP without WebAssembly', async () => {
    const r = await raw('/assets/app.js', { 'accept-encoding': 'gzip' });
    expect(r.status).toBe(200);
    expect(r.headers['content-encoding']).toBe('gzip');
    expect(gunzipSync(r.body).toString()).toContain('spidi');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toContain("script-src 'self';");
    expect(r.headers['cache-control']).toContain('immutable');
    const again = await raw('/assets/app.js', { 'accept-encoding': 'gzip', 'if-none-match': String(r.headers.etag) });
    expect(again.status).toBe(304);
  });
});
