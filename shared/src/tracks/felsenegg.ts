import type { TrackDef } from '../trackSchema';

/**
 * Classic downhill (concept 4.2, "Lauberhorn style" with a fantasy name): long, two jumps, a tight
 * curve, a glide section and an S before the finish.
 */
export const felsenegg: TrackDef = {
  id: 'felsenegg',
  name: 'Abfahrt Felsenegg',
  description: 'Lang und klassisch: zwei Schanzen, enge Kurve, Gleitstück und Ziel-S.',
  seed: 1937,
  disciplines: ['abfahrt', 'superg', 'riesenslalom'],
  spline: [
    [0, 1889, 0],
    [0, 1880, -60],
    [0, 1849, -120],
    [0, 1818, -180],
    [0, 1787, -240],
    [12, 1757, -312],
    [46, 1726, -377],
    [98, 1695, -429],
    [155, 1672, -469],
    [213, 1649, -509],
    [269, 1604, -565],
    [303, 1559, -638],
    [320, 1535, -702],
    [338, 1510, -767],
    [355, 1485, -831],
    [352, 1467, -891],
    [316, 1450, -939],
    [267, 1422, -973],
    [218, 1395, -1007],
    [168, 1367, -1042],
    [117, 1342, -1085],
    [74, 1317, -1136],
    [41, 1293, -1194],
    [7, 1273, -1266],
    [-26, 1253, -1339],
    [-93, 1235, -1399],
    [-154, 1218, -1466],
    [-181, 1209, -1541],
    [-215, 1204, -1613],
  ],
  width: [{ at: 0, w: 34 }, { at: 0.3, w: 30 }, { at: 0.62, w: 26 }, { at: 0.75, w: 30 }, { at: 0.92, w: 32 }, { at: 1, w: 46 }],
  bank: [{ at: 0.25, deg: 5 }, { at: 0.6, deg: 7 }, { at: 0.9, deg: 3 }],
  features: [
    { type: 'jump', at: 0.14, height: 1.8, length: 16 },
    { type: 'waves', from: 0.36, to: 0.44, amp: 0.7, length: 30 },
    { type: 'jump', at: 0.7, height: 2.2, length: 18 },
  ],
  startRamp: { height: 7, length: 34 },
  gates: {
    abfahrt: 'auto',
    superg: 'auto',
    riesenslalom: 'auto',
  },
  splits: [0.25, 0.5, 0.75],
  decor: { forest: 0.85, rocks: 0.35, spectators: 'ziel', time: 'tag' },
};
