/**
 * Weather and time of day of a race (concept M18). Only the picture changes: the simulation knows nothing of
 * it, so times, ghosts and the leaderboard stay comparable.
 */
export const WEATHERS = ['klar', 'schnee', 'nebel'] as const;
export type Weather = (typeof WEATHERS)[number];
export const LIGHTS = ['tag', 'nacht'] as const;
export type Light = (typeof LIGHTS)[number];
/** drawn anew for every race */
export const RANDOM = 'zufall';

export const WEATHER_CHOICES = [...WEATHERS, RANDOM] as const;
export const LIGHT_CHOICES = [...LIGHTS, RANDOM] as const;

/** as chosen in a menu */
export interface ConditionsChoice {
  weather: (typeof WEATHER_CHOICES)[number];
  light: (typeof LIGHT_CHOICES)[number];
}
/** as ridden */
export interface Conditions extends ConditionsChoice {
  weather: Weather;
  light: Light;
}

export const FAIR: Readonly<Conditions> = Object.freeze({ weather: 'klar', light: 'tag' });

export const WEATHER_NAMES: Record<ConditionsChoice['weather'], string> = { klar: 'klar', schnee: 'Schneefall', nebel: 'Nebel', zufall: 'Zufall' };
export const LIGHT_NAMES: Record<ConditionsChoice['light'], string> = { tag: 'Tag', nacht: 'Nacht', zufall: 'Zufall' };

/** Replaces "random" by a draw. `random`: 0 ≤ x < 1. */
export function drawConditions(c: ConditionsChoice, random: () => number): Conditions {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  return { weather: c.weather === RANDOM ? pick(WEATHERS) : c.weather, light: c.light === RANDOM ? pick(LIGHTS) : c.light };
}

/** What differs from a clear day, e.g. "Nacht, Schneefall"; empty for a clear day. */
export function conditionsText(c: ConditionsChoice) {
  if (c.weather === RANDOM && c.light === RANDOM) return 'Wetter und Licht Zufall';
  return [
    c.light === 'tag' ? '' : c.light === RANDOM ? 'Tag oder Nacht' : LIGHT_NAMES[c.light],
    c.weather === 'klar' ? '' : c.weather === RANDOM ? 'Wetter Zufall' : WEATHER_NAMES[c.weather],
  ].filter(Boolean).join(', ');
}

/** A choice from outside (network, storage). Missing parts mean a clear day, anything unknown is refused: null. */
export function parseConditions(o: { weather?: unknown; light?: unknown }): ConditionsChoice | null {
  const weather = WEATHER_CHOICES.find((x) => x === (o.weather ?? FAIR.weather)), light = LIGHT_CHOICES.find((x) => x === (o.light ?? FAIR.light));
  return weather && light ? { weather, light } : null;
}
