import type { TrackDef } from '../trackSchema';
import { geo } from './geo/chuenisbaergli';

/** Adelboden, the giant slalom slope on the Chuenisbärgli (concept M9): short, steep finish slope. */
export const chuenisbaergli: TrackDef = {
  id: 'chuenisbaergli',
  name: 'Adelboden · Chuenisbärgli',
  description: 'Echte Strecke: der Riesenslalom-Hang, kurz und mit steilem Zielhang.',
  seed: 1310,
  disciplines: ['riesenslalom', 'superg', 'abfahrt'],
  spline: geo.spline,
  width: [{ at: 0, w: 30 }, { at: 0.4, w: 34 }, { at: 0.8, w: 30 }, { at: 0.96, w: 30 }, { at: 1, w: 40 }],
  bank: [{ at: 0.1, deg: 4 }, { at: 0.85, deg: 5 }],
  features: [{ type: 'waves', from: 0.36, to: 0.48, amp: 0.7, length: 30 }],
  startRamp: { height: 4, length: 28 },
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateSwing: 0.4,
  splits: [0.33, 0.66],
  decor: { forest: 0.4, rocks: 0.1, spectators: 'ziel', time: 'tag' },
  geo,
};
