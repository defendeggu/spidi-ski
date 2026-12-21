import type { TrackDef } from '../trackSchema';
import { uebungshang } from './uebungshang';

/** All pistes in the order of the piste choice (concept 4.2; more follow in M4). */
export const TRACKS: readonly TrackDef[] = [uebungshang];

export function trackById(id: string): TrackDef | undefined {
  return TRACKS.find((t) => t.id === id);
}
