import type { TrackDef } from '../trackSchema';
import { felsenegg } from './felsenegg';
import { gletscherblick } from './gletscherblick';
import { uebungshang } from './uebungshang';

/** All pistes in the order of the piste choice (concept 4.2), easy to hard. */
export const TRACKS: readonly TrackDef[] = [uebungshang, felsenegg, gletscherblick];

export function trackById(id: string): TrackDef | undefined {
  return TRACKS.find((t) => t.id === id);
}
