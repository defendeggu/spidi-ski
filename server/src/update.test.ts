import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ServerUpdate } from '@spidi-ski/shared';
import { version } from '../package.json';
import { createApp } from './app';
import type { UpdateOptions } from './update';

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'spidi-ski-update-'));
  for (const d of ['data', 'update', 'scripts', 'bin']) mkdirSync(join(dir, d));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const request = () => existsSync(join(dir, 'data/update-request'));
const status = (raw: unknown) => writeFileSync(join(dir, 'update/status.json'), typeof raw === 'string' ? raw : JSON.stringify(raw));

describe('update of the server from the credits', () => {
  async function withServer(update: UpdateOptions | undefined, fn: (base: string) => Promise<void>) {
    const app = createApp({ staticDir: dir, dataDir: join(dir, 'data'), update });
    await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
    try {
      await fn(`http://127.0.0.1:${(app.server.address() as { port: number }).port}`);
    } finally {
      app.hub.close();
      await new Promise((r) => app.server.close(r));
    }
  }
  const info = async (base: string) => (await (await fetch(`${base}/api/update`)).json()) as ServerUpdate;
  const ask = (base: string, password: unknown, headers = {}) =>
    fetch(`${base}/api/update`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ password }) });
  const on = () => ({ password: 'sehr-geheim', statusDir: join(dir, 'update') });

  it('is off without a password, with a short one and without the helper', async () => {
    const off = async (base: string) => {
      expect(await info(base)).toEqual({ current: version, canUpdate: false, status: null });
      for (const p of ['', 'kurz', 'sehr-geheim', undefined]) expect((await ask(base, p)).status).toBe(403);
      expect(request()).toBe(false);
    };
    await withServer(on(), off);
    status({ state: 'ready', version: '', text: '' });
    await withServer(undefined, off);
    await withServer({ ...on(), password: 'kurz' }, off);
    status('kein JSON');
    await withServer(on(), off);
  });

  it('leaves a request only for the right password from its own page', async () => {
    status({ state: 'ready', version: '', text: 'da' });
    await withServer(on(), async (base) => {
      expect((await info(base)).status?.state).toBe('ready');
      for (const p of ['falsch-falsch', '', null, ['sehr-geheim'], { length: 11 }]) expect((await ask(base, p)).status).toBe(403);
      expect((await ask(base, 'sehr-geheim', { origin: 'http://evil.example' })).status).toBe(403);
      expect(request()).toBe(false);
      const res = await ask(base, 'sehr-geheim');
      expect(res.status).toBe(200);
      expect(((await res.json()) as ServerUpdate).status?.state).toBe('waiting');
      expect(readFileSync(join(dir, 'data/update-request'), 'utf8')).toBe('');
    });
  });

  it('limits how often a password can be tried', async () => {
    status({ state: 'ready', version: '', text: '' });
    await withServer(on(), async (base) => {
      let last = 0;
      for (let i = 0; i < 15; i++) last = (await ask(base, `falsch-${i}`)).status;
      expect(last).toBe(429);
    });
  });
});

const tool = (name: string) => process.platform !== 'win32' && spawnSync(name, ['--version'], { stdio: 'ignore' }).status === 0;

// the build stage of the container has no bash: the helper runs on the host
describe.skipIf(!['bash', 'flock', 'git'].every(tool))('update helper on the host', () => {
  /** stand-ins for docker, curl and git, which only write down what they were asked */
  function setup({ latest = 'v1.10.0', running = '1.9.1', starts = true, builds = true } = {}) {
    copyFileSync(join(import.meta.dirname, '../../scripts/update-docker.sh'), join(dir, 'scripts/update-docker.sh'));
    writeFileSync(join(dir, 'version'), running);
    const stub = (name: string, body: string) => {
      writeFileSync(join(dir, 'bin', name), `#!/usr/bin/env bash\necho "${name} $*" >> "${dir}/log"\n${body}\n`);
      chmodSync(join(dir, 'bin', name), 0o755);
    };
    stub('curl', `case "$*" in *releases/latest*) printf %s "https://github.com/defendeggu/spidi-ski/releases/tag/${latest}" ;; *) printf '{"current":"%s","canUpdate":true}' "$(cat "${dir}/version")" ;; esac`);
    stub('git', 'mkdir -p "${@: -1}"');
    stub('docker', `case "$1" in port) echo 0.0.0.0:18092 ;; build) ${builds ? 'true' : 'exit 1'} ;; compose) case "$*" in *src/docker-compose.yml*) ${starts ? `printf %s "${latest.slice(1)}" > "${dir}/version"` : 'true'} ;; esac ;; esac`);
    writeFileSync(join(dir, 'data/update-request'), '');
  }
  function run() {
    const r = spawnSync('bash', [join(dir, 'scripts/update-docker.sh'), 'run'], { encoding: 'utf8', env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, HEALTH_TRIES: '1' } });
    return { code: r.status, log: readFileSync(join(dir, 'log'), 'utf8'), status: JSON.parse(readFileSync(join(dir, 'update/status.json'), 'utf8')) as { state: string; version: string } };
  }

  it('builds the newest release and starts it', () => {
    setup();
    const r = run();
    expect(r).toMatchObject({ code: 0, status: { state: 'done', version: '1.10.0' } });
    expect(r.log).toMatch(/git .*--branch v1\.10\.0 https:\/\/github\.com\/defendeggu\/spidi-ski\.git/);
    expect(r.log).toContain('docker tag spidi-ski:latest spidi-ski:previous');
    expect(request()).toBe(false);
  });

  it('never installs an older or the same version', () => {
    for (const running of ['1.10.0', '1.11.0']) {
      setup({ running });
      const r = run();
      expect(r).toMatchObject({ code: 0, status: { state: 'done', version: running } });
      expect(r.log).not.toContain('docker build');
      expect(request()).toBe(false);
    }
  });

  it('goes back to the old version if the new one does not start', () => {
    setup({ starts: false });
    const r = run();
    expect(r).toMatchObject({ code: 1, status: { state: 'failed' } });
    expect(r.log).toMatch(/docker tag spidi-ski:previous spidi-ski:latest\ndocker compose .*-f \S+\/docker-compose\.yml up -d --no-build\n$/);
  });

  it('leaves the server alone if the build fails or the tag is strange', () => {
    setup({ builds: false });
    expect(run()).toMatchObject({ code: 1, status: { state: 'failed' } });
    setup({ latest: 'v1.0.0;id' });
    const r = run();
    expect(r).toMatchObject({ code: 1, status: { state: 'failed' } });
    expect(r.log).not.toContain('docker compose');
  });

  it('removes only the link if the request is one', () => {
    setup({ running: '1.10.0' });
    writeFileSync(join(dir, 'wichtig'), 'bleibt');
    rmSync(join(dir, 'data/update-request'));
    execFileSync('ln', ['-s', join(dir, 'wichtig'), join(dir, 'data/update-request')]);
    run();
    expect(request()).toBe(false);
    expect(readFileSync(join(dir, 'wichtig'), 'utf8')).toBe('bleibt');
  });
});
