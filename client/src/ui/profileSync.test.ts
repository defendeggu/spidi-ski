import { DEFAULT_LOOK, type Profile } from '@spidi-ski/shared';
import { afterEach, expect, it, vi } from 'vitest';
import { parsePrefs } from './prefs';
import { ProfileSync, reconcile, settingsOf } from './profileSync';

const make = (id: string, o: Partial<Profile> = {}): Profile => ({ id, name: id, look: { ...DEFAULT_LOOK }, help: false, medals: {}, ...o });
const device = (profiles: Profile[], agreed: Profile[] = []) => ({ profiles, seatProfile: [profiles[0]?.id ?? null, null, null, null], synced: Object.fromEntries(agreed.map((p) => [p.id, settingsOf(p)])) });
const M = 'lauberhorn:abfahrt';

it('brings new profiles to both sides', () => {
  const d = device([make('a')]);
  expect(reconcile(d, [make('b')]).map((p) => p.id)).toEqual(['a']);
  expect(d.profiles.map((p) => p.id)).toEqual(['a', 'b']);
});

it('never loses a medal, whoever has the better one', () => {
  const here = device([make('a', { medals: { [M]: 3 } })]);
  expect(reconcile(here, [make('a', { medals: { [M]: 1, x: 2 } })])).toHaveLength(1);
  expect(here.profiles[0].medals).toEqual({ [M]: 3, x: 2 });
  expect(reconcile(here, [make('a', { medals: { [M]: 3, x: 2 } })])).toEqual([]);
});

it('takes the name from the side that has changed it', () => {
  const old = make('a', { name: 'Alt' }), list = [make('a', { name: 'Alt' })], there = device(list, [old]);
  expect(reconcile(there, [make('a', { name: 'Neu' })])).toEqual([]);
  // the same object: an open screen goes on with it
  expect(list[0].name).toBe('Neu');
  const here = device([make('a', { name: 'Hier' })], [old]);
  expect(reconcile(here, [old]).map((p) => p.name)).toEqual(['Hier']);
});

it('deletes what was deleted elsewhere, but not for an empty server', () => {
  const a = make('a'), b = make('b'), d = device([a, b], [a, b]);
  expect(reconcile(d, [b])).toEqual([]);
  expect(d.profiles).toEqual([b]);
  expect(d.seatProfile[0]).toBeNull();
  expect(reconcile(d, [])).toEqual([b]);
  expect(d.profiles).toEqual([b]);
});

afterEach(() => vi.unstubAllGlobals());
const serve = (answer: () => unknown) => {
  vi.stubGlobal('location', { host: 'localhost' });
  const calls = vi.fn(async (_path: string, init?: RequestInit) => (init?.method === 'POST' ? Response.json({}) : Response.json(answer())));
  vi.stubGlobal('fetch', calls);
  return calls;
};

it('leaves everything alone unless the server asks for it, and without a server', async () => {
  const prefs = parsePrefs(null), sync = new ProfileSync();
  prefs.profiles.push(make('aaaaaaaa'));
  const calls = serve(() => ({ enabled: true, profiles: [make('bbbbbbbb')] }));
  expect(await sync.run(prefs, () => {})).toBe(false);
  expect([sync.active, prefs.profiles.length, calls.mock.calls.length]).toEqual([false, 1, 1]);
  serve(() => { throw new Error('weg'); });
  expect(await sync.run(prefs, () => {})).toBe(false);
  expect(prefs.profiles).toHaveLength(1);
});

it('sends and fetches with a Docker server, and remembers it over a reload', async () => {
  const prefs = parsePrefs(null), sync = new ProfileSync();
  prefs.profiles.push(make('aaaaaaaa'));
  const calls = serve(() => ({ enabled: true, sync: true, profiles: [make('bbbbbbbb')] }));
  expect(await sync.run(prefs, () => {})).toBe(true);
  expect(calls.mock.calls.filter(([, i]) => i?.method === 'POST')).toHaveLength(1);
  expect(Object.keys(parsePrefs(JSON.stringify(prefs)).synced).sort()).toEqual(['aaaaaaaa', 'bbbbbbbb']);
});
