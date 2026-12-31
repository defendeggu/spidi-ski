import type { TrackDef } from '../trackSchema';
import { geo } from './geo/lauberhorn';

/** Wengen, the downhill from the Lauberhorn (concept M9): Hundschopf, Wasserstation, Haneggschuss, Silberhorn jump, finish S. */
export const lauberhorn: TrackDef = {
  id: 'lauberhorn',
  name: 'Wengen · Lauberhorn',
  description: 'Echte Strecke: die längste Abfahrt, mit Hundschopf, Brüggli-S, Haneggschuss und Ziel-S.',
  seed: 1287,
  disciplines: ['abfahrt', 'superg', 'riesenslalom'],
  spline: geo.spline,
  width: [{ at: 0, w: 24 }, { at: 0.03, w: 24 }, { at: 0.2, w: 32 }, { at: 0.34, w: 22 }, { at: 0.42, w: 24 }, { at: 0.465, w: 24 }, { at: 0.483, w: 14 }, { at: 0.493, w: 14 }, { at: 0.51, w: 24 }, { at: 0.525, w: 17 }, { at: 0.535, w: 17 }, { at: 0.56, w: 28 }, { at: 0.7, w: 32 }, { at: 0.9, w: 28 }, { at: 1, w: 46 }],
  bank: [{ at: 0.1, deg: 6 }, { at: 0.36, deg: 7 }, { at: 0.48, deg: 6 }, { at: 0.93, deg: 5 }],
  features: [
    // Russisprung, Hundschopf, edge of the Haneggschuss, Silberhornsprung
    { type: 'jump', at: 0.186, height: 1.6, length: 18 },
    { type: 'jump', at: 0.328, height: 0.9, length: 14 },
    { type: 'jump', at: 0.725, height: 0.9, length: 14 },
    { type: 'jump', at: 0.872, height: 1.6, length: 18 },
  ],
  // both lie where OpenStreetMap has them: the little bridge and the railway above the piste
  landmarks: [{ type: 'bridge', at: 0.488, length: 22 }, { type: 'underpass', at: 0.53, length: 9 }],
  sections: [
    { at: 0, name: 'Starthang' },
    { at: 0.17, name: 'Russisprung' },
    { at: 0.2, name: 'Traversenschuss' },
    { at: 0.262, name: 'Traverse' },
    { at: 0.295, name: 'Panoramakurve' },
    { at: 0.322, name: 'Hundschopf' },
    { at: 0.368, name: 'Minschkante' },
    { at: 0.4, name: 'Canadian Corner' },
    { at: 0.43, name: 'Alpweg' },
    { at: 0.468, name: 'Brüggli-S' },
    { at: 0.51, name: 'Wasserstation' },
    { at: 0.54, name: 'Langentrejen' },
    { at: 0.715, name: 'Haneggschuss' },
    { at: 0.79, name: 'Seilersboden' },
    { at: 0.855, name: 'Silberhornsprung' },
    { at: 0.9, name: 'Österreicherloch' },
    { at: 0.93, name: 'Ziel-S' },
    { at: 0.968, name: 'Zielschuss' },
  ],
  startRamp: { height: 6, length: 32 },
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateBends: true,
  gateKeys: {
    // narrow gates down to the Brüggli; in the finish S on the outside of each bend, nobody gets through there in a tuck
    abfahrt: [{ at: 0.456, offset: 4, width: 6.5 }, { at: 0.472, offset: -3, width: 6 }, { at: 0.928, offset: 9, width: 7 }, { at: 0.943, offset: -12, width: 7 }, { at: 0.958, offset: 12, width: 7 }],
    superg: [{ at: 0.456, offset: 4, width: 6.5 }, { at: 0.472, offset: -3, width: 6 }, { at: 0.925, offset: 8 }, { at: 0.94, offset: -7 }, { at: 0.955, offset: 7 }, { at: 0.97, offset: -7 }],
  },
  splits: [0.2, 0.4, 0.6, 0.8],
  decor: { forest: 0.45, rocks: 0.4, spectators: 'ziel', time: 'tag' },
  geo,
};
