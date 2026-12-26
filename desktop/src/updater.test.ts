import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { download, findUpdate, type Fetch } from './updater';

const body = Buffer.alloc(300_000, 'spidi');
const name = 'Spidi-Ski-Setup-1.10.0.exe';
const file = { name, url: `https://github.com/defendeggu/spidi-ski/releases/download/v1.10.0/${name}`, size: body.length, sha256: createHash('sha256').update(body).digest('hex') };
const release = { tag_name: 'v1.10.0', assets: [{ name, size: file.size, digest: `sha256:${file.sha256}`, browser_download_url: file.url }] };
const answers = (data: string | Buffer<ArrayBuffer>, status = 200): Fetch => async () => new Response(data, { status });

let dir = '';
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'spidi-ski-updater-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('update of the Windows app', () => {
  it('finds the installer only for a newer version', async () => {
    const get = answers(JSON.stringify(release));
    expect(await findUpdate('1.9.1', get)).toEqual(file);
    expect(await findUpdate('1.10.0', get)).toBeNull();
    expect(await findUpdate('1.11.0', get)).toBeNull();
  });
  it('says what is wrong with GitHub', async () => {
    await expect(findUpdate('1.9.1', async () => { throw new Error(); })).rejects.toThrow('nicht erreichbar');
    await expect(findUpdate('1.9.1', answers('{}', 403))).rejects.toThrow('403');
    await expect(findUpdate('1.9.1', answers(JSON.stringify({ ...release, assets: [] })))).rejects.toThrow('keinen Installer');
  });
  it('loads the installer, checks it and empties the folder first', async () => {
    const target = join(dir, 'update'), shares: number[] = [];
    await download(file, target, answers(body), () => {});
    writeFileSync(join(target, 'alt.exe'), 'alt');
    const path = await download(file, target, answers(body), (s) => shares.push(s));
    expect(readFileSync(path).equals(body)).toBe(true);
    expect(existsSync(join(target, 'alt.exe'))).toBe(false);
    expect(shares.at(-1)).toBe(0.99);
  });
  it('keeps nothing that is changed, cut off, too long or missing', async () => {
    const changed = Buffer.from(body);
    changed[5] ^= 1;
    for (const get of [answers(changed), answers(body.subarray(1)), answers(Buffer.concat([body, body])), answers('weg', 404)]) {
      await expect(download(file, join(dir, 'update'), get, () => {})).rejects.toThrow('nicht vollständig');
      expect(existsSync(join(dir, 'update'))).toBe(false);
    }
  });
});
