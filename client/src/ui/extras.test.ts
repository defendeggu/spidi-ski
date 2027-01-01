import { afterEach, expect, it, vi } from 'vitest';

const answer = {
  on: true, looks: { aaaaaaaa: { suit: 'suit-flieger' }, bbbbbbbb: { suit: 'suit-flieger' } },
  players: [
    { id: '1', name: 'Anna', color: '', profiles: ['aaaaaaaa'], items: [{ item: 'suit-flieger', title: 'Drei Landungen', from: ['flight'] }, { item: 'aus-der-zukunft', title: '', from: [] }], open: [] },
    { id: '2', name: 'Ben', color: '', profiles: ['bbbbbbbb'], items: [], open: [{ item: 'suit-flieger', title: 'Drei Landungen', from: ['flight'], steps: [{ value: 2, min: 3 }] }] },
  ],
};
async function load(link: boolean) {
  vi.resetModules();
  const store = new Map<string, string>(), fetched = vi.fn(async () => Response.json(answer));
  vi.stubGlobal('__SPIDI_LINK__', link);
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  vi.stubGlobal('fetch', fetched);
  const extras = await import('./extras');
  await extras.refreshExtras();
  return { ...extras, fetched };
}
afterEach(() => vi.unstubAllGlobals());

it('shows what was earned and how far the rest is', async () => {
  const x = await load(true);
  expect(x.wornExtras('aaaaaaaa')).toEqual({ suit: 'suit-flieger' });
  // chosen once, but not earned
  expect(x.wornExtras('bbbbbbbb')).toBeUndefined();
  expect(x.badgeRow('aaaaaaaa')).toBe('');
  expect(String(x.extraSwatches('aaaaaaaa', 'suit'))).toContain('data-id="suit-flieger"');
  expect(String(x.extraSwatches('bbbbbbbb', 'suit'))).toContain('✈️ ●●○');
  expect(x.extraSwatches('cccccccc', 'suit')).toBe('');
});

it('announces an extra once', async () => {
  const x = await load(true), people = [{ id: 'aaaaaaaa', name: 'Anna' }];
  expect(x.newExtras(people)).toEqual([expect.stringContaining('🎁 Aus Spidi Flight: Drei Landungen')]);
  expect(x.newExtras(people)).toEqual([]);
});

it('shows badges, the favourite one next to the name, and announces every level once', async () => {
  const badge = { id: 'winter', icon: '❄️', title: 'Winter', level: 1 };
  Object.assign(answer.players[1], { badges: [badge], emblem: badge });
  const x = await load(true), people = [{ id: 'bbbbbbbb', name: 'Ben' }];
  expect(x.wornExtras('bbbbbbbb')).toEqual({ emblem: '❄️' });
  expect(String(x.badgeRow('bbbbbbbb'))).toContain('Winter <small>Bronze');
  expect(x.newExtras(people)).toEqual(['❄️ Ben hat den Badge «Winter» in Bronze.']);
  expect(x.newExtras(people)).toEqual([]);
  badge.level = 2;
  await x.refreshExtras();
  expect(x.newExtras(people)).toEqual(['❄️ Ben hat den Badge «Winter» in Silber.']);
});

it('does nothing at all in the apps', async () => {
  const x = await load(false);
  expect(x.fetched).not.toHaveBeenCalled();
  expect([x.wornExtras('aaaaaaaa'), x.extraSwatches('aaaaaaaa', 'suit'), x.newExtras([{ id: 'aaaaaaaa', name: 'Anna' }])]).toEqual([undefined, '', []]);
});

it('shows small goals as points and big ones as numbers', async () => {
  const { progress } = await load(true);
  expect([progress([{ value: 7, min: 3 }]), progress([{ value: 4, min: 25 }])]).toEqual(['●●●', '4/25']);
});

it('wears skis and suit at the same time', async () => {
  const flag = { item: 'ski-zielflagge', title: 'Drei Strecken', from: ['race'] };
  (answer.players[0].items as object[]).push(flag);
  answer.looks.aaaaaaaa = { suit: 'suit-flieger', ski: 'ski-zielflagge' } as never;
  const x = await load(true);
  expect(x.wornExtras('aaaaaaaa')).toEqual({ suit: 'suit-flieger', ski: 'ski-zielflagge' });
  expect(String(x.extraSwatches('aaaaaaaa', 'ski'))).toContain('swatch flag sel');
  expect(String(x.extraSwatches('aaaaaaaa', 'suit'))).not.toContain('zielflagge');
  expect(x.newExtras([{ id: 'aaaaaaaa', name: 'Anna' }])[1]).toContain('🎁 Aus Spidi Race: Drei Strecken. Anna hat jetzt die Ski «Zielflagge»');
});
