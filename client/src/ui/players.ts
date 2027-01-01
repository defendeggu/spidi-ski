import { medalFor, medalPoints, seatLook, GEAR, type Discipline, type GearItem, type Look, type Medal, type Profile, type TrackDef } from '@spidi-ski/shared';
import { cheats, ODI } from '../cheats';
import type { PlayerSetup, RunResult } from '../game';
import type { Seats } from '../input/seats';
import { wornExtras } from './extras';
import type { Prefs } from './prefs';

/** Name, look and help of a seat: from its profile, or as a guest. */
export function seatPlayer(prefs: Prefs, seat: number): { name: string; look: Look; help: boolean; profile?: string; ace?: boolean } {
  if (cheats.odi && prefs.seatProfile[seat] === ODI.id) return { name: ODI.name, look: ODI.look, help: prefs.help[seat], ace: true };
  const p = prefs.profiles.find((x) => x.id === prefs.seatProfile[seat]);
  const extras = p && wornExtras(p.id);
  return p ? { name: p.name, look: extras ? { ...p.look, extras } : p.look, help: prefs.help[seat], profile: p.id } : { name: prefs.names[seat], look: seatLook(seat), help: prefs.help[seat] };
}

/** The players of this device; without a lobby (`?race=`) one with the keyboard, the first gamepad and touch. */
export function seatedPlayers(prefs: Prefs, seats: Seats): PlayerSetup[] {
  const seated = seats.count ? seats.players() : [{ seat: 0, slot: { keys: 0, allKeys: true, pad: 0, touch: true } }];
  return seated.map((s) => ({ ...s, ...seatPlayer(prefs, s.seat) }));
}

/** What a seat can switch through: guest, then the profiles nobody else has. */
export function freeProfiles(prefs: Prefs, seat: number, taken: readonly (string | null)[]): (string | null)[] {
  const ids = [...prefs.profiles.map((p) => p.id), ...(cheats.odi ? [ODI.id] : [])];
  return [null, ...ids.filter((id) => id === prefs.seatProfile[seat] || !taken.includes(id))];
}

/** Seats a profile (null: guest). A profile sits only once; its help setting comes along. */
export function chooseProfile(prefs: Prefs, seat: number, id: string | null) {
  prefs.seatProfile = prefs.seatProfile.map((x, i) => (i === seat ? id : x === id ? null : x));
  const p = prefs.profiles.find((x) => x.id === id);
  if (p) prefs.help[seat] = p.help;
}

export interface Award {
  medal: Medal | null;
  /** gear unlocked by this ride */
  unlocked: GearItem[];
}

/** Medal of a ride; better ones than before go into the profile and may unlock gear. */
export function award(profiles: Profile[], track: TrackDef, discipline: Discipline, r: RunResult): Award {
  const medal = r.dnf || r.bot || r.ace ? null : medalFor(track, discipline, r.ms, r.help);
  const p = profiles.find((x) => x.id === r.profile);
  const key = `${track.id}:${discipline}`;
  if (!medal || !p || (p.medals[key] ?? 0) >= medal) return { medal, unlocked: [] };
  const before = medalPoints(p);
  p.medals[key] = medal;
  const now = medalPoints(p);
  return { medal, unlocked: Object.values(GEAR).flat().filter((g) => g.need > before && g.need <= now) };
}
