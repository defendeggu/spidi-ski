import type { TrackDef } from '../trackSchema';
import { geo } from './geo/beaver-creek';

/**
 * Beaver Creek, the men's downhill over the Golden Eagle run (concept M9, M15). The line below the Flyway, the places
 * of the names, the jumps and the widths were measured on the course map and the profile of the organiser, heights
 * and edges come from the terrain model of the USGS, the forest from OpenStreetMap.
 */
export const beaverCreek: TrackDef = {
  id: 'beaver-creek',
  name: 'Beaver Creek · Golden Eagle',
  description: 'Echte Strecke: flacher Flyway auf fast 3500 m, über den Brink in den Steilhang, dann sechs Sprünge bis ins Ziel.',
  seed: 2730,
  disciplines: ['abfahrt', 'superg', 'riesenslalom'],
  spline: geo.spline,
  // a lane through the forest on the Flyway, wide slopes from the Talon on
  width: [{ at: 0, w: 24 }, { at: 0.087, w: 26 }, { at: 0.205, w: 28 }, { at: 0.245, w: 30 }, { at: 0.28, w: 40 }, { at: 0.324, w: 42 }, { at: 0.395, w: 36 }, { at: 0.442, w: 34 }, { at: 0.482, w: 44 }, { at: 0.521, w: 40 }, { at: 0.561, w: 36 }, { at: 0.64, w: 34 }, { at: 0.699, w: 34 }, { at: 0.739, w: 36 }, { at: 0.798, w: 40 }, { at: 0.837, w: 34 }, { at: 0.877, w: 36 }, { at: 0.936, w: 46 }, { at: 1.0, w: 50 }],
  bank: [{ at: 0.2, deg: 3 }, { at: 0.45, deg: 3 }, { at: 0.54, deg: 6 }, { at: 0.62, deg: 4 }, { at: 1, deg: 3 }],
  // the Talon and the slopes below hang away to the left, outwards in the right turns; the Abyss to the right
  tilt: [{ at: 0.245, deg: 0 }, { at: 0.28, deg: -5 }, { at: 0.316, deg: -4 }, { at: 0.34, deg: -6 }, { at: 0.367, deg: -6 }, { at: 0.387, deg: -2 }, { at: 0.419, deg: -6 }, { at: 0.446, deg: 0 }, { at: 0.49, deg: -5 }, { at: 0.513, deg: 0 }, { at: 0.541, deg: 4 }, { at: 0.565, deg: 0 }, { at: 0.766, deg: 1 }, { at: 0.79, deg: 6 }, { at: 0.806, deg: 3 }, { at: 0.821, deg: 0 }],
  features: [
    // at the heights of the organiser's profile of the course, each where the slope gets steeper
    { type: 'jump', at: 0.415, height: 0.8, length: 14 }, // Peregrine
    { type: 'jump', at: 0.505, height: 0.8, length: 14 }, // Goshawk
    { type: 'jump', at: 0.622, height: 0.9, length: 16 }, // Screech Owl
    { type: 'jump', at: 0.739, height: 1.1, length: 16 }, // Golden Eagle
    { type: 'jump', at: 0.82, height: 0.9, length: 16 }, // Harrier
    { type: 'jump', at: 0.914, height: 1.4, length: 18 }, // Red Tail
  ],
  sections: [
    { at: 0, name: 'Flyway' },
    { at: 0.231, name: 'Brink' },
    { at: 0.286, name: 'Talon' },
    { at: 0.35, name: "Pete's Arena" },
    { at: 0.403, name: 'Peregrine' },
    { at: 0.436, name: "Rahlves' Roll" },
    { at: 0.464, name: "Russi's Ride" },
    { at: 0.502, name: 'Goshawk' },
    { at: 0.616, name: 'Screech Owl' },
    { at: 0.647, name: "Ligety's Legacy" },
    { at: 0.729, name: 'Golden Eagle' },
    { at: 0.752, name: 'Abyss' },
    { at: 0.782, name: "Miller's Revenge" },
    { at: 0.814, name: 'Harrier' },
    { at: 0.904, name: 'Red Tail' },
  ],
  sectionBoards: true,
  startRamp: { height: 5, length: 32 },
  gates: { abfahrt: 'auto', superg: 'auto', riesenslalom: 'auto' },
  gateBends: true,
  // the line and the heights before were wrong by up to 60 m
  timesSince: { abfahrt: 8, superg: 8, riesenslalom: 8 },
  splits: [0.25, 0.5, 0.75],
  decor: { forest: 0.95, rocks: 0.1, spectators: 'ziel', scenery: 'huegel', time: 'tag' },
  geo,
};
