import { describe, expect, it } from 'vitest';
import { conditionsText, drawConditions, FAIR, LIGHTS, parseConditions, WEATHERS } from './conditions';
import { parseClientMsg } from './protocol';

describe('weather and light', () => {
  it('keeps what was chosen and draws the rest', () => {
    expect(drawConditions({ weather: 'nebel', light: 'nacht' }, () => 0)).toEqual({ weather: 'nebel', light: 'nacht' });
    const seen = new Set<string>();
    for (const a of [0, 0.4, 0.99]) for (const b of [0, 0.99]) {
      const values = [a, b], c = drawConditions({ weather: 'zufall', light: 'zufall' }, () => values.shift()!);
      seen.add(`${c.weather} ${c.light}`);
    }
    expect(seen.size).toBe(WEATHERS.length * LIGHTS.length);
  });

  it('names only what is special', () => {
    expect(conditionsText(FAIR)).toBe('');
    expect(conditionsText({ weather: 'schnee', light: 'nacht' })).toBe('Nacht, Schneefall');
    expect(conditionsText({ weather: 'zufall', light: 'tag' })).toBe('Wetter Zufall');
  });

  it('refuses what it does not know, a missing part is a clear day', () => {
    expect(parseConditions({})).toEqual(FAIR);
    expect(parseConditions({ weather: 'zufall' })).toEqual({ weather: 'zufall', light: 'tag' });
    for (const bad of [{ weather: 'hagel' }, { light: 1 }, { weather: null, light: 'x' }]) expect(parseConditions(bad)).toBeNull();
  });

  it('travels with the settings of a room', () => {
    const msg = (more: object) => parseClientMsg(JSON.stringify({ type: 'settings', settings: { trackId: 'uebungshang', discipline: 'abfahrt', ...more } }));
    expect(msg({ weather: 'schnee', light: 'nacht', extra: 1 })).toEqual({ type: 'settings', settings: { trackId: 'uebungshang', discipline: 'abfahrt', weather: 'schnee', light: 'nacht' } });
    expect(msg({})).toMatchObject({ settings: FAIR });
    expect(msg({ weather: '<b>' })).toBeNull();
  });
});
