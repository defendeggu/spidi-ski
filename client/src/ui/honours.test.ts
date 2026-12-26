import { describe, expect, it } from 'vitest';
import { medalTimes, seatLook, TRACKS } from '@spidi-ski/shared';
import { cupHonour, raceHonour } from './honours';

const track = TRACKS[0], gold = medalTimes(track, 'abfahrt')[3];
const rider = (name: string, ms: number, more = {}) => ({ name, ms, look: seatLook(0), seat: 0, dnf: false, help: false, ...more });
const names = (h: ReturnType<typeof raceHonour>) => h?.people.map((p) => p.name);

describe('who is honoured after a race', () => {
  it('the three fastest, best first', () => {
    const h = raceHonour(track, 'abfahrt', [rider('A', 900), rider('B', 700, { seat: 4, bot: true }), rider('C', 800), rider('D', 1000)])!;
    expect(names(h)).toEqual(['B', 'C', 'A']);
    expect(h).toMatchObject({ medal: 3, text: 'B gewinnt!' });
    expect(h.people[0].number).toBe(5);
  });
  it('nobody who did not finish, and no podium of computer opponents only', () => {
    expect(names(raceHonour(track, 'abfahrt', [rider('A', 0, { dnf: true }), rider('B', 700)]))).toEqual(['B']);
    expect(raceHonour(track, 'abfahrt', [rider('A', 0, { dnf: true }), rider('B', 0, { dnf: true })])).toBeNull();
    expect(raceHonour(track, 'abfahrt', [rider('A', 900), ...[1, 2, 3].map((i) => rider(`B${i}`, i * 100, { bot: true }))])).toBeNull();
  });
  it('alone only with the time for a medal', () => {
    expect(raceHonour(track, 'abfahrt', [rider('A', gold)])).toMatchObject({ medal: 3, text: 'Gold für A!' });
    expect(raceHonour(track, 'abfahrt', [rider('A', gold, { help: true })])).toMatchObject({ medal: 1 });
    expect(raceHonour(track, 'abfahrt', [rider('A', gold * 3)])).toBeNull();
    expect(raceHonour(track, 'abfahrt', [rider('A', 0, { dnf: true })])).toBeNull();
  });
  it('World Cup: the most points overall', () => {
    const h = cupHonour('superg', [[rider('A', 900), rider('B', 700)], [rider('A', 600), rider('B', 800)], [rider('A', 600), rider('B', 800)]])!;
    expect(names(h)).toEqual(['A', 'B']);
    expect(h.text).toContain('Weltcup');
    expect(cupHonour('superg', [[rider('A', 0, { dnf: true })]])).toBeNull();
  });
});
