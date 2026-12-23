/** Recorded cowbells and spectators (CC0, sources in samples/README.md), part of the build. */

export interface Samples {
  /** one stroke of a single bell */
  stroke: AudioBuffer;
  /** loops: many bells at once, a cheering crowd, people clapping and whistling */
  bells: AudioBuffer;
  cheer: AudioBuffer;
  whistles: AudioBuffer;
}

/** the start of a cut recording is not clean; the end fades over into the beginning of the loop (s) */
const SKIP = 0.1, FADE = 1;

/** Samples of a loop without a seam: the last `fade` samples are blended into the first ones. */
export function seamless(d: Float32Array, skip: number, fade: number) {
  const n = d.length - skip - fade, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const w = Math.min(1, i / fade);
    // equal power: both parts have nothing to do with each other
    out[i] = d[skip + i] * Math.sin((w * Math.PI) / 2) + (w < 1 ? d[skip + n + i] * Math.cos((w * Math.PI) / 2) : 0);
  }
  return out;
}

export async function loadSamples(c: AudioContext): Promise<Samples> {
  const load = async (url: URL) => c.decodeAudioData(await (await fetch(url.href)).arrayBuffer());
  const loop = async (url: URL) => {
    const whole = await load(url), rate = whole.sampleRate;
    const parts = Array.from({ length: whole.numberOfChannels }, (_, k) => seamless(whole.getChannelData(k), Math.round(SKIP * rate), Math.round(FADE * rate)));
    const out = c.createBuffer(parts.length, parts[0].length, rate);
    parts.forEach((p, k) => out.getChannelData(k).set(p));
    return out;
  };
  const [stroke, bells, cheer, whistles] = await Promise.all([
    load(new URL('./samples/bell.mp3', import.meta.url)), loop(new URL('./samples/bells.mp3', import.meta.url)),
    loop(new URL('./samples/cheer.mp3', import.meta.url)), loop(new URL('./samples/whistles.mp3', import.meta.url)),
  ]);
  return { stroke, bells, cheer, whistles };
}
