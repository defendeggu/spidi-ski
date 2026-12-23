import { expect, it } from 'vitest';
import { cheats, ODI, typeCheat } from './cheats';
import { chooseProfile, freeProfiles, seatPlayer } from './ui/players';
import { parsePrefs } from './ui/prefs';

it('unlocks once, also after other keys, and is gone after a reload', () => {
  const prefs = parsePrefs(null);
  expect(freeProfiles(prefs, 0, [])).toEqual([null]);
  let hits = 0;
  for (const k of ['x', 'm', 'a', 'Shift', ...'gicpass', ...'magicpass']) if (typeCheat(k)) hits++;
  expect(hits).toBe(1);
  expect(cheats.odi).toBe(true);
  expect(freeProfiles(prefs, 0, [])).toEqual([null, ODI.id]);
  chooseProfile(prefs, 0, ODI.id);
  expect(seatPlayer(prefs, 0)).toMatchObject({ name: 'Odi', ace: true, help: false });
  expect(parsePrefs(JSON.stringify(prefs)).seatProfile[0]).toBeNull();
});
