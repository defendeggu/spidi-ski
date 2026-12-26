import type { Conditions } from '@spidi-ski/shared';

/** Light and air of a race (concept M18): everything the scene needs to know about weather and time of day. */
export interface Atmosphere {
  /** air at the horizon: sky, fog and valley haze share it, so nothing ends in a visible edge */
  horizon: number;
  middle: number;
  zenith: number;
  /** thin high clouds, and how much of the sky a closed cloud cover hides (0..1) */
  cloud: number;
  cover: number;
  stars: number;
  /** glow around the sun or the moon */
  glow: number;
  glowing: number;
  /** haze per metre (exponential squared) */
  haze: number;
  hemi: { sky: number; ground: number; power: number };
  /** the light that throws shadows: the sun, at night the floodlights from high above; `up`: its height */
  sun: { color: number; power: number; up: number };
  /** snowflakes in the air, share of the graphics level's number */
  flakes: number;
}

const DAY: Atmosphere = {
  horizon: 0xc4d9ee, middle: 0x7cafe7, zenith: 0x3f73bc, cloud: 0xf7fbff, cover: 0, stars: 0, glow: 0xffefcf, glowing: 1,
  // the piste stays clear, summits 4 km away turn pale
  haze: 0.00021,
  // warm low sun, blue light from the sky: shadows on the snow turn blue
  hemi: { sky: 0xb9d2f7, ground: 0x9db1cf, power: 1.5 }, sun: { color: 0xffecd2, power: 3.2, up: 0.56 }, flakes: 0,
};

const NIGHT: Atmosphere = {
  horizon: 0x16243c, middle: 0x0b1730, zenith: 0x050b1c, cloud: 0x24324c, cover: 0, stars: 1, glow: 0xb9cdf2, glowing: 0.55,
  haze: 0.00021,
  hemi: { sky: 0x8fa9dc, ground: 0x7f92b8, power: 0.75 }, sun: { color: 0xf1f5ff, power: 3.1, up: 1.7 }, flakes: 0,
};

/** The haze decides how far one sees: half of the contrast is left after about 0.83 / haze metres. */
const HAZE = { klar: 0.00021, schnee: 0.0031, nebel: 0.0082 } as const;

export function atmosphere({ weather, light }: Conditions): Atmosphere {
  const night = light === 'nacht', a = night ? NIGHT : DAY;
  if (weather === 'klar') return a;
  const snow = weather === 'schnee';
  return {
    ...a,
    horizon: night ? (snow ? 0x1c283c : 0x35425a) : snow ? 0xb9c5d4 : 0xccd5df,
    cover: 1, stars: 0, glowing: 0, haze: HAZE[weather], flakes: snow ? 1 : 0,
    // the clouds scatter the light: weak shadows, bright from everywhere
    hemi: night ? { ...a.hemi, power: 0.95 } : { sky: 0xdbe5f2, ground: 0xb4c0d0, power: 2.5 },
    sun: night ? { ...a.sun, power: snow ? 2.7 : 2.4 } : { color: 0xfff6ea, power: snow ? 1.15 : 0.9, up: 1.1 },
  };
}
