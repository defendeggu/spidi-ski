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
    [0, 1800, 0],
    [0, 1792, -60],
    [0, 1765, -120],
    [0, 1738, -180],
    [0, 1711, -240],
    [12, 1685, -312],
    [46, 1658, -377],
    [98, 1631, -429],
    [155, 1611, -469],
    [213, 1591, -509],
    [269, 1552, -565],
    [303, 1513, -638],
    [320, 1492, -702],
    [338, 1470, -767],
    [355, 1448, -831],
    [352, 1433, -891],
    [316, 1418, -939],
    [267, 1394, -973],
    [218, 1370, -1007],
    [168, 1346, -1042],
    [117, 1324, -1085],
    [74, 1302, -1136],
    [41, 1281, -1194],
    [7, 1264, -1266],
    [-26, 1247, -1339],
    [-93, 1231, -1399],
    [-154, 1216, -1466],
    [-181, 1208, -1541],
    [-215, 1204, -1613],
  ],
  width: [{ at: 0, w: 34 }, { at: 0.3, w: 30 }, { at: 0.62, w: 26 }, { at: 0.75, w: 30 }, { at: 0.92, w: 32 }, { at: 1, w: 46 }],
  bank: [{ at: 0.25, deg: 5 }, { at: 0.6, deg: 7 }, { at: 0.9, deg: 3 }],
  features: [
    { type: 'jump', at: 0.14, height: 1.8, length: 16 },
    { type: 'waves', from: 0.44, to: 0.52, amp: 0.9, length: 30 },
    { type: 'jump', at: 0.7, height: 2.2, length: 18 },
  ],
  startRamp: { height: 7, length: 34 },
  gates: {
    abfahrt: [
      { at: 0.1, offset: 4 }, { at: 0.22, offset: -6 }, { at: 0.36, offset: 5 }, { at: 0.48, offset: -4 },
      { at: 0.6, offset: 5 }, { at: 0.8, offset: -5 }, { at: 0.9, offset: 5 }, { at: 0.95, offset: -5 },
    ],
    superg: 'auto',
    riesenslalom: 'auto',
  },
  splits: [0.25, 0.5, 0.75],
  decor: { forest: 0.85, rocks: 0.35, spectators: 'ziel', time: 'tag' },
};
