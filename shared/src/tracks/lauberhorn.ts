import type { TrackDef } from '../trackSchema';
import { geo } from './geo/lauberhorn';

/** Wengen, the downhill from the Lauberhorn (concept M9): Hundschopf, Wasserstation, Haneggschuss, Silberhorn jump, finish S. */
export const lauberhorn: TrackDef = {
  id: 'lauberhorn',
  name: 'Wengen · Lauberhorn',
  description: 'Echte Strecke: die längste Abfahrt, mit Hundschopf, Haneggschuss und Ziel-S.',
  seed: 1287,
  disciplines: ['abfahrt', 'superg', 'riesenslalom'],
  spline: geo.spline,
  width: [{ at: 0, w: 24 }, { at: 0.03, w: 24 }, { at: 0.2, w: 32 }, { at: 0.34, w: 22 }, { at: 0.42, w: 24 }, { at: 0.55, w: 28 }, { at: 0.7, w: 32 }, { at: 0.9, w: 28 }, { at: 1, w: 46 }],
  bank: [{ at: 0.1, deg: 6 }, { at: 0.36, deg: 7 }, { at: 0.48, deg: 6 }, { at: 0.93, deg: 5 }],
  features: [
    // first edge, Hundschopf, Silberhorn jump
    { type: 'jump', at: 0.225, height: 1.6, length: 18 },
    { type: 'jump', at: 0.328, height: 0.9, length: 14 },
    { type: 'jump', at: 0.725, height: 1.6, length: 18 },
  ],
  startRamp: { height: 6, length: 32 },
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateSwing: 0.5,
  splits: [0.2, 0.4, 0.6, 0.8],
  decor: { forest: 0.45, rocks: 0.4, spectators: 'ziel', time: 'tag' },
  geo,
};
