import type { TrackDef } from '../trackSchema';

/** Practice slope (concept 4.2): short, wide and flat – for children and for learning. */
export const uebungshang: TrackDef = {
  id: 'uebungshang',
  name: 'Übungshang Seetal',
  description: 'Kurz, breit und flach – zum Lernen und für Kinder.',
  seed: 4711,
  disciplines: ['abfahrt', 'superg', 'riesenslalom', 'schlitten'],
  spline: [
    [0, 400, 0],
    [0, 395, -40],
    [8, 381, -115],
    [38, 362, -200],
    [44, 343, -285],
    [12, 322, -365],
    [-32, 303, -445],
    [-44, 285, -530],
    [-14, 265, -615],
    [26, 247, -695],
    [36, 233, -775],
    [32, 226, -835],
    [30, 224, -880],
  ],
  width: [{ at: 0, w: 40 }, { at: 0.5, w: 30 }, { at: 0.9, w: 36 }, { at: 1, w: 46 }],
  bank: [{ at: 0.3, deg: 6 }, { at: 0.55, deg: 4 }],
  features: [
    { type: 'jump', at: 0.42, height: 2, length: 16 },
    { type: 'waves', from: 0.6, to: 0.7, amp: 1, length: 30 },
  ],
  startRamp: { height: 4.5, length: 30 },
  gates: {
    // wide apart for beginners, with one S behind the kicker that needs standing up
    abfahrt: [{ at: 0.2, offset: -5 }, { at: 0.35, offset: 6 }, { at: 0.57, offset: -8 }, { at: 0.63, offset: 8 }, { at: 0.69, offset: -8 }, { at: 0.85, offset: 5 }],
    superg: 'auto',
    riesenslalom: 'auto',
    schlitten: 'auto',
  },
  splits: [0.25, 0.5, 0.75],
  decor: { forest: 0.7, rocks: 0.2, spectators: 'ziel', scenery: 'huegel', time: 'tag' },
};
