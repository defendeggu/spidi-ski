import { describe, expect, it } from 'vitest';
import { cleanName } from '../names';
import { DEFAULT_LOOK } from '../profile';
import { packSkier, parseClientMsg, unpackSkier, type NetSkier } from '../protocol';
import { Sim } from '../sim/sim';
import { TRACKS } from '../tracks/index';
import { funpark } from '../tracks/funpark';
import { ClockSync } from './clock';
import { RemoteSkier } from './remote';

describe('clock sync (concept 6.2)', () => {
  it('finds the offset of the server clock despite an uneven connection', () => {
    const c = new ClockSync();
    // server = local + 5000; the way back is slow in some samples
    for (const [up, down] of [[40, 200], [20, 22], [90, 30], [25, 300]]) {
      const sent = 1000;
      c.add(sent, sent + up + 5000, sent + up + down);
    }
    expect(Math.abs(c.offset - 5000)).toBeLessThan(5);
    expect(Math.abs(c.at(2000) - 7000)).toBeLessThan(5);
  });
});

describe('skiers of other devices', () => {
  const state = (tick: number): NetSkier => ({
    tick, x: tick, y: 0, z: 0, vx: 60, vy: 0, vz: 0, heading: 0, s: tick, d: 0, tuck: 0, brake: 0, lean: 0, slip: 0, crash: 0, grounded: true, out: false, finishMs: 0, dnf: false,
    yaw: 0, flip: 0, grab: false, points: 0,
  });

  it('moves smoothly and never backwards with jitter', () => {
    const r = new RemoteSkier();
    let last = -Infinity, biggest = 0;
    for (let t = 1; t < 600; t++) {
      // states arrive every 2 ticks, 4 to 9 ticks late
      if (t % 2 === 0) r.push(state(t - 4 - ((t * 7) % 6)), t);
      const s = r.sample(t);
      if (!s) continue;
      expect(s.x).toBeGreaterThanOrEqual(last);
      if (t > 60) biggest = Math.max(biggest, s.x - last);
      last = s.x;
    }
    expect(biggest).toBeLessThan(2.5);
    expect(last).toBeGreaterThan(570);
  });

  it('is shown where he is by now, not where he was', () => {
    const r = new RemoteSkier();
    for (let t = 1; t < 300; t++) {
      if (t % 2 === 0 && t > 8) r.push(state(t - 8), t);
      const p = r.present(t);
      if (p && t > 60) expect(Math.abs(p.x - t)).toBeLessThan(0.01);
    }
    // through the finish: he stays where the server left him
    r.push({ ...state(300), out: true }, 304);
    for (let t = 304; t < 400; t++) expect(r.present(t)!.x).toBeLessThanOrEqual(300.01);
  });

  it('stops soon when the connection is gone', () => {
    const r = new RemoteSkier();
    r.push(state(10), 12);
    expect(r.sample(500)!.x).toBeLessThan(25);
  });

  it('snapshot rows keep what is shown', () => {
    const sim = new Sim(TRACKS[0]);
    const n = unpackSkier(packSkier(sim.skiers[0], sim.racers[0], 7));
    expect(n.tick).toBe(7);
    expect(n.x).toBeCloseTo(sim.skiers[0].pos.x, 1);
    expect(n.grounded).toBe(true);
    expect(n.out).toBe(false);
  });
});

describe('skiers of other devices in the fun park', () => {
  it('turn, hold their ski and have their points', () => {
    const sim = new Sim(funpark), k = sim.skiers[0].trick!;
    Object.assign(k, { spin: 1.2, flip: -2.5, grabbing: true, score: 1250 });
    const n = unpackSkier(packSkier(sim.skiers[0], sim.racers[0], 3));
    expect(n).toMatchObject({ yaw: -1.2, flip: -2.5, grab: true, points: 1250, grounded: true, dnf: false });
    k.fakie = true;
    expect(unpackSkier(packSkier(sim.skiers[0], sim.racers[0], 3)).yaw).toBeCloseTo(Math.PI - 1.2, 1);
    // nothing more on the wire in a race
    expect(packSkier(new Sim(TRACKS[0]).skiers[0], sim.racers[0], 3)).toHaveLength(17);
  });

  it('turn on smoothly through half a turn', () => {
    const r = new RemoteSkier(), sim = new Sim(funpark);
    const at = (tick: number, yaw: number) => ({ ...unpackSkier(packSkier(sim.skiers[0], sim.racers[0], tick)), yaw });
    r.push(at(10, 3.1), 10);
    r.push(at(12, -3.1), 12);
    // halfway between two states, the short way round
    expect(Math.abs(r.sample(17)!.yaw)).toBeGreaterThan(3.1);
  });
});

describe('messages from clients', () => {
  it('accepts valid ones and cleans names', () => {
    expect(parseClientMsg('{"type":"join","room":null,"players":[{"name":"  <b>Mia\\u0000</b> ","help":true}]}')).toEqual({ type: 'join', room: null, players: [{ name: 'bMia/b', help: true, look: DEFAULT_LOOK }] });
    expect(parseClientMsg('{"type":"settings","settings":{"trackId":"uebungshang","discipline":"abfahrt"}}')).not.toBeNull();
    expect(parseClientMsg('{"type":"settings","settings":{"trackId":"funpark","discipline":"abfahrt"}}')).not.toBeNull();
    expect(cleanName('x'.repeat(100))).toHaveLength(16);
  });

  it('refuses everything else', () => {
    for (const bad of [
      '', 'null', '[]', '42', '"x"', '{', '{}', '{"type":"nonsense"}', '{"type":"__proto__"}',
      '{"type":"join"}', '{"type":"join","room":null,"players":[]}', '{"type":"join","room":null,"players":[null]}', '{"type":"join","room":"../x","players":[{}]}',
      '{"type":"join","room":null,"players":[{},{},{}]}', '{"type":"settings"}', '{"type":"settings","settings":{"trackId":"nix","discipline":"abfahrt"}}',
      '{"type":"settings","settings":{"trackId":"uebungshang","discipline":"funpark"}}', '{"type":"settings","settings":{"trackId":"funpark","discipline":"superg"}}', '{"type":"ready","ready":1}', '{"type":"ping","t":"1"}',
      '{"type":"input","k":2,"from":1,"data":""}', '{"type":"input","k":0,"from":0,"data":""}', '{"type":"input","k":0,"from":1.5,"data":""}', '{"type":"input","k":0,"from":1}',
    ]) expect(parseClientMsg(bad), bad).toBeNull();
  });
});
