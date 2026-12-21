import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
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
  // a sibling folder whose name starts like the static folder
  mkdirSync(join(root, 'dist-secret'));
  writeFileSync(join(root, 'dist-secret', 'secret.txt'), 'geheim');
  app = createApp({ staticDir: dist });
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
