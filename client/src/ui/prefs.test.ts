import { describe, expect, it } from 'vitest';
import { DEFAULT_NAMES, parsePrefs } from './prefs';

describe('prefs', () => {
  it('takes the single name of older versions as player 1', () => {
    const p = parsePrefs('{"name":"Adi","graphics":"low"}');
    expect(p.names).toEqual(['Adi', ...DEFAULT_NAMES.slice(1)]);
    expect(p.graphics).toBe('low');
    expect(parsePrefs('{"volume":0}').volume).toBe(0);
    expect(p.ceremony).toBe(true);
    expect(parsePrefs('{"ceremony":false}').ceremony).toBe(false);
  });

  it('keeps weather and light, a clear day for anything unknown', () => {
    expect(parsePrefs('{}')).toMatchObject({ weather: 'klar', light: 'tag' });
    expect(parsePrefs('{"weather":"nebel","light":"zufall"}')).toMatchObject({ weather: 'nebel', light: 'zufall' });
    expect(parsePrefs('{"weather":"hagel","light":"nacht"}')).toMatchObject({ weather: 'klar', light: 'tag' });
  });

  it('falls back to the defaults for broken values', () => {
    const p = parsePrefs('{"graphics":"ultra","deadZone":3,"split2":"diagonal","names":[42,"Bea"],"volume":7}');
    expect(p.volume).toBe(0.6);
    expect(p.graphics).toBe('auto');
    expect(p.deadZone).toBe(0.15);
    expect(p.split2).toBe('stacked');
    expect(p.names.slice(0, 2)).toEqual(['Spieler 1', 'Bea']);
    expect(parsePrefs('kaputt').names).toEqual(DEFAULT_NAMES);
  });
});
