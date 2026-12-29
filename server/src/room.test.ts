import { describe, expect, it } from 'vitest';
import {
  botInput, BTN, DEFAULT_LOOK, encodeInputs, FAIR, HZ, LIGHTS, NET, packInput, parkInput, RACE, Sim, unpackSkier, venueById, WEATHERS,
  type ClientMsg, type NetSlot, type RoomSettings, type ServerMsg,
} from '@spidi-ski/shared';
import { Room, type Peer } from './room';
import type { Run } from './run';

type Of<T extends ServerMsg['type']> = Extract<ServerMsg, { type: T }>;

/** A device in a room: rides its skiers with the same simulation as the real client. */
class Device implements Peer {
  got: ServerMsg[] = [];
  sims: Sim[] = [];
  slots: NetSlot[] = [];
  private sent: number[] = [];
  /** marks these buttons in every input */
  cheat = 0;
  /** fun park: other lanes and tricks */
  seed = 1;

  constructor(readonly id: string, readonly room: Room, names: string[]) {
    expect(room.add(this, names.map((name) => ({ name, help: false, look: DEFAULT_LOOK })))).toBeNull();
  }
  send(m: ServerMsg) {
    // as over the wire
    m = JSON.parse(JSON.stringify(m)) as ServerMsg;
    this.got.push(m);
    if (m.type === 'start') {
      this.slots = m.slots.filter((s) => s.owner === this.id);
      this.sims = this.slots.map((s) => ride(m.settings, s));
      this.sent = this.slots.map(() => 0);
    }
    if (m.type === 'fix' && m.tick <= this.sims[m.k].tick) this.sims[m.k].rebase(0, m.tick, m.skier, m.racer);
  }
  last<T extends ServerMsg['type']>(type: T) {
    return this.got.filter((m): m is Of<T> => m.type === type).pop();
  }
  /** rides up to a race tick and sends the inputs */
  ride(to: number, look = [22, 16]) {
    this.sims.forEach((sim, k) => {
      while (sim.tick < to) {
        const i = sim.def.park ? parkInput(sim, 0, k ? 'stark' : 'mittel', this.seed) : botInput(sim, 0, look[k]);
        sim.step([{ ...i, buttons: i.buttons | this.cheat }]);
      }
      this.msg({ type: 'input', k, from: this.sent[k] + 1, data: encodeInputs(sim.logs[0].slice(this.sent[k])) });
      this.sent[k] = to;
    });
  }
  msg(m: ClientMsg) {
    this.room.handle(this.id, m);
  }
}

const ride = (settings: RoomSettings, s: NetSlot) =>
  new Sim(venueById(settings.trackId)!, 1, undefined, { discipline: settings.discipline, lanes: [s.lane], help: [s.help], draftFromInput: true });

/** Room with a clock moved by hand. */
function setup(onRace: (settings: RoomSettings, runs: readonly Run[]) => void = () => {}) {
  let now = 1000;
  const room = new Room('TEST', onRace, () => now);
  return {
    room,
    /** everybody rides until the race tick */
    until(tick: number, devices: Device[]) {
      now = 1000 + NET.startDelayMs + (tick / HZ) * 1000 + 50;
      devices.forEach((d) => d.ride(tick));
      room.update();
    },
  };
}

describe('network race (concept 6.2, 10)', () => {
  it('2 devices × 2 players: common start, the same finish on every device', () => {
    const { room, until } = setup();
    const a = new Device('a', room, ['Anna', 'Ben']), b = new Device('b', room, ['Cleo', 'Dario']);
    a.msg({ type: 'start' });
    expect(a.last('start')).toEqual(b.last('start'));
    expect(new Set(a.last('start')!.slots.map((s) => s.lane)).size).toBe(4);
    for (let t = 20; t < 60 * 120 && !a.last('end'); t += 20) until(t, [a, b]);
    const end = a.last('end')!;
    expect(end).toEqual(b.last('end'));
    expect(end.results).toHaveLength(4);
    expect(end.results.every((r) => !r.dnf && r.ms > 10_000)).toBe(true);
    expect(end.results.map((r) => r.ms)).toEqual([...end.results.map((r) => r.ms)].sort((x, y) => x - y));
    // the server's time is the one the player saw
    for (const d of [a, b]) d.slots.forEach((s, k) => expect(end.results.find((r) => r.idx === s.idx)!.ms).toBe(d.sims[k].racers[0].finishMs));
    room.close();
  });

  it('fun park: the server counts the points, the most points win', () => {
    let rides: readonly Run[] = [];
    const { room, until } = setup((_, runs) => (rides = runs));
    const a = new Device('a', room, ['Anna', 'Ben']), b = new Device('b', room, ['Cleo']);
    b.seed = 2;
    a.msg({ type: 'settings', settings: { trackId: 'funpark', discipline: 'abfahrt', ...FAIR } });
    expect(b.last('room')!.settings.trackId).toBe('funpark');
    a.msg({ type: 'start' });
    for (let t = 20; t < 60 * 120 && !a.last('end'); t += 20) until(t, [a, b]);
    const { results } = a.last('end')!;
    expect(results).toHaveLength(3);
    const points = results.map((r) => r.points!);
    expect(points).toEqual([...points].sort((x, y) => y - x));
    expect(points[0]).toBeGreaterThan(points[2]);
    // every device has seen its own points, and the others see them, too
    for (const d of [a, b]) d.slots.forEach((s, k) => {
      const r = results.find((x) => x.idx === s.idx)!;
      expect(r).toMatchObject({ points: d.sims[k].skiers[0].trick!.score, trick: d.sims[k].skiers[0].trick!.best!.name, dnf: false });
      expect(unpackSkier(a.last('snap')!.skiers[s.idx]).points).toBe(r.points);
    });
    expect(rides).toHaveLength(3);
    room.close();
  });

  it('three falls: out on the server and on the device, the other one races on', () => {
    const { room, until } = setup();
    const a = new Device('a', room, ['Anna']), b = new Device('b', room, ['Beat']);
    a.msg({ type: 'start' });
    const runs = (room as unknown as { race: { runs: Run[] } }).race.runs;
    let tick = 0;
    for (let k = 0; k < 3; k++) {
      until((tick += 400), [a, b]);
      runs[0].sim.hit(0, [tick, 0, 0, 0, 0, 0, 1]);
      runs[0].fixed = true;
    }
    until((tick += 6), [a, b]);
    expect(runs[0].racer).toMatchObject({ crashes: 3, dnf: true });
    expect(a.sims[0].racers[0]).toMatchObject({ crashes: 3, dnf: true });
    expect(a.last('end')).toBeUndefined();
    while (!b.last('end') && tick < 90 * HZ) until((tick += 60), [b]);
    expect(b.last('end')!.results.map((r) => [r.name, r.dnf, r.crashes])).toEqual([['Beat', false, 0], ['Anna', true, 3]]);
  });

  it('a lost connection counts as DNF and does not stop the others', () => {
    const { room, until } = setup();
    const a = new Device('a', room, ['Anna']), b = new Device('b', room, ['Ben']);
    b.msg({ type: 'start' });
    expect(b.last('start')).toBeUndefined();
    a.msg({ type: 'start' });
    until(300, [a, b]);
    // the host leaves in the middle of the race
    room.remove('a');
    expect(b.last('room')!.hostId).toBe('b');
    for (let t = 320; t < 60 * 120 && !b.last('end'); t += 20) until(t, [b]);
    expect(b.last('end')!.results.map((r) => [r.name, r.dnf])).toEqual([['Ben', false], ['Anna', true]]);
    room.close();
  });

  it('a silent device rides on without inputs and is out at the time limit', () => {
    const { room, until } = setup();
    const a = new Device('a', room, ['Anna']), b = new Device('b', room, ['Ben']);
    a.msg({ type: 'start' });
    for (let t = 20; t < 60 * 200 && !a.last('end'); t += 20) until(t, [a]);
    expect(b.last('fix')).toBeDefined();
    const limit = b.last('limit')!.tick;
    expect(limit).toBe(a.sims[0].racers[0].endTicks + (RACE.dnfAfterFirstMs / 1000) * HZ);
    const end = a.last('end')!;
    expect(end.results[0].name).toBe('Anna');
    room.close();
  });

  it('nobody rides faster than the clock, skips ticks or invents a slipstream', () => {
    const { room, until } = setup();
    const a = new Device('a', room, ['Anna']);
    a.msg({ type: 'start' });
    until(60, [a]);
    const tick = () => a.last('snap')!.skiers[0][0];
    expect(tick()).toBe(60);
    const push = packInput({ steer: 0, tuck: 127, brake: 0, buttons: 0 });
    a.msg({ type: 'input', k: 0, from: 61, data: encodeInputs(Array(500).fill(push)) });
    room.update();
    expect(tick()).toBeLessThan(60 + HZ / 2);
    a.msg({ type: 'input', k: 0, from: 400, data: encodeInputs([push]) });
    a.msg({ type: 'input', k: 1, from: 1, data: 'AAAA' });
    a.msg({ type: 'input', k: 0, from: 1, data: '%%%' });
    expect(a.last('fix')).toBeUndefined();
    room.close();

    const s2 = setup();
    const c = new Device('c', s2.room, ['Cheat']);
    c.cheat = BTN.draft;
    c.msg({ type: 'start' });
    for (let t = 20; t < 60 * 120 && !c.last('end'); t += 20) s2.until(t, [c]);
    expect(c.last('fix')).toBeDefined();
    const honest = ride({ trackId: 'uebungshang', discipline: 'abfahrt', ...FAIR }, c.slots[0]);
    for (let k = 0; k < 60 * 120 && !honest.racers[0].finishMs; k++) honest.step([botInput(honest, 0)]);
    expect(c.last('end')!.results[0].ms).toBeGreaterThan(honest.racers[0].finishMs - 50);
    s2.room.close();
  });

  it('two devices collide: the server decides, both feel the same bump, whoever sends first', () => {
    const { room, until } = setup();
    const a = new Device('a', room, ['Anna']), b = new Device('b', room, ['Ben']);
    a.msg({ type: 'start' });
    // both steer to the same line; b is always a few ticks behind
    const towards = (d: Device, side: number, to: number) => {
      const sim = d.sims[0], from = sim.tick;
      while (sim.tick < to) sim.step([{ steer: sim.tick > 60 && sim.tick < 100 ? side * 40 : 0, tuck: 0, brake: 0, buttons: 0 }]);
      d.msg({ type: 'input', k: 0, from: from + 1, data: encodeInputs(sim.logs[0].slice(from)) });
    };
    for (let t = 10; t <= 600 && !(a.last('fix') && b.last('fix')); t += 10) {
      until(t, []);
      towards(a, 1, t);
      towards(b, -1, Math.max(1, t - 6));
    }
    expect(a.last('fix')?.hit).toBeDefined();
    expect(b.last('fix')?.hit).toBe(a.last('fix')!.hit);
    room.close();
  });

  it('draws random weather once for everybody and leaves the choice of the host as it is', () => {
    const { room } = setup();
    const a = new Device('a', room, ['Anna']), b = new Device('b', room, ['Ben']);
    a.msg({ type: 'settings', settings: { trackId: 'uebungshang', discipline: 'abfahrt', weather: 'zufall', light: 'zufall' } });
    a.msg({ type: 'start' });
    const drawn = a.last('start')!.settings;
    expect(WEATHERS).toContain(drawn.weather);
    expect(LIGHTS).toContain(drawn.light);
    expect(b.last('start')!.settings).toEqual(drawn);
    expect(b.last('room')!.settings).toMatchObject({ weather: 'zufall', light: 'zufall' });
    room.close();
  });

  it('only the host changes the piste, starts and aborts; a full room refuses', () => {
    const { room } = setup();
    const a = new Device('a', room, ['A', 'B']), b = new Device('b', room, ['C', 'D']);
    b.msg({ type: 'settings', settings: { trackId: 'felsenegg', discipline: 'abfahrt', ...FAIR } });
    expect(a.last('room')!.settings.trackId).toBe('uebungshang');
    a.msg({ type: 'settings', settings: { trackId: 'felsenegg', discipline: 'abfahrt', ...FAIR } });
    expect(b.last('room')!.settings.trackId).toBe('felsenegg');
    b.msg({ type: 'ready', ready: true });
    a.msg({ type: 'start' });
    b.msg({ type: 'abort' });
    expect(a.last('aborted')).toBeUndefined();
    a.msg({ type: 'abort' });
    expect(b.last('aborted')).toEqual({ type: 'aborted', by: 'A' });
    // everybody confirms again
    expect(b.last('room')!.clients.every((c) => !c.ready)).toBe(true);
    new Device('c', room, ['E', 'F']);
    new Device('d', room, ['G', 'H']);
    expect(room.add({ id: 'e', send() {} }, [{ name: 'I', help: false, look: DEFAULT_LOOK }])).toContain('voll');
    room.close();
  });
});
