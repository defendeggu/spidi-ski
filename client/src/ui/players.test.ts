import { describe, expect, it } from 'vitest';
import { medalTimes, seatLook, TRACKS, type Profile } from '@spidi-ski/shared';
import type { RunResult } from '../game';
import { ownGhost, saveGhost } from './bestTimes';
import { award, chooseProfile, seatPlayer } from './players';
import { parsePrefs } from './prefs';

const profile = (id: string): Profile => ({ id, name: `Kind ${id.slice(-1)}`, look: seatLook(2), help: true, medals: {} });
const prefs = () => parsePrefs(JSON.stringify({ profiles: [profile('aaaaaaaa1'), profile('aaaaaaaa2'), { id: 'x' }], seatProfile: ['aaaaaaaa1', 'weg'] }));

describe('players and profiles', () => {
  it('reads stored profiles and drops broken ones', () => {
    const p = prefs();
    expect(p.profiles).toHaveLength(2);
    expect(p.seatProfile).toEqual(['aaaaaaaa1', null, null, null]);
    expect(seatPlayer(p, 0)).toMatchObject({ name: 'Kind 1', profile: 'aaaaaaaa1' });
    expect(seatPlayer(p, 1)).toMatchObject({ name: 'Spieler 2', look: seatLook(1) });
  });

  it('a profile sits only once', () => {
    const p = prefs();
    chooseProfile(p, 2, 'aaaaaaaa1');
    expect(p.seatProfile).toEqual([null, null, 'aaaaaaaa1', null]);
    expect(p.help[2]).toBe(true);
    chooseProfile(p, 2, null);
    expect(p.seatProfile[2]).toBeNull();
  });

  it('keeps the best medal and unlocks gear once', () => {
    const list = [profile('aaaaaaaa1')];
    const def = TRACKS[0], t = medalTimes(def, 'abfahrt');
    const run = (ms: number, help = false) => award(list, def, 'abfahrt', { name: '', look: seatLook(0), seat: 0, color: 0, profile: 'aaaaaaaa1', ms, dnf: false, splits: [], missed: 0, crashes: 0, jump: 0, help } as RunResult);
    expect(run(t[1], true)).toEqual({ medal: 1, unlocked: [] });
    const silver = run(t[2]);
    expect(silver.medal).toBe(2);
    expect(silver.unlocked.map((g) => g.need)).toEqual([2]);
    expect(run(t[2]).unlocked).toEqual([]);
    expect(run(t[1]).medal).toBe(1);
    expect(list[0].medals).toEqual({ 'uebungshang:abfahrt': 2 });
  });

  it('stores the own ghost', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(ownGhost('uebungshang', 'abfahrt', store)).toBeNull();
    saveGhost('uebungshang', 'abfahrt', { name: 'Mia', ms: 5, lane: 0, inputs: 'AA' }, store);
    expect(ownGhost('uebungshang', 'abfahrt', store)).toEqual({ name: 'Mia', ms: 5, lane: 0, inputs: 'AA', hits: [] });
    m.set('spidi-ski-ghost:uebungshang:abfahrt', '{');
    expect(ownGhost('uebungshang', 'abfahrt', store)).toBeNull();
  });
});
