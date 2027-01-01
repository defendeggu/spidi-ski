import { expect, it } from 'vitest';
import { DEFAULT_LOOK, distinctLooks, hubFacts, mergeMedals, parseLook, parseProfile, shownName, suitOf, type Look } from './index';

const flyer = { ...DEFAULT_LOOK, suit: 2, extras: { suit: 'suit-flieger' } };

it('keeps the better medals of two devices', () => {
  expect(mergeMedals({ a: 1, b: 3 }, { a: 2, b: 1, c: 1 })).toEqual({ a: 2, b: 3, c: 1 });
});

it('reports points, medals and pistes to the Spidi Hub', () => {
  expect(hubFacts({ medals: { 'x:abfahrt': 3, 'x:superg': 1, 'y:abfahrt': 2 } })).toEqual({ points: 6, medals: 3, gold: 1, tracks: 2 });
});

it('reads extras from the network, but never into a profile', () => {
  expect(parseLook(flyer)).toEqual(flyer);
  expect(suitOf(parseLook(flyer)).name).toBe('Flieger');
  for (const suit of ['gibt-es-nicht', 'toString', 5, null]) expect(parseLook({ ...flyer, extras: { suit } })).toEqual({ ...DEFAULT_LOOK, suit: 2 });
  expect(parseProfile({ id: 'abcdefgh', name: 'Anna', look: flyer })!.look).toEqual({ ...DEFAULT_LOOK, suit: 2 });
});

it('tells everybody apart, also with extras', () => {
  const suits = (l: Look[]) => distinctLooks(l).map((x) => x.extras?.suit ?? x.suit);
  const plain = (suit: number): Look => ({ ...DEFAULT_LOOK, suit });
  expect(suits([plain(1), plain(1), plain(0)])).toEqual([1, 2, 0]);
  // the second flyer wears his normal suit, and another one if that is taken
  expect(suits([flyer, flyer])).toEqual(['suit-flieger', 2]);
  expect(suits([flyer, plain(2), flyer])).toEqual(['suit-flieger', 2, 0]);
});

it('shows the favourite badge next to the name, whatever the suit', () => {
  const look = { ...flyer, extras: { suit: 'suit-flieger', emblem: '👨‍👩‍👧' } };
  expect(parseLook(look)).toEqual(look);
  // also for the second one, who wears his normal suit
  expect(distinctLooks([look, look]).map((l) => shownName({ name: 'Anna', look: l }))).toEqual(['Anna 👨‍👩‍👧', 'Anna 👨‍👩‍👧']);
  for (const emblem of ['Chef', '<b>', '1', '❄️ x', '❄️'.repeat(20), 5]) expect(shownName({ name: 'Anna', look: parseLook({ ...DEFAULT_LOOK, extras: { emblem } }) })).toBe('Anna');
});

it('the chequered skis fit every suit, and stay when two flyers meet', () => {
  const ski = 'ski-zielflagge', look = { ...flyer, extras: { suit: 'suit-flieger', ski } };
  expect(parseLook(look)).toEqual(look);
  expect(parseLook({ ...DEFAULT_LOOK, extras: { suit: ski, ski: 'suit-flieger' } })).toEqual(DEFAULT_LOOK);
  expect(suitOf({ ...DEFAULT_LOOK, extras: { suit: ski } })).toBe(suitOf(DEFAULT_LOOK));
  expect(distinctLooks([look, look]).map((l) => l.extras)).toEqual([look.extras, { ski }]);
  expect(distinctLooks([{ ...DEFAULT_LOOK, extras: { ski } }])[0].extras).toEqual({ ski });
});
