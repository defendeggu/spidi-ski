/**
 * Music, composed for this game and synthesized live like all sounds (no files). A small step sequencer:
 * every piece is a loop of bars with a chord each, a melody, a bass and drums on sixteenth notes.
 */
export type Tune = 'menu' | 'start' | 'finish';

interface Piece {
  bpm: number;
  /** root note of each bar (semitones from A3) and whether the chord is minor */
  chords: [number, boolean][];
  /** melody: per bar 8 eighth notes, semitones from A4, null = rest */
  lead: (number | null)[][];
  bass: number[];
  kick: number[];
  snare: number[];
  hat: number[];
  /** arpeggio of the chord: every so many sixteenths, 0 = none */
  arp: number;
}

const _ = null;
export const PIECES: Record<Tune, Piece> = {
  // swinging along a ridge: bright, a yodel-like leap in the melody
  menu: {
    bpm: 112,
    chords: [[3, false], [10, false], [0, true], [8, false], [3, false], [10, false], [8, false], [10, false]],
    lead: [
      [3, _, 7, _, 10, _, 15, _], [14, _, 10, _, _, _, 5, _], [3, _, 7, _, 12, _, 10, _], [8, _, _, 7, 8, _, _, _],
      [3, _, 7, _, 10, _, 15, _], [17, _, 14, _, 10, _, _, _], [12, _, 10, _, 8, _, 7, _], [5, _, _, _, _, _, _, _],
    ],
    bass: [0, 6, 8, 14], kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14], arp: 2,
  },
  // waiting in the start house: a heartbeat and a rising figure
  start: {
    bpm: 128,
    chords: [[0, true], [0, true], [1, false], [1, false]],
    lead: [[0, _, _, 0, _, _, 3, _], [0, _, _, 0, _, _, 5, _], [1, _, _, 1, _, _, 5, _], [1, _, _, 5, _, 8, _, _]],
    bass: [0, 2, 8, 10], kick: [0, 2, 8, 10], snare: [], hat: [0, 4, 8, 12], arp: 1,
  },
  // party in the finish area
  finish: {
    bpm: 132,
    chords: [[5, false], [0, false], [7, false], [5, false], [5, false], [0, false], [7, false], [0, false]],
    lead: [
      [9, _, 9, 12, _, 9, 5, _], [4, _, 4, 7, _, 12, _, _], [11, _, 11, 14, _, 11, 7, _], [9, _, 12, _, 9, _, _, _],
      [9, _, 9, 12, _, 9, 5, _], [4, _, 7, _, 12, _, 16, _], [14, _, 11, _, 7, _, 11, _], [12, _, _, _, 12, 12, _, _],
    ],
    bass: [0, 4, 8, 12], kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], arp: 0,
  },
};

const hz = (semis: number, base: number) => base * 2 ** (semis / 12);
/** notes are handed to the audio clock this far ahead, looked after this often (s) */
const AHEAD = 0.35;
const EVERY_MS = 100;
/** gain at full music volume, against the effects */
const MIX = 0.5;
const FADE_S = 0.25;

export class Music {
  private out: GainNode | null = null;
  private volume = 0.6;
  private tune: Tune | null = null;
  private timer = 0;
  private step = 0;
  private next = 0;
  /** gain of the piece playing: faded out when another one takes over */
  private bus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private hidden = false;

  constructor(private readonly ctx: () => AudioContext | null) {}

  /** The audio context is there: connects the music to it. */
  connect(c: AudioContext, to: AudioNode) {
    this.out = c.createGain();
    this.out.gain.value = this.volume * MIX;
    this.out.connect(to);
    this.run();
  }

  setVolume(v: number) {
    const was = this.volume;
    this.volume = Math.max(0, Math.min(1, v));
    const c = this.ctx();
    if (c && this.out) this.out.gain.setTargetAtTime(this.volume * MIX, c.currentTime, 0.03);
    if (!was !== !this.volume) this.run();
  }

  /** Plays a piece from its beginning, null: silence. The one already playing goes on. */
  play(tune: Tune | null) {
    if (tune === this.tune) return;
    this.tune = tune;
    this.run();
  }

  /** The page is hidden: no music in the background. */
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    this.run();
  }

  private run() {
    clearInterval(this.timer);
    this.timer = 0;
    const c = this.ctx();
    if (!c || !this.out) return;
    const old = this.bus;
    if (old) {
      old.gain.setTargetAtTime(0, c.currentTime, FADE_S / 3);
      setTimeout(() => old.disconnect(), (FADE_S + AHEAD) * 1000 + 400);
      this.bus = null;
    }
    if (!this.tune || !this.volume || this.hidden) return;
    this.bus = c.createGain();
    this.bus.connect(this.out);
    this.step = 0;
    this.next = c.currentTime + 0.08;
    const pump = () => {
      // a context still waiting for the first click has a clock that stands still
      if (c.state !== 'running') return;
      // after a stall (busy tab): go on from now instead of playing everything at once
      if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
      while (this.next < c.currentTime + AHEAD) this.schedule(c);
    };
    pump();
    this.timer = window.setInterval(pump, EVERY_MS);
  }

  private schedule(c: AudioContext) {
    const p = PIECES[this.tune!], six = 60 / p.bpm / 4, t = this.next;
    const bar = Math.floor(this.step / 16) % p.chords.length, k = this.step % 16;
    const [root, minor] = p.chords[bar];
    const chord = [0, minor ? 3 : 4, 7, 12];
    if (p.bass.includes(k)) this.note(c, hz(root > 5 ? root - 12 : root, 110), t, six * 1.8, 'triangle', 0.5);
    if (p.arp && k % p.arp === 0) this.note(c, hz(root + chord[(k / p.arp) % 4], 220), t, six * 1.5, 'triangle', 0.13);
    if (!p.arp && k % 4 === 2) for (const n of chord.slice(0, 3)) this.note(c, hz(root + n, 220), t, six, 'square', 0.045);
    const m = k % 2 === 0 ? p.lead[bar][k / 2] : null;
    if (m !== null) {
      this.note(c, hz(m, 440), t, six * 3, 'triangle', 0.24);
      this.note(c, hz(m, 440) * 1.005, t, six * 2.4, 'sawtooth', 0.05);
    }
    if (p.kick.includes(k)) this.note(c, 120, t, 0.16, 'sine', 0.7, 42);
    if (p.snare.includes(k)) this.hit(c, t, 0.12, 1800, 0.22);
    if (p.hat.includes(k)) this.hit(c, t, 0.04, 7000, 0.1);
    this.next += six;
    this.step++;
  }

  private note(c: AudioContext, f: number, t: number, dur: number, type: OscillatorType, vol: number, to = f) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.bus!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hit(c: AudioContext, t: number, dur: number, freq: number, vol: number) {
    if (!this.noise) {
      this.noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.bus!);
    src.start(t, 0, dur + 0.02);
  }
}
