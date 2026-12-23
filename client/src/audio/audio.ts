import { Music } from './music';
import { loadSamples, type Samples } from './samples';

/** master gain at full volume (0.6, the default, gives the mix of the versions up to 0.5.0) */
const MASTER = 0.58;

/** Leaves everything up to 0.7 as it is and rounds off louder peaks below 1, instead of clipping them hard. */
function softLimit(c: AudioContext) {
  const shape = c.createWaveShaper(), n = 4097, knee = 0.7, range = 4;
  shape.curve = Float32Array.from({ length: n }, (_, i) => {
    const x = ((i / (n - 1)) * 2 - 1) * range, a = Math.abs(x);
    return a <= knee ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee)));
  });
  // the curve covers inputs from -1 to 1 only
  const fit = c.createGain();
  fit.gain.value = 1 / range;
  fit.connect(shape);
  return { input: fit, shape };
}

/** bells and voices behind their limiters: well above the wind, the voices on top */
const STADIUM_GAIN = 1.4, VOICES_GAIN = 3.8;
/** loudness of the recorded spectators and of the noise below them */
const CHEER_GAIN = 1.5, WHISTLE_GAIN = 0.9, MURMUR = 0.22;

/** how much deeper or higher the recorded bell sounds: big and small bells */
const BELL_RATES = [0.62, 0.74, 0.86, 1, 1.16, 1.34];
/** a swung bell strikes this long after the last time (s), and rings on so long */
const SWING = 0.19, RING = 1.4;
/** loudness of the swung bells and of the many bells in the background, against the voices */
const BELL_GAIN = 1.5, BED_GAIN = 1.6;

/**
 * Sound effects synthesized live with WebAudio (like Spidi Race), works offline. Only the cowbells and
 * the cheering are recordings (samples/, CC0).
 * The context starts on the first user gesture (browser autoplay rules).
 */
class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private out: ReturnType<typeof softLimit> | null = null;
  private samples: Samples | null = null;
  /** bells, and the spectators' voices: both limited so that they may be loud without distortion */
  private stadium: DynamicsCompressorNode | null = null;
  private voices: DynamicsCompressorNode | null = null;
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
        this.out = softLimit(this.ctx);
        this.master.connect(this.out.input);
        this.out.shape.connect(this.ctx.destination);
        this.stadium = this.limited(this.ctx, this.master, STADIUM_GAIN, -20);
        // the voices are pressed harder: loud without higher peaks
        this.voices = this.limited(this.ctx, this.master, VOICES_GAIN, -36);
        this.music.connect(this.ctx, this.master);
        // without the recordings the crowd is only a murmur
        loadSamples(this.ctx).then((x) => (this.samples = x)).catch(() => {});
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /** Channel with its own limiter in front of the master. */
  private limited(c: AudioContext, master: AudioNode, gain: number, threshold: number) {
    const limit = c.createDynamicsCompressor(), out = c.createGain();
    limit.threshold.value = threshold;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.2;
    out.gain.value = gain;
    limit.connect(out).connect(master);
    return limit;
  }

  /** A tone gliding from f0 to f1 Hz, starting `delay` seconds from now. */
  private tone(f0: number, f1: number, dur: number, type: OscillatorType = 'square', vol = 0.3, delay = 0, out: AudioNode | null = this.master) {
    const c = this.ctx;
    if (!c || !out || this.muted) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(out);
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
    crowd: GainNode; bed: GainNode; fans: GainNode; playing: boolean; lfos: OscillatorNode[]; srcs: AudioBufferSourceNode[];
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
    // crowd: noise in the bands of an open "aah" (many voices), each swelling at its own pace
    const crowd = c.createGain();
    crowd.gain.value = 0;
    crowd.connect(this.voices ?? this.master);
    const fans = c.createGain();
    fans.gain.value = 0;
    fans.connect(this.voices ?? this.master);
    const bed = c.createGain();
    bed.gain.value = 0;
    bed.connect(this.stadium ?? this.master);
    const lfos: OscillatorNode[] = [], voices = [[520, 2.2, 1, 0.31], [1080, 3, 1, 0.47], [2500, 3.5, 0.45, 0.73]].map(([freq, q, vol, pace]) => {
      const v = mk('bandpass', freq, q), lfo = c.createOscillator(), depth = c.createGain();
      v.g.gain.value = vol;
      v.g.disconnect();
      v.g.connect(crowd);
      lfo.frequency.value = pace;
      depth.gain.value = vol * 0.35;
      lfo.connect(depth).connect(v.g.gain);
      lfo.start();
      lfos.push(lfo);
      return v.src;
    });
    this.loops = { wind: w.g, windF: w.f, edge: e.g, edgeF: e.f, crowd, bed, fans, playing: false, lfos, srcs: [w.src, e.src, ...voices] };
  }

  /**
   * Spectators near the finish (concept 7.1): louder the closer a player is (`near` 0..1), roaring when he
   * rides into the stadium and crosses the line, with cowbells ringing and shouts all the time.
   */
  crowd(near: number, dt: number) {
    const l = this.loops, c = this.ctx;
    if (!l || !c) return;
    this.cheer = Math.max(0, this.cheer - dt * 0.16);
    // the noise grows while a skier comes closer
    const loud = Math.max(Math.min(1, this.cheer), near * near * 0.75);
    const level = this.muted ? 0 : near * (0.9 + loud * 4.5);
    l.crowd.gain.setTargetAtTime(level * MURMUR, c.currentTime, 0.3);
    this.playLoops(l);
    l.fans.gain.setTargetAtTime(this.muted ? 0 : near * (0.35 + loud), c.currentTime, 0.25);
    l.bed.gain.setTargetAtTime(this.muted ? 0 : Math.min(1, near * (0.35 + loud)) * BED_GAIN, c.currentTime, 0.3);
    if (level > 0.03 && c.currentTime > this.bellsAt) {
      // several people swing their bells, each at his own pace; the louder the more of them
      this.bellsAt = c.currentTime + 0.2 + Math.random() * (1.1 - loud * 0.75);
      const rate = BELL_RATES[Math.floor(Math.random() * BELL_RATES.length)] * (0.97 + Math.random() * 0.06), swings = 3 + Math.floor(Math.random() * 5);
      // big bells swing slower; no two strokes are alike
      let at = 0;
      for (let k = 0; k < swings; k++) {
        this.cowbell(rate * (k % 2 ? 1 : 0.992), Math.min(1, 0.25 + level * 0.2) * BELL_GAIN * (0.55 + Math.random() * 0.45), at);
        at += (SWING / Math.sqrt(rate)) * (0.88 + Math.random() * 0.24);
      }
      if (Math.random() < loud * 0.35) this.shout(level);
    }
  }

  /** Starts the recorded loops as soon as they are there. */
  private playLoops(l: NonNullable<typeof this.loops>) {
    const c = this.ctx, x = this.samples;
    if (l.playing || !c || !x) return;
    l.playing = true;
    for (const [buffer, gain, out] of [[x.bells, 1, l.bed], [x.cheer, CHEER_GAIN, l.fans], [x.whistles, WHISTLE_GAIN, l.fans]] as const) {
      const src = c.createBufferSource(), g = c.createGain();
      src.buffer = buffer;
      src.loop = true;
      g.gain.value = gain;
      src.connect(g).connect(out);
      src.start();
      l.srcs.push(src);
    }
  }

  /** One stroke of a real Swiss cowbell, `rate` = deeper or higher. */
  private cowbell(rate: number, vol: number, delay: number) {
    const c = this.ctx;
    if (!c || !this.stadium || !this.samples || this.muted) return;
    const src = c.createBufferSource(), g = c.createGain(), t = c.currentTime + delay;
    src.buffer = this.samples.stroke;
    src.playbackRate.value = rate;
    g.gain.setValueAtTime(vol, t);
    g.gain.setTargetAtTime(0, t + RING * 0.4, RING * 0.25);
    src.connect(g).connect(this.stadium);
    src.start(t);
    src.stop(t + RING);
  }

  /** "Hopp!" or a whistle out of the crowd. */
  private shout(level: number) {
    if (Math.random() < 0.5) this.tone(1900, 2700 + Math.random() * 300, 0.35, 'sine', level * 0.12, 0, this.stadium);
    else this.tone(330 + Math.random() * 120, 520 + Math.random() * 160, 0.28, 'sawtooth', level * 0.1, 0, this.stadium);
  }

  private heli: { srcs: AudioScheduledSourceNode[]; out: GainNode } | null = null;

  /** Rescue helicopter: noise chopped by the blades, and the whine of the turbine. */
  helicopter(on: boolean) {
    const c = this.ctx;
    if (!on || !c || !this.master) {
      this.heli?.srcs.forEach((s) => s.stop());
      this.heli?.out.disconnect();
      this.heli = null;
      return;
    }
    if (this.heli) return;
    const out = c.createGain(), chop = c.createGain(), src = c.createBufferSource(), low = c.createBiquadFilter(), blades = c.createOscillator(), depth = c.createGain(), whine = c.createOscillator(), thin = c.createGain();
    out.gain.setValueAtTime(0, c.currentTime);
    out.gain.linearRampToValueAtTime(2.4, c.currentTime + 0.8);
    src.buffer = this.noiseBuffer(c);
    src.loop = true;
    low.type = 'lowpass';
    low.frequency.value = 420;
    chop.gain.value = 0.5;
    blades.type = 'sawtooth';
    blades.frequency.value = 17;
    depth.gain.value = 0.5;
    whine.type = 'triangle';
    whine.frequency.value = 1150;
    thin.gain.value = 0.008;
    blades.connect(depth).connect(chop.gain);
    src.connect(low).connect(chop).connect(out);
    whine.connect(thin).connect(out);
    out.connect(this.master);
    const srcs = [src, blades, whine];
    srcs.forEach((s) => s.start());
    this.heli = { srcs, out };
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
    this.loops?.lfos.forEach((o) => o.stop());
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
