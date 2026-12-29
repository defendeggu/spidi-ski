import { describe, expect, it } from 'vitest';
import { parseSubmission, PHYSICS, replaySim, verifyRace, type Submission } from './leaderboard';
import { cleanName, publicName } from './names';
import { distinctLooks, GEAR, parseLook, parseProfile, seatLook } from './profile';
import { cupStandings, racePoints } from './race/cup';
import { medalFor, medalTimes } from './race/medals';
import { encodeInputs, MAX_REPLAY_TICKS } from './replay';
import { makeInput, unpackInput } from './skier/input';
import { headingOf, speedOf } from './skier/skier';
import { angleDiff } from './math';
import { RACE } from './race/race';
import { trackById } from './tracks/index';
import { Sim } from './sim/sim';
import { botInput } from './sim/bot';
import { TRACKS } from './tracks/index';

const def = TRACKS[0];
/** a splitscreen race of two bots as the client submits it */
function race(): { sub: Submission; sim: Sim } {
  const sim = new Sim(def, 2, undefined, { discipline: 'abfahrt', countdownMs: 3000, timeLimit: true, help: [false, true] });
  while (!sim.done) sim.step([botInput(sim, 0), botInput(sim, 1, 16)]);
  return { sim, sub: { trackId: def.id, discipline: 'abfahrt', physics: PHYSICS, runs: sim.logs.map((l, i) => ({ name: `Bot ${i}`, help: i === 1, ms: sim.racers[i].finishMs, inputs: encodeInputs(l) })) } };
}
const verify = (s: Submission) => {
  const g = verifyRace(parseSubmission(s)!);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};

describe('replays for the leaderboard (concept 6.3)', () => {
  it('the server gets exactly the time of the player, the ghost rides it again alone', () => {
    const { sub, sim } = race();
    expect(verify(sub).racers.map((r) => r.finishMs)).toEqual(sim.racers.map((r) => r.finishMs));
    const ghost = replaySim(def.id, 'abfahrt', sim.skiers.length === 2 ? -2 : 0, sim.hits[0]);
    for (const p of sim.logs[0]) ghost.step([unpackInput(p)]);
    expect(ghost.racers[0].finishMs).toBe(sim.racers[0].finishMs);
  });

  it('a player out after three falls is out on the server, too: the time of the other one stays right', () => {
    const steep = trackById('gletscherblick')!, discipline = 'riesenslalom';
    const sim = new Sim(steep, 2, undefined, { discipline, countdownMs: 3000, timeLimit: true, maxCrashes: RACE.maxCrashes });
    while (!sim.done) {
      // player 1 aims at the poles
      const sk = sim.skiers[0], r = sim.racers[0], g = sim.course.gates[r.nextGate];
      const at = g && sim.track.pointAt(g.s, g.d + g.width / 2);
      const wild = at ? makeInput(Math.max(-1, Math.min(1, -3 * angleDiff(sk.heading, headingOf(at.x - sk.pos.x, at.z - sk.pos.z)))), 0, 0, speedOf(sk) < 4 ? 1 : 0) : makeInput(0);
      sim.step([r.dnf ? makeInput(0, 0, 1) : wild, botInput(sim, 1)]);
    }
    expect(sim.racers[0]).toMatchObject({ dnf: true, crashes: 3, finishMs: 0 });
    expect(sim.racers[1].finishMs).toBeGreaterThan(0);
    const end = sim.racers[1].endTicks;
    const sub: Submission = { trackId: steep.id, discipline, physics: PHYSICS, rescue: true, runs: sim.logs.map((l, i) => ({ name: `P${i}`, help: false, ms: sim.racers[i].finishMs, inputs: encodeInputs(l.slice(0, end)) })) };
    const again = verify(sub);
    expect(again.racers.map((r) => [r.finishMs, r.dnf, r.crashes])).toEqual(sim.racers.map((r) => [r.finishMs, r.dnf, r.crashes]));
  });

  it('refuses malformed and too long submissions', () => {
    const { sub } = race();
    expect(parseSubmission(sub)).not.toBeNull();
    const run = sub.runs[0];
    for (const bad of [
      null, 1, [], {}, { ...sub, trackId: 'x' }, { ...sub, discipline: 'funpark' }, { ...sub, physics: PHYSICS + 1 }, { ...sub, runs: [] }, { ...sub, runs: Array(5).fill(run) },
      { ...sub, runs: [null] }, { ...sub, runs: [{ ...run, ms: '1' }] }, { ...sub, runs: [{ ...run, inputs: 'äö' }] },
      { ...sub, runs: [{ ...run, inputs: encodeInputs(Array(MAX_REPLAY_TICKS + 1).fill(0x80)) }] },
    ]) expect(parseSubmission(bad)).toBeNull();
  });
});

describe('World Cup', () => {
  it('gives points by place, ties the same, none without a finish', () => {
    expect(racePoints([{ ms: 50, dnf: false }, { ms: 40, dnf: false }, { ms: 0, dnf: true }, { ms: 50, dnf: false }])).toEqual([80, 100, 0, 80]);
  });
  it('adds up over three pistes; wins decide a tie', () => {
    const r = (ms: number) => ({ ms, dnf: false });
    const table = cupStandings([[r(1), r(2), r(3)], [r(2), r(1), r(3)], [r(3), r(2), r(1)]]);
    expect(table.map((t) => [t.i, t.points])).toEqual([[1, 260], [0, 240], [2, 220]]);
    expect(cupStandings([[r(5), r(5)]]).map((t) => t.i)).toEqual([0, 1]);
  });
});

describe('medals and profiles', () => {
  it('has reachable medal times on every course', () => {
    for (const t of TRACKS) for (const d of t.disciplines) {
      const m = medalTimes(t, d);
      expect(m[3]).toBeLessThan(m[2]);
      expect(m[2]).toBeLessThan(m[1]);
      expect(m[3]).toBeGreaterThan(20_000);
    }
    const gold = medalTimes(def, 'abfahrt')[3];
    expect(medalFor(def, 'abfahrt', gold)).toBe(3);
    expect(medalFor(def, 'abfahrt', gold, true)).toBe(1);
    expect(medalFor(def, 'abfahrt', gold * 2)).toBeNull();
    expect(medalFor(def, 'abfahrt', 0)).toBeNull();
  });

  it('every extra can be earned', () => {
    const most = TRACKS.reduce((n, t) => n + t.disciplines.length * 3, 0);
    for (const list of Object.values(GEAR)) for (const g of list) expect(g.need).toBeLessThanOrEqual(most);
  });

  it('reads only valid profiles and takes back gear that is not earned', () => {
    const p = { id: 'abcdef12', name: 'Mia', look: { suit: 10, helmet: 8, ski: 99, small: true, female: true }, help: 1, medals: { 'uebungshang:abfahrt': 2, 'x:y': 3, 'felsenegg:abfahrt': 9 } };
    expect(parseProfile(p)).toEqual({ id: 'abcdef12', name: 'Mia', look: { suit: 0, helmet: 8, ski: 0, small: true, female: true }, help: false, medals: { 'uebungshang:abfahrt': 2 } });
    for (const bad of [null, {}, { ...p, id: '../../x' }, { ...p, name: ' ' }, { ...p, name: 5 }]) expect(parseProfile(bad)).toBeNull();
    expect(parseLook('x').suit).toBe(0);
  });

  it('gives everybody in a race his own suit colour', () => {
    const looks = distinctLooks([seatLook(1), seatLook(1), seatLook(0), seatLook(1)]);
    expect(looks[0].suit).toBe(1);
    expect(looks[2].suit).toBe(0);
    expect(new Set(looks.map((l) => l.suit)).size).toBe(4);
    expect(new Set(distinctLooks(Array(8).fill(seatLook(3))).map((l) => l.suit)).size).toBe(8);
  });

  it('keeps rude names off the leaderboard, but not harmless ones', () => {
    expect(publicName('Sch3iss Typ')).toBe('Gast');
    expect(publicName('')).toBe('Gast');
    expect(publicName('N4zi 1')).toBe('Gast');
    for (const n of ['Mia', 'Nazira', 'Jürg', 'Zoë 7', 'Dick']) expect(publicName(n)).toBe(n);
    expect(cleanName(' a\u202e  b ')).toBe('a b');
  });
});
