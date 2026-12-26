import { describe, expect, it } from 'vitest';
import { FAIR, LIGHTS, WEATHERS } from '@spidi-ski/shared';
import { atmosphere } from './atmosphere';

/** share of the contrast left at this distance (fog of the scene, exponential squared) */
const seen = (haze: number, m: number) => Math.exp(-((haze * m) ** 2));

describe('atmosphere', () => {
  it('snow falls only when it snows; clouds hide stars and moon', () => {
    for (const weather of WEATHERS) for (const light of LIGHTS) {
      const a = atmosphere({ weather, light });
      expect(a.flakes > 0).toBe(weather === 'schnee');
      expect(a.stars > 0).toBe(weather === 'klar' && light === 'nacht');
      expect(a.cover).toBe(weather === 'klar' ? 0 : 1);
    }
  });

  it('gates stay visible in time in any weather, fog hides what is far away', () => {
    for (const light of LIGHTS) {
      for (const weather of WEATHERS) expect(seen(atmosphere({ weather, light }).haze, 80)).toBeGreaterThan(0.6);
      expect(seen(atmosphere({ weather: 'nebel', light }).haze, 250)).toBeLessThan(0.05);
    }
    expect(seen(atmosphere(FAIR).haze, 1000)).toBeGreaterThan(0.9);
  });
});
