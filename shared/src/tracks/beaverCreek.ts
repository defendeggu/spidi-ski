import type { TrackDef } from '../trackSchema';
import { geo } from './geo/beaver-creek';

/** Beaver Creek, down the Golden Eagle run (concept M9): flat start, then one steep slope after the other. */
export const beaverCreek: TrackDef = {
  id: 'beaver-creek',
  name: 'Beaver Creek · Golden Eagle',
  description: 'Echte Strecke: flacher Start auf fast 3500 m, dann ein Steilhang nach dem anderen.',
  seed: 2730,
  disciplines: ['abfahrt', 'superg', 'riesenslalom'],
  spline: geo.spline,
  width: [{ at: 0, w: 30 }, { at: 0.17, w: 26 }, { at: 0.3, w: 30 }, { at: 0.55, w: 28 }, { at: 0.8, w: 30 }, { at: 1, w: 46 }],
  bank: [{ at: 0.18, deg: 7 }, { at: 0.5, deg: 5 }, { at: 0.8, deg: 4 }],
  features: [
    { type: 'jump', at: 0.193, height: 1.3, length: 16 },
    { type: 'jump', at: 0.71, height: 1.6, length: 18 },
    { type: 'jump', at: 0.79, height: 1.4, length: 16 },
  ],
  startRamp: { height: 5, length: 32 },
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateSwing: 0.3,
  splits: [0.25, 0.5, 0.75],
  decor: { forest: 0.85, rocks: 0.2, spectators: 'ziel', time: 'tag' },
  geo,
};
