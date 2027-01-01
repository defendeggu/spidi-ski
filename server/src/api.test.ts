import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BOARD_SIZE, botInput, decodeInputs, encodeInputs, funpark, GHOSTS_KEPT, parkInput, PHYSICS, parseSubmission, replaySim, roundJump, Sim, timesSince, TRACKS, unpackInput, verifyRace,
  type BoardEntry, type JumpEntry, type ParkEntry, type Replay, type Submission, type SubmitResult,
} from '@spidi-ski/shared';
import { createApp } from './app';
import { JumpBoard } from './jumpBoard';
import { Leaderboard } from './leaderboard';
import { ParkBoard } from './parkBoard';

let dir = '', base = '', n = 0;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'spidi-ski-api-'));
  app = createApp({ staticDir: dir, dataDir: join(dir, 'data'), trustProxy: ['127.0.0.1'] });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
});
afterAll(async () => {
  app.hub.close();
  await new Promise((r) => app.server.close(r));
  rmSync(dir, { recursive: true, force: true });
});

/** every request from another address, so the rate limit does not get in the way */
const send = (path: string, body: unknown, headers: Record<string, string> = {}, method = 'POST') =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${n++}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const top = async () => ((await (await fetch(`${base}/api/leaderboard?track=uebungshang&discipline=abfahrt`)).json()) as { entries: BoardEntry[] }).entries;

function ride(names: string[], help = false): Submission {
  const sim = new Sim(TRACKS[0], names.length, undefined, { countdownMs: 3000, timeLimit: true, discipline: 'abfahrt', help: names.map(() => help) });
  while (!sim.done) sim.step(names.map((_, i) => botInput(sim, i, 22 - i * 4)));
  return { trackId: 'uebungshang', discipline: 'abfahrt', physics: PHYSICS, runs: names.map((name, i) => ({ name, help, ms: sim.racers[i].finishMs, inputs: encodeInputs(sim.logs[i]) })) };
}

describe('leaderboard (concept 6.3)', () => {
  it('takes a real ride, gives its ghost, which finishes in the same time', async () => {
    const sub = ride(['Mia', 'Leo']);
    const { results } = (await (await send('/api/runs', sub)).json()) as { results: SubmitResult[] };
    expect(results.map((r) => r.rank).sort()).toEqual([1, 2]);
    const list = await top();
    expect(list.map((e) => e.ms)).toEqual(sub.runs.map((r) => r.ms).sort((a, b) => a - b));
    const g = (await (await fetch(`${base}/api/ghost?id=${list[0].id}`)).json()) as BoardEntry & Replay;
    const sim = replaySim(g.trackId, g.discipline, g.lane, g.hits);
    for (const p of decodeInputs(g.inputs)!) sim.step([unpackInput(p)]);
    expect(sim.racers[0].finishMs).toBe(g.ms);
  });

  it('measures the longest jump itself and keeps the best one per name; opponents get no entry', async () => {
    const sub = ride(['Zoe', 'Bot']);
    sub.runs[1].bot = true;
    const { results } = (await (await send('/api/runs', sub)).json()) as { results: SubmitResult[] };
    const g = verifyRace(parseSubmission(sub)!);
    let step = g.next();
    while (!step.done) step = g.next();
    const m = roundJump(step.value.racers[0].bestJump);
    expect(m).toBeGreaterThan(5);
    expect(results[0].jump?.m).toBe(m);
    expect(results[0].jump?.rank).toBeGreaterThan(0);
    expect(results[1]).toMatchObject({ rank: 0, id: '' });
    expect(results[1].jump).toBeUndefined();
    const jumps = async (track: string) => fetch(`${base}/api/jumps?track=${track}`);
    const list = ((await (await jumps('uebungshang')).json()) as { entries: JumpEntry[] }).entries;
    expect(list.find((e) => e.name === 'Zoe')?.m).toBe(m);
    expect(list.some((e) => e.name === 'Bot')).toBe(false);
    expect((await jumps('__proto__')).status).toBe(400);
    // the same jump again is no new record
    const again = (await (await send('/api/runs', sub)).json()) as { results: SubmitResult[] };
    expect(again.results[0].jump).toEqual({ m, rank: 0 });
  });

  it('keeps the jump list sorted, short and across restarts', () => {
    const d = join(dir, 'spruenge');
    const b = new JumpBoard(d);
    for (let i = 0; i < BOARD_SIZE + 5; i++) b.add({ name: `F${i}`, trackId: 'felsenegg', m: 20 + i / 10, online: false });
    expect(b.add({ name: 'kurz', trackId: 'felsenegg', m: 5, online: false }).rank).toBe(0);
    expect(b.add({ name: 'f3', trackId: 'felsenegg', m: 60.04, online: true })).toEqual({ m: 60, rank: 1 });
    expect(b.top('felsenegg')).toHaveLength(BOARD_SIZE);
    expect(b.top('uebungshang')).toEqual([]);
    b.flush();
    expect(new JumpBoard(d).top('felsenegg')).toEqual(b.top('felsenegg'));
  });

  it('refuses a manipulated time, changed inputs, help and broken data', async () => {
    const before = await top();
    const sub = ride(['Cheat']);
    const faster = { ...sub, runs: [{ ...sub.runs[0], ms: sub.runs[0].ms - 1000 }] };
    const other = { ...sub, runs: [{ ...sub.runs[0], inputs: encodeInputs(Array(4000).fill(0x80)) }] };
    for (const s of [faster, other, ride(['Kind'], true)]) {
      const { results } = (await (await send('/api/runs', s)).json()) as { results: SubmitResult[] };
      expect(results[0]).toMatchObject({ rank: 0, id: '' });
    }
    expect((await send('/api/runs', '{')).status).toBe(400);
    expect((await send('/api/runs', { ...sub, physics: 0 })).status).toBe(400);
    expect((await send('/api/runs', 'x'.repeat(1024 * 1024 + 10)).catch(() => ({ status: 413 }))).status).toBe(413);
    expect((await send('/api/runs', sub, { origin: 'https://example.com' })).status).toBe(403);
    expect((await send('/api/runs', sub, { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await fetch(`${base}/api/ghost?id=../leaderboard`)).status).toBe(404);
    expect((await fetch(`${base}/api/leaderboard?track=__proto__`)).status).toBe(400);
    expect(await top()).toEqual(before);
  });

  it('limits changes per address', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 16; i++) codes.push((await send('/api/runs', '{', { 'x-forwarded-for': '10.9.9.9' })).status);
    expect(codes[0]).toBe(400);
    expect(codes.at(-1)).toBe(429);
  });

  it('keeps the best ride per name, the best 50, and ghosts only for the first ones', () => {
    const d = join(dir, 'voll');
    const b = new Leaderboard(d);
    const run = (name: string, ms: number) => b.add({ name, ms, trackId: 'felsenegg', discipline: 'superg', splits: [], missed: 0, online: false, replay: { lane: 0, inputs: '' } });
    for (let i = 0; i < 60; i++) run(`Fahrer ${i}`, 90_000 - i * 10);
    expect(run('fahrer 59', 95_000).rank).toBe(0);
    expect(run('Fahrer 59', 50_000).rank).toBe(1);
    expect(run('Langsam', 99_000).rank).toBe(0);
    const list = b.top('felsenegg', 'superg');
    expect(list).toHaveLength(BOARD_SIZE);
    expect(list.filter((e) => e.ghost)).toEqual(list.slice(0, GHOSTS_KEPT));
    expect(readdirSync(join(d, 'replays'))).toHaveLength(GHOSTS_KEPT);
    b.flush();
    expect(new Leaderboard(d).top('felsenegg', 'superg')).toEqual(list);
  });

  it('times from before a course was set anew stay in the file, but do not count', () => {
    const d = mkdtempSync(join(dir, 'neu-')), file = join(d, 'leaderboard.json');
    const old = (discipline: string, id: string, trackId = 'chuenisbaergli') => ({ id: `00000000-0000-4000-8000-00000000000${id}`, name: 'Alt', trackId, discipline, ms: 61000, splits: [], missed: 0, date: '2026-12-24', online: false, physics: timesSince('chuenisbaergli', 'riesenslalom') - 1, ghost: false });
    writeFileSync(file, JSON.stringify({ version: 1, entries: [old('riesenslalom', '1'), old('schlitten', '2', 'uebungshang')] }));
    const b = new Leaderboard(d);
    expect(b.top('chuenisbaergli', 'riesenslalom')).toEqual([]);
    // the sledge rides as before
    expect(b.top('uebungshang', 'schlitten')).toHaveLength(1);
    expect(b.add({ name: 'Alt', trackId: 'chuenisbaergli', discipline: 'riesenslalom', ms: 75000, splits: [], missed: 0, online: false, replay: { lane: 0, inputs: '', hits: [] } }).rank).toBe(1);
    b.flush();
    expect(b.top('chuenisbaergli', 'riesenslalom').map((e) => e.ms)).toEqual([75000]);
    expect(readFileSync(file, 'utf8')).toContain('000000000001');
  });

  it('starts with a damaged file and keeps it', () => {
    const d = mkdtempSync(join(dir, 'defekt-'));
    writeFileSync(join(d, 'leaderboard.json'), '{"entries":[');
    expect(new Leaderboard(d).top('felsenegg', 'superg')).toEqual([]);
    expect(readFileSync(join(d, 'leaderboard.json.defekt'), 'utf8')).toBe('{"entries":[');
  });
});

describe('leaderboard of the fun park (concept M21)', () => {
  const list = async () => ((await (await fetch(`${base}/api/park`)).json()) as { entries: ParkEntry[] }).entries;
  /** two players and an opponent, as the game submits them */
  function tricks(names: [string, string], help = false): { sub: Submission; points: number[] } {
    const sim = new Sim(funpark, 3, undefined, { countdownMs: 3000, timeLimit: true, bots: 1, help: [help, false, false] });
    while (!sim.done) sim.step([parkInput(sim, 0, 'mittel', 4), parkInput(sim, 1, 'stark', 5), parkInput(sim, 2, 'leicht', 6)]);
    const run = (name: string, i: number) => ({ name, help: help && i === 0, ms: sim.racers[i].finishMs, inputs: encodeInputs(sim.logs[i]), ...(i === 2 ? { bot: true } : {}) });
    return { sub: { trackId: 'funpark', discipline: 'abfahrt', physics: PHYSICS, runs: [...names, 'Flocke'].map(run) }, points: sim.skiers.map((s) => s.trick!.score) };
  }
  const post = async (sub: Submission) => ((await (await send('/api/runs', sub)).json()) as { results: SubmitResult[] }).results;

  it('counts the points itself, best run per name, no opponents, nothing on the lists of the pistes', async () => {
    const { sub, points } = tricks(['Mia', 'Leo']);
    const results = await post(sub);
    expect(points[0]).not.toBe(points[1]);
    expect(results.map((r) => r.rank)).toEqual(points[0] > points[1] ? [1, 2, 0] : [2, 1, 0]);
    const now = await list();
    expect(now.map((e) => e.points)).toEqual(points.slice(0, 2).sort((a, b) => b - a));
    expect(now.every((e) => e.trick.length > 1 && !e.online)).toBe(true);
    // the same run again is no improvement
    expect((await post(sub)).every((r) => r.rank === 0 && r.error)).toBe(true);
    expect(await list()).toEqual(now);
    expect((await fetch(`${base}/api/leaderboard?track=funpark&discipline=abfahrt`)).status).toBe(400);
    expect((await fetch(`${base}/api/jumps?track=funpark`)).status).toBe(400);
  });

  it('refuses help and a run that was changed', async () => {
    const before = await list();
    const { sub } = tricks(['Kind', 'Zoe'], true);
    sub.runs[1].ms -= 500;
    expect((await post(sub)).map((r) => r.rank)).toEqual([0, 0, 0]);
    expect(await list()).toEqual(before);
  });

  it('stays sorted, short and across restarts; broken entries are left out', () => {
    const d = mkdtempSync(join(dir, 'park-'));
    const b = new ParkBoard(d);
    for (let i = 0; i < BOARD_SIZE + 5; i++) b.add({ name: `F${i}`, points: 1000 + i * 10, trick: '360', online: false });
    expect(b.add({ name: 'wenig', points: 20, online: false }).rank).toBe(0);
    expect(b.add({ name: 'nichts', points: 0, online: false })).toMatchObject({ rank: 0, error: 'Keine Punkte' });
    expect(b.add({ name: 'f9', points: 9000, trick: 'Backflip', online: true }).rank).toBe(1);
    expect(b.top()).toHaveLength(BOARD_SIZE);
    b.flush();
    const file = join(d, 'park.json');
    expect(new ParkBoard(d).top()).toEqual(b.top());
    writeFileSync(file, JSON.stringify({ entries: [null, 3, { id: 'x', name: 'A', points: 'viel' }, { id: 'y', name: 'B', points: 50 }] }));
    expect(new ParkBoard(d).top()).toMatchObject([{ name: 'B', points: 50, trick: '–' }]);
  });
});

describe('profiles on the server (concept 6.4)', () => {
  const p = { id: 'abcdef12-1', name: 'Mia', look: { suit: 1, helmet: 0, ski: 2, small: true, female: false }, help: true, medals: {} };
  it('stores, updates and deletes them', async () => {
    const list = async () => ((await (await fetch(`${base}/api/profiles`)).json()) as { profiles: unknown[] }).profiles;
    expect((await send('/api/profiles', p)).status).toBe(200);
    expect((await send('/api/profiles', { ...p, name: 'Mia 2' })).status).toBe(200);
    expect((await send('/api/profiles', { ...p, id: '..' })).status).toBe(400);
    expect(await list()).toEqual([{ ...p, name: 'Mia 2' }]);
    expect((await send('/api/profiles', { id: p.id }, {}, 'DELETE')).status).toBe(200);
    expect(await list()).toEqual([]);
    app.api.flushSync();
    expect(existsSync(join(dir, 'data', 'profiles.json'))).toBe(true);
  });

  it('keeps the better medals of two devices', async () => {
    const [x, y] = ['lauberhorn:abfahrt', 'streif:abfahrt'];
    await send('/api/profiles', { ...p, medals: { [x]: 3 } });
    await send('/api/profiles', { ...p, name: 'Mia 3', medals: { [x]: 1, [y]: 2 } });
    expect(app.api.profiles()).toMatchObject([{ name: 'Mia 3', medals: { [x]: 3, [y]: 2 } }]);
    await send('/api/profiles', { id: p.id }, {}, 'DELETE');
  });

  it('copies the old file once before the devices begin to merge', () => {
    const dataDir = mkdtempSync(join(dir, 'abgleich-')), file = join(dataDir, 'profiles.json');
    writeFileSync(file, '[1]');
    createApp({ staticDir: dir, dataDir }).hub.close();
    expect(existsSync(`${file}.vor-abgleich`)).toBe(false);
    createApp({ staticDir: dir, dataDir, syncProfiles: true }).hub.close();
    writeFileSync(file, '[2]');
    createApp({ staticDir: dir, dataDir, syncProfiles: true }).hub.close();
    expect(readFileSync(`${file}.vor-abgleich`, 'utf8')).toBe('[1]');
  });

  it('knows extras only with a hub, and never for the apps', async () => {
    const get = (agent = 'Firefox') => fetch(`${base}/api/spidi`, { headers: { 'user-agent': agent } }).then((r) => r.json());
    const look = { profile: p.id, slot: 'suit', item: 'suit-flieger' };
    expect(await get()).toEqual({ on: false });
    expect((await send('/api/spidi/look', look)).status).toBe(404);
    let earned = false;
    app.api.connect({ changed() {}, state: () => ({ on: true, players: [], looks: {} }), choose: () => earned });
    expect(await get()).toMatchObject({ on: true });
    expect(await get('Chrome SpidiSkiApp/1.19.0')).toEqual({ on: false });
    expect((await send('/api/spidi/look', look)).status).toBe(403);
    earned = true;
    expect((await send('/api/spidi/look', look)).status).toBe(200);
    expect((await send('/api/spidi/look', { ...look, item: 5 })).status).toBe(400);
  });

  it('can be switched off', async () => {
    const off = createApp({ staticDir: dir, dataDir: join(dir, 'aus'), profiles: false });
    await new Promise<void>((r) => off.server.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(off.server.address() as { port: number }).port}/api/profiles`;
    expect(await (await fetch(url)).json()).toEqual({ enabled: false, profiles: [] });
    expect((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) })).status).toBe(403);
    off.hub.close();
    off.server.close();
  });
});
