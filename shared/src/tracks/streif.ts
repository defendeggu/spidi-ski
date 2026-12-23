import type { TrackDef } from '../trackSchema';
import { geo } from './geo/streif';

/** Kitzbühel, the race line of the Streif (concept M9): Mausefalle, Steilhang, Alte Schneise, Hausbergkante, Zielschuss. */
export const streif: TrackDef = {
  id: 'streif',
  name: 'Kitzbühel · Streif',
  description: 'Echte Strecke: Mausefalle nach wenigen Sekunden, Steilhang, Hausbergkante und Zielschuss.',
  seed: 805,
  disciplines: ['abfahrt', 'superg', 'riesenslalom'],
  spline: geo.spline,
  width: [{ at: 0, w: 26 }, { at: 0.11, w: 18 }, { at: 0.17, w: 18 }, { at: 0.22, w: 25 }, { at: 0.35, w: 28 }, { at: 0.58, w: 24 }, { at: 0.76, w: 24 }, { at: 0.86, w: 30 }, { at: 1, w: 46 }],
  bank: [{ at: 0.1, deg: 7 }, { at: 0.3, deg: 4 }, { at: 0.6, deg: 7 }, { at: 0.85, deg: 5 }],
  features: [
    // Mausefalle, Alte Schneise, jump into the Zielschuss
    { type: 'jump', at: 0.019, height: 0.5, length: 12 },
    { type: 'jump', at: 0.388, height: 1.3, length: 16 },
    { type: 'jump', at: 0.846, height: 1.4, length: 16 },
  ],
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateSwing: 0.4,
  splits: [0.2, 0.4, 0.6, 0.8],
  decor: { forest: 0.8, rocks: 0.2, spectators: 'ziel', time: 'tag' },
  geo,
};
