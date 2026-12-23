/** Recorded cowbells (CC0, sources in samples/README.md), part of the build. */

export interface Bells {
  /** one stroke of a single bell */
  stroke: AudioBuffer;
  /** many bells at once, to be looped */
  many: AudioBuffer;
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

export async function loadBells(c: AudioContext): Promise<Bells> {
  const load = async (url: string) => c.decodeAudioData(await (await fetch(url)).arrayBuffer());
  const [stroke, many] = await Promise.all([load(new URL('./samples/bell.mp3', import.meta.url).href), load(new URL('./samples/bells.mp3', import.meta.url).href)]);
  const rate = many.sampleRate, parts = Array.from({ length: many.numberOfChannels }, (_, k) => seamless(many.getChannelData(k), Math.round(SKIP * rate), Math.round(FADE * rate)));
  const loop = c.createBuffer(parts.length, parts[0].length, rate);
  parts.forEach((p, k) => loop.getChannelData(k).set(p));
  return { stroke, many: loop };
}
