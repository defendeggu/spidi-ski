import type { TrackDef } from '../trackSchema';
import { geo } from './geo/streif';

/**
 * Kitzbühel, the race line of the Streif (concept M9, M11). Forest, houses and the places of the names come
 * from OpenStreetMap; the jumps lie on the edges of the terrain model; widths after photos.
 */
export const streif: TrackDef = {
  id: 'streif',
  name: 'Kitzbühel · Streif',
  description: 'Echte Strecke: Mausefalle nach wenigen Sekunden, Steilhang, Seidlalm, Hausbergkante und Zielschuss.',
  seed: 805,
  disciplines: ['abfahrt', 'superg', 'riesenslalom'],
  spline: geo.spline,
  // narrow: exit of the Steilhang and Brückenschuss (a road); wide: Mausefalle, Alte Schneise, Zielschuss
  width: [{ at: 0, w: 24 }, { at: 0.04, w: 26 }, { at: 0.065, w: 26 }, { at: 0.1, w: 18 }, { at: 0.17, w: 18 }, { at: 0.215, w: 16 }, { at: 0.31, w: 16 }, { at: 0.35, w: 20 }, { at: 0.4, w: 30 }, { at: 0.5, w: 28 }, { at: 0.56, w: 24 }, { at: 0.72, w: 24 }, { at: 0.78, w: 24 }, { at: 0.86, w: 34 }, { at: 1, w: 46 }],
  bank: [{ at: 0.1, deg: 7 }, { at: 0.3, deg: 4 }, { at: 0.6, deg: 7 }, { at: 0.85, deg: 5 }],
  features: [
    // Mausefalle, end of the Brückenschuss, Alte Schneise, Seidlalmsprung, Hausbergkante, bumps of the Querfahrt, Zielsprung
    { type: 'jump', at: 0.042, height: 0.7, length: 14 },
    { type: 'jump', at: 0.284, height: 0.5, length: 10 },
    { type: 'jump', at: 0.389, height: 1.1, length: 16 },
    { type: 'jump', at: 0.504, height: 0.8, length: 14 },
    { type: 'jump', at: 0.777, height: 0.3, length: 10 },
    { type: 'waves', from: 0.803, to: 0.85, amp: 0.1, length: 22 },
    { type: 'jump', at: 0.932, height: 1.3, length: 16 },
  ],
  sections: [
    { at: 0, name: 'Startschuss' },
    { at: 0.034, name: 'Mausefalle' },
    { at: 0.088, name: 'Karussell' },
    { at: 0.14, name: 'Steilhang' },
    { at: 0.212, name: 'Brückenschuss' },
    { at: 0.315, name: 'Gschöss' },
    { at: 0.383, name: 'Alte Schneise' },
    { at: 0.488, name: 'Seidlalmsprung' },
    { at: 0.535, name: 'Seidlalmkurve' },
    { at: 0.622, name: 'Lärchenschuss' },
    { at: 0.715, name: 'Oberhausberg' },
    { at: 0.765, name: 'Hausbergkante' },
    { at: 0.797, name: 'Querfahrt' },
    { at: 0.855, name: 'Zielschuss' },
    { at: 0.922, name: 'Zielsprung' },
  ],
  sectionBoards: true,
  // the stepped wall at the edge of the Mausefalle
  walls: [{ at: 0.04, length: 48, side: 1 }],
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateBends: true,
  splits: [0.2, 0.4, 0.6, 0.8],
  decor: {
    forest: 0.95, rocks: 0.08, larches: [[0.02, 0.07], [0.6, 0.72]],
    // the lane of the Alte Schneise after a photo and the plan of the course
    groves: [{ from: 0.36, to: 0.49, side: 1, depth: 100 }, { from: 0.372, to: 0.445, side: -1, depth: 60 }],
    spectators: 'ziel', time: 'tag',
  },
  geo,
};
