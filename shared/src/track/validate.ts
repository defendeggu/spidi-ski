import { GATE_WIDTH, TRACK_LIMITS, type TrackDef } from '../trackSchema';
import { TRACK_DS, Track } from './track';

/**
 * Checks a piste (concept chapter 8): data within limits, the centre line runs downhill (flat traverses
 * allowed), curves are wide enough for the piste width. Returns readable error messages, empty = valid.
 * Gates must lie on the piste; that jumps are landable is checked by the bot ride in sim.test.ts.
 */
export function validateTrack(def: TrackDef): string[] {
  const err: string[] = [];
  const L = TRACK_LIMITS;
  if (!/^[a-z0-9-]+$/.test(def.id)) err.push(`id "${def.id}": nur a-z, 0-9 und -`);
  if (!def.name.trim()) err.push('Name fehlt');
  if (def.spline.length < 3) err.push('mindestens 3 Kontrollpunkte');
  const sorted = (keys: { at: number }[] | undefined, what: string) => {
    if (!keys) return;
    keys.forEach((k, i) => {
      if (k.at < 0 || k.at > 1) err.push(`${what}[${i}]: at ausserhalb 0..1`);
      if (i > 0 && k.at < keys[i - 1].at) err.push(`${what}[${i}]: at nicht aufsteigend`);
    });
  };
  if (!def.width.length) err.push('Breite fehlt');
  sorted(def.width, 'width');
  sorted(def.bank, 'bank');
  sorted(def.tilt, 'tilt');
  def.width.forEach((k, i) => {
    if (k.w < L.minWidth || k.w > L.maxWidth) err.push(`width[${i}]: ${k.w} m ausserhalb ${L.minWidth}..${L.maxWidth}`);
  });
  for (const [i, f] of (def.features ?? []).entries()) {
    const ats = f.type === 'jump' ? [f.at] : [f.from, f.to];
    if (ats.some((a) => a < 0 || a > 1)) err.push(`features[${i}] (${f.type}): ausserhalb 0..1`);
  }
  const over = (offset: number, half: number) => Math.abs(offset) + half > Math.min(...def.width.map((k) => k.w)) / 2;
  for (const [i, f] of (def.features ?? []).entries()) if (f.type === 'jump' && f.width && over(f.offset ?? 0, f.width / 2)) err.push(`features[${i}]: Schanze ragt über den Pistenrand`);
  for (const [i, r] of (def.rails ?? []).entries()) {
    if (r.at <= 0 || r.at >= 1 || r.length < 4 || r.height <= 0 || r.height > 1) err.push(`rails[${i}]: Masse ungültig`);
    if (over(r.offset, 1)) err.push(`rails[${i}]: ragt über den Pistenrand`);
  }
  sorted(def.landmarks, 'landmarks');
  sorted(def.sections, 'sections');
  sorted(def.walls, 'walls');
  if (def.sections?.some((x) => !x.name.trim())) err.push('sections: Name fehlt');
  const ramp = def.startRamp;
  if (ramp && !(ramp.height > 0 && ramp.length > 0 && (2 * ramp.height) / ramp.length <= L.maxStartGrade)) err.push('startRamp: zu steil oder ungültig');
  if (err.length) return err;

  const t = new Track(def);
  if (t.length < L.minLength) err.push(`Piste zu kurz: ${t.length.toFixed(0)} m`);
  // downhill: never more than maxRise above the lowest point of the last riseWindow metres
  const win = Math.round(L.riseWindow / TRACK_DS);
  for (let i = 1; i < t.n; i++) {
    let low = Infinity;
    for (let k = Math.max(0, i - win); k < i; k++) low = Math.min(low, t.cy[k]);
    if (t.cy[i] - low > L.maxRise) {
      err.push(`steigt bei ${(i * TRACK_DS).toFixed(0)} m um ${(t.cy[i] - low).toFixed(1)} m an`);
      break;
    }
  }
  // curves: the inner edge must not fold over
  for (let i = 0; i < t.n; i++) {
    const r = 1 / Math.max(1e-9, Math.abs(t.curvature[i]));
    if (r < (t.width[i] / 2) * L.radiusFactor) {
      err.push(`Kurve bei ${(i * TRACK_DS).toFixed(0)} m zu eng: Radius ${r.toFixed(0)} m bei ${t.width[i].toFixed(0)} m Breite`);
      break;
    }
  }
  // gates: on the piste, in order
  for (const [disc, gates] of [...Object.entries(def.gates ?? {}), ...Object.entries(def.gateKeys ?? {})]) {
    if (!Array.isArray(gates)) continue;
    gates.forEach((g, i) => {
      if (g.at <= 0 || g.at >= 1) err.push(`gates.${disc}[${i}]: at ausserhalb 0..1`);
      else if (Math.abs(g.offset) + (g.width ?? GATE_WIDTH[disc as keyof typeof GATE_WIDTH]) / 2 > t.widthAt(g.at * t.length) / 2)
        err.push(`gates.${disc}[${i}]: Tor ragt über den Pistenrand`);
      if (i > 0 && g.at <= gates[i - 1].at) err.push(`gates.${disc}[${i}]: at nicht aufsteigend`);
    });
  }
  return err;
}
