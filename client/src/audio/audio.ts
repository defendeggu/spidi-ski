import { Music } from './music';

/** master gain at full volume (0.6, the default, gives the mix of the versions up to 0.5.0) */
const MASTER = 0.58;

/**
 * Sound effects synthesized live with WebAudio (like Spidi Race): no files, works offline.
 * The context starts on the first user gesture (browser autoplay rules).
 */
class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private volume = 0.6;
  readonly music = new Music(() => this.ctx);

  get muted() {
    return this.volume === 0;
  }

  /** Volume 0 (off) .. 1, also for the sounds playing right now. */
  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.volume * MASTER, this.ctx.currentTime, 0.02);
  }

  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume * MASTER;
        this.master.connect(this.ctx.destination);
        this.music.connect(this.ctx, this.master);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /** A tone gliding from f0 to f1 Hz, starting `delay` seconds from now. */
  private tone(f0: number, f1: number, dur: number, type: OscillatorType = 'square', vol = 0.3, delay = 0) {
    const c = this.ctx;
    if (!c || !this.master || this.muted) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Filtered noise burst (thump, swish). */
  private noise(dur: number, freq: number, vol = 0.3, type: BiquadFilterType = 'lowpass') {
    const c = this.ctx;
    if (!c || !this.master || this.muted) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer(c);
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }

  private buf: AudioBuffer | null = null;
  private noiseBuffer(c: AudioContext) {
    if (!this.buf) {
      this.buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.buf;
  }

  // ---------------------------------------------------------------- riding loops (wind, edges)

  private loops: {
    wind: GainNode; windF: BiquadFilterNode; edge: GainNode; edgeF: BiquadFilterNode;
    crowd: GainNode; crowdLfo: OscillatorNode; srcs: AudioBufferSourceNode[];
  } | null = null;
  /** cheering after an arrival, decays */
  private cheer = 0;
  private bellsAt = 0;

  /** Starts the continuous riding sounds (concept 7.1: wind depends on the speed, scraping edges). */
  startRide() {
    const c = this.ctx;
    if (!c || !this.master || this.loops) return;
    const mk = (type: BiquadFilterType, freq: number, q: number) => {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuffer(c);
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master!);
      src.start();
      return { src, f, g };
    };
    const w = mk('lowpass', 400, 0.7);
    const e = mk('bandpass', 2400, 1.2);
    // crowd: band-passed noise (many voices) with a slow swell
    const cr = mk('bandpass', 1100, 0.8);
    const swell = c.createGain();
    swell.gain.value = 0.75;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.35;
    const depth = c.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth).connect(swell.gain);
    cr.g.disconnect();
    cr.g.connect(swell).connect(this.master);
    lfo.start();
    this.loops = { wind: w.g, windF: w.f, edge: e.g, edgeF: e.f, crowd: cr.g, crowdLfo: lfo, srcs: [w.src, e.src, cr.src] };
  }

  /**
   * Spectators near the finish (concept 7.1): louder the closer player 1 is (`near` 0..1), loud for a
   * while after somebody came in, with cowbells now and then.
   */
  crowd(near: number, dt: number) {
    const l = this.loops, c = this.ctx;
    if (!l || !c) return;
    this.cheer = Math.max(0, this.cheer - dt * 0.25);
    // the noise grows while a skier comes closer
    const loud = Math.max(Math.min(1, this.cheer), near * near * 0.55);
    const level = this.muted ? 0 : near * (0.05 + loud * 0.22);
    l.crowd.gain.setTargetAtTime(level, c.currentTime, 0.3);
    if (level > 0.03 && c.currentTime > this.bellsAt) {
      this.bellsAt = c.currentTime + 0.6 + Math.random() * (2.5 - loud * 2);
      const f = 700 + Math.random() * 500;
      [0, 0.11, 0.22].forEach((d) => this.tone(f, f * 0.98, 0.14, 'triangle', level * 0.6, d));
    }
  }

  /** Somebody crossed the finish line: the crowd cheers, much longer for a best time. */
  cheerUp(record = false) {
    this.cheer = record ? 2 : 1;
  }

  /** Per frame: speed in m/s, slip 0..1, on the ground. */
  ride(speed: number, slip: number, grounded: boolean) {
    const l = this.loops, c = this.ctx;
    if (!l || !c) return;
    const t = c.currentTime;
    const v = Math.min(1, speed / 33);
    l.wind.gain.setTargetAtTime(this.muted ? 0 : 0.05 + v * v * 0.5, t, 0.1);
    l.windF.frequency.setTargetAtTime(250 + v * 1400, t, 0.1);
    const scrape = grounded ? Math.min(1, slip * 1.5) * Math.min(1, speed / 10) : 0;
    l.edge.gain.setTargetAtTime(this.muted ? 0 : scrape * 0.35 + (grounded ? v * 0.04 : 0), t, 0.05);
    l.edgeF.frequency.setTargetAtTime(1800 + slip * 1600, t, 0.1);
  }

  stopRide() {
    this.loops?.srcs.forEach((s) => s.stop());
    this.loops?.crowdLfo.stop();
    this.loops = null;
  }

  push() {
    this.noise(0.07, 3000, 0.12, 'highpass');
  }
  land(impact: number) {
    this.noise(0.18, 300, Math.min(0.6, 0.15 + impact * 0.08));
  }
  net() {
    this.tone(180, 90, 0.25, 'triangle', 0.25);
    this.noise(0.2, 900, 0.3, 'bandpass');
  }
  /** countdown beep, the start signal higher and longer */
  beep(go = false) {
    this.tone(go ? 1320 : 880, go ? 1320 : 880, go ? 0.45 : 0.16, 'square', 0.14);
  }
  /** a gate passed: short bright ding */
  gate() {
    this.tone(1568, 1568, 0.12, 'triangle', 0.12);
    this.tone(2093, 2093, 0.18, 'triangle', 0.08, 0.06);
  }
  /** a gate missed: low buzz */
  miss() {
    this.tone(220, 160, 0.35, 'sawtooth', 0.12);
  }
  /** a gate pole brushed with the shoulder: plastic slap */
  brush() {
    this.noise(0.08, 1400, 0.3, 'bandpass');
    this.tone(320, 240, 0.08, 'triangle', 0.12);
  }
  split() {
    this.tone(1046, 1046, 0.08, 'triangle', 0.08);
  }
  jump() {
    this.noise(0.12, 1800, 0.15, 'bandpass');
  }
  /** a fall: thump, snow and a little tumble of tones (funny, not painful) */
  crash() {
    this.noise(0.5, 500, 0.5);
    [520, 440, 370, 300].forEach((f, i) => this.tone(f, f * 0.8, 0.12, 'triangle', 0.1, 0.1 + i * 0.1));
  }
  finish() {
    // cowbells and a short fanfare in the finish area
    [880, 1175, 880, 1175].forEach((f, i) => this.tone(f, f * 0.99, 0.18, 'triangle', 0.12, i * 0.14));
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, i === 3 ? 0.5 : 0.14, 'square', 0.1, 0.6 + i * 0.12));
  }

  unlockRider() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, i === 4 ? 0.6 : 0.12, 'square', 0.12, i * 0.09));
  }
  menuMove() {
    this.tone(600, 650, 0.04, 'square', 0.06);
  }
  menuOk() {
    this.tone(700, 1050, 0.08, 'square', 0.1);
  }
}

export const audio = new Audio();
