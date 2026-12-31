import type { TrackDef } from '../trackSchema';
import { geo } from './geo/chuenisbaergli';

/**
 * Adelboden, the giant slalom on the Chuenisbärgli (concept M9, M13). Forest, houses and the chair lift come from
 * OpenStreetMap; the finish slope, the widths and the places of the names were measured on a photo of the race
 * with the names on it; the heights of the split times are those of the organiser.
 */
export const chuenisbaergli: TrackDef = {
  id: 'chuenisbaergli',
  name: 'Adelboden · Chuenisbärgli',
  description: 'Echte Strecke: Kanonenrohr, schräges Wintertal und am Giisbrunni hinab in den steilen Zielhang.',
  seed: 1310,
  disciplines: ['riesenslalom', 'superg', 'abfahrt'],
  spline: geo.spline,
  // narrow Kanonenrohr, wide slope below the start of the slalom, narrow finish slope
  width: [{ at: 0, w: 24 }, { at: 0.1, w: 26 }, { at: 0.2, w: 32 }, { at: 0.5, w: 34 }, { at: 0.56, w: 46 }, { at: 0.64, w: 42 }, { at: 0.72, w: 36 }, { at: 0.82, w: 38 }, { at: 0.87, w: 30 }, { at: 0.96, w: 32 }, { at: 1, w: 36 }],
  bank: [{ at: 0.1, deg: 4 }, { at: 0.72, deg: 4 }, { at: 0.8, deg: 6 }, { at: 0.87, deg: 3 }],
  // the Wintertal hangs away to the right
  tilt: [{ at: 0.33, deg: 0 }, { at: 0.38, deg: 4 }, { at: 0.5, deg: 4 }, { at: 0.56, deg: 0 }],
  features: [
    // restless ground at the Schnittenmedli, the road and the footpaths under the snow of the Wintertal
    { type: 'waves', from: 0.12, to: 0.23, amp: 0.15, length: 22 },
    { type: 'waves', from: 0.36, to: 0.5, amp: 0.22, length: 26 },
  ],
  sections: [
    { at: 0, name: 'Kanonenrohr' },
    { at: 0.107, name: 'Schnittenmedli' },
    { at: 0.345, name: 'Wintertal' },
    { at: 0.538, name: 'Slalomstart' },
    { at: 0.713, name: 'Chäla' },
    { at: 0.808, name: 'Giisbrunni' },
    { at: 0.86, name: 'Zielhang' },
  ],
  sectionBoards: true,
  startRamp: { height: 4, length: 28 },
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateBends: true,
  // as in the race: 50 to 55 gates, a good run takes about 1:15
  gateSet: { riesenslalom: { spacing: 22, offset: 4.2 } },
  timesSince: { riesenslalom: 7 },
  splits: [0.222, 0.43, 0.71],
  decor: { forest: 0.95, rocks: 0.04, spectators: 'ziel', time: 'tag' },
  geo,
};
