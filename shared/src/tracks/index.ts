import type { Discipline, TrackDef } from '../trackSchema';
import { beaverCreek } from './beaverCreek';
import { chuenisbaergli } from './chuenisbaergli';
import { felsenegg } from './felsenegg';
import { funpark } from './funpark';
import { gletscherblick } from './gletscherblick';
import { lauberhorn } from './lauberhorn';
import { streif } from './streif';
import { uebungshang } from './uebungshang';

/** All pistes in the order of the piste choice (concept 4.2): invented ones from easy to hard, then the real ones. */
export const TRACKS: readonly TrackDef[] = [uebungshang, felsenegg, gletscherblick, chuenisbaergli, lauberhorn, beaverCreek, streif];

/** Disciplines raced on every piste: only these make a World Cup. */
export const CUP_DISCIPLINES = TRACKS[0].disciplines.filter((d) => TRACKS.every((t) => t.disciplines.includes(d)));

/** The discipline if it is raced on this piste, otherwise the first one there. */
export const disciplineOn = (track: TrackDef, d: Discipline) => (track.disciplines.includes(d) ? d : track.disciplines[0]);

export function trackById(id: string): TrackDef | undefined {
  return TRACKS.find((t) => t.id === id);
}

/** Where one can ride against others: the pistes and the fun park, which is no part of the cup and the lists of times. */
export const VENUES: readonly TrackDef[] = [...TRACKS, funpark];

export const venueById = (id: string) => VENUES.find((t) => t.id === id);
