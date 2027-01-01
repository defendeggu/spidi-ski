import { mergeMedals, parseProfile, type Profile } from '@spidi-ski/shared';
import { fetchProfiles, storeProfile } from '../net/api';
import type { Prefs } from './prefs';

/** What can be changed by hand, as one text: tells who changed it since the last time both sides agreed. */
export const settingsOf = (p: Profile) => JSON.stringify([p.name, p.look, p.help]);

/**
 * Brings the profiles of this device in step with those of the server; changes `prefs` in place. The better
 * medals count. Name and look come from the side that has changed them (this device if both have). Returns
 * what the server is missing.
 */
export function reconcile(prefs: Pick<Prefs, 'profiles' | 'seatProfile' | 'synced'>, there: readonly Profile[]): Profile[] {
  const send: Profile[] = [], known = new Map(there.map((p) => [p.id, p]));
  // deleted on another device. An empty server has rather lost its data: then it gets everything back
  if (there.length) {
    const gone = prefs.profiles.filter((p) => p.id in prefs.synced && !known.has(p.id)).map((p) => p.id);
    // in place: open screens hold the list
    for (const id of gone) prefs.profiles.splice(prefs.profiles.findIndex((p) => p.id === id), 1);
    prefs.seatProfile = prefs.seatProfile.map((id) => (id && gone.includes(id) ? null : id));
  }
  for (const own of prefs.profiles) {
    const p = known.get(own.id);
    if (!p) {
      send.push(own);
      continue;
    }
    own.medals = mergeMedals(own.medals, p.medals);
    if (prefs.synced[own.id] === settingsOf(own)) Object.assign(own, { name: p.name, look: p.look, help: p.help });
    if (settingsOf(own) !== settingsOf(p) || Object.entries(own.medals).some(([k, m]) => p.medals[k] !== m)) send.push(own);
  }
  for (const p of there) if (!prefs.profiles.some((x) => x.id === p.id)) prefs.profiles.push(p);
  prefs.synced = Object.fromEntries(there.map((p) => [p.id, settingsOf(p)]));
  return send;
}

/** Keeps the profiles in step with a Docker server; the apps store them by hand as before. */
export class ProfileSync {
  /** the server does it: no buttons for it needed */
  active = false;
  private running = false;

  /** True if something on this device has changed. Without a server everything stays as it is. */
  async run(prefs: Prefs, save: () => void): Promise<boolean> {
    if (this.running) return false;
    this.running = true;
    try {
      const { profiles, sync } = await fetchProfiles();
      this.active = sync === true;
      if (!this.active) return false;
      const before = JSON.stringify(prefs.profiles);
      const send = reconcile(prefs, profiles.map(parseProfile).filter((p) => p !== null));
      save();
      const changed = JSON.stringify(prefs.profiles) !== before;
      for (const p of send) {
        // what is sent, not what it may be after the answer
        const settings = settingsOf(p);
        await storeProfile(p);
        prefs.synced[p.id] = settings;
      }
      save();
      return changed;
    } catch {
      // not reachable, or too much at once: the next time
      return false;
    } finally {
      this.running = false;
    }
  }
}
