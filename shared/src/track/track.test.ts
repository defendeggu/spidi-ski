import { describe, expect, it } from 'vitest';
import { straightSlope } from '../testTracks';
import { TRACKS } from '../tracks/index';
import type { TrackDef } from '../trackSchema';
import { placeDecor } from './decor';
import { buildTrack, TERRAIN, Track } from './track';
import { validateTrack } from './validate';

describe('track geometry', () => {
  const t = new Track(straightSlope(20, 600));

  it('measures the horizontal length and runs downhill along −Z', () => {
    expect(t.length).toBeCloseTo(600, 0);
    expect(t.tangent(100).z).toBeCloseTo(-1);
    expect(t.center(300).y).toBeLessThan(t.center(100).y);
  });

  it('locates world points as arc length and lateral offset (right = +X when facing −Z)', () => {
    const loc = t.locate(7, -250);
    expect(loc.s).toBeCloseTo(250, 1);
    expect(loc.d).toBeCloseTo(7, 5);
    // the local search from a far hint finds the same point
    expect(t.locate(7, -250, 590).s).toBeCloseTo(250, 1);
    const p = t.pointAt(120, -5);
    expect(p.x).toBeCloseTo(-5);
    expect(p.z).toBeCloseTo(-120, 1);
  });

  it('the surface is flat across the piste and rises smoothly beyond the edge', () => {
    const y = (d: number) => t.heightAt(d, -300).y;
    expect(y(-15)).toBeCloseTo(y(15), 6);
    // continuous at the edge (half width 20 m)
    expect(Math.abs(y(20.05) - y(19.95))).toBeLessThan(0.01);
    expect(y(20 + TERRAIN.bermWidth)).toBeGreaterThan(y(0) + TERRAIN.bermHeight * 0.9);
    const n = t.normalAt(0, -300);
    expect(Math.acos(n.y) * (180 / Math.PI)).toBeCloseTo(20, 0);
  });

  it('the terrain keeps climbing behind the start', () => {
    expect(t.heightAt(0, 20).y).toBeGreaterThan(t.center(0).y + 5);
  });

  it('banking raises the outer edge of a curve', () => {
    const def: TrackDef = {
      ...straightSlope(15, 600),
      spline: [[0, 500, 0], [0, 470, -120], [-60, 440, -220], [-160, 410, -280], [-280, 380, -300]],
      bank: [{ at: 0, deg: 10 }],
    };
    const c = new Track(def);
    // the piste turns left (towards −X): the right edge is the outer one
    const s = c.length * 0.45;
    expect(c.curvature[Math.round(s)]).toBeGreaterThan(0);
    const right = c.pointAt(s, 10), left = c.pointAt(s, -10);
    // a wide curve (radius ~250 m) gets part of the banking
    expect(right.y).toBeGreaterThan(left.y + 0.5);
  });

  it('tilt lets the piste fall away to the right on a straight, too', () => {
    const t = new Track({ ...straightSlope(15, 600), tilt: [{ at: 0.3, deg: 0 }, { at: 0.5, deg: 4 }, { at: 0.7, deg: 0 }] });
    const over = (s: number) => t.pointAt(s, -10).y - t.pointAt(s, 10).y;
    expect(over(t.length * 0.5)).toBeCloseTo(20 * Math.tan((4 * Math.PI) / 180), 1);
    expect(over(t.length * 0.2)).toBeCloseTo(0, 2);
  });
});

describe('piste validation (concept 8)', () => {
  it.each(TRACKS.map((t) => [t.id, t] as const))('%s is valid', (_, def) => {
    expect(validateTrack(def)).toEqual([]);
  });

  it('rejects uphill sections, tight curves and bad widths', () => {
    const base = straightSlope(15, 600);
    expect(validateTrack({ ...base, spline: [[0, 500, 0], [0, 480, -100], [0, 495, -200], [0, 450, -300]] }).join()).toMatch(/steigt/);
    expect(validateTrack({ ...base, width: [{ at: 0, w: 80 }], spline: [[0, 500, 0], [0, 490, -60], [30, 480, -80], [40, 470, -40], [60, 460, 0]] }).join()).toMatch(/zu eng/);
    expect(validateTrack({ ...base, width: [{ at: 0, w: 3 }] }).join()).toMatch(/width/);
    expect(validateTrack({ ...base, id: 'Nicht OK' }).join()).toMatch(/id/);
  });
});

describe('decoration', () => {
  const track = buildTrack(TRACKS[0]);
  const decor = placeDecor(track);

  it('is deterministic and dense enough for a forest', () => {
    expect(placeDecor(track)).toEqual(decor);
    expect(decor.filter((d) => d.kind === 'tree').length).toBeGreaterThan(300);
  });

  it('never stands on the piste or inside the nets', () => {
    for (const d of decor) {
      const loc = track.locate(d.x, d.z);
      expect(Math.abs(loc.d)).toBeGreaterThan(track.netOffset(loc.s));
    }
  });
});
