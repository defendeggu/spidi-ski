import type { TrackDef } from '../trackSchema';
import { beaverCreek } from './beaverCreek';
import { chuenisbaergli } from './chuenisbaergli';
import { felsenegg } from './felsenegg';
import { gletscherblick } from './gletscherblick';
import { lauberhorn } from './lauberhorn';
import { streif } from './streif';
import { uebungshang } from './uebungshang';

/** All pistes in the order of the piste choice (concept 4.2): invented ones from easy to hard, then the real ones. */
export const TRACKS: readonly TrackDef[] = [uebungshang, felsenegg, gletscherblick, chuenisbaergli, lauberhorn, beaverCreek, streif];

export function trackById(id: string): TrackDef | undefined {
  return TRACKS.find((t) => t.id === id);
}
