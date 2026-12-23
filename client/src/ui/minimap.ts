import type { Track } from '@spidi-ski/shared';

/** A skier on the map. */
export interface MapDot {
  x: number;
  z: number;
  /** css colour of the suit */
  color: string;
  /** the player this map belongs to: bigger, drawn last */
  me: boolean;
}

/** free margin around the piste (px) */
const PAD = 10;

/** Scale and offset that fit a piste into a square: x to the right, z down (north up on the real pistes). */
export function mapFit(b: { x0: number; x1: number; z0: number; z1: number }, size: number) {
  const w = b.x1 - b.x0, h = b.z1 - b.z0;
  const k = (size - 2 * PAD) / Math.max(w, h, 1);
  const ox = (size - w * k) / 2 - b.x0 * k, oy = (size - h * k) / 2 - b.z0 * k;
  return (x: number, z: number): [number, number] => [x * k + ox, z * k + oy];
}

/** Map of the piste at the top right, like in Spidi Race: line, start, finish and all skiers as dots. */
export class Minimap {
  readonly canvas = document.createElement('canvas');
  private readonly ground = document.createElement('canvas');
  private readonly to: (x: number, z: number) => [number, number];
  private readonly ratio = Math.min(2, window.devicePixelRatio || 1);

  constructor(
    t: Track,
    finishS: number,
    private readonly size: number,
  ) {
    this.canvas.className = 'hud-map';
    for (const c of [this.canvas, this.ground]) c.width = c.height = Math.round(size * this.ratio);
    this.canvas.style.width = this.canvas.style.height = `${size}px`;
    this.to = mapFit(t.bounds(), size);
    const g = this.context(this.ground);
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    for (let s = 0; s <= finishS; s += 5) {
      const p = t.center(s);
      g.lineTo(...this.to(p.x, p.z));
    }
    g.strokeStyle = 'rgba(0, 20, 50, 0.7)';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    g.lineWidth = 2.5;
    g.stroke();
    // start yellow, finish red
    for (const [s, color] of [[0, '#ffcc00'], [finishS, '#e8202c']] as const) {
      const p = t.center(s), [x, y] = this.to(p.x, p.z);
      g.fillStyle = color;
      g.fillRect(x - 3.5, y - 3.5, 7, 7);
    }
  }

  private context(c: HTMLCanvasElement) {
    const g = c.getContext('2d')!;
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    return g;
  }

  draw(dots: readonly MapDot[]) {
    const g = this.context(this.canvas);
    g.clearRect(0, 0, this.size, this.size);
    g.drawImage(this.ground, 0, 0, this.size, this.size);
    for (const d of [...dots].sort((a, b) => Number(a.me) - Number(b.me))) {
      const [x, y] = this.to(d.x, d.z);
      g.beginPath();
      g.arc(x, y, d.me ? 5.5 : 4, 0, Math.PI * 2);
      g.fillStyle = d.color;
      g.fill();
      g.lineWidth = d.me ? 2 : 1;
      g.strokeStyle = d.me ? '#fff' : 'rgba(0, 0, 0, 0.6)';
      g.stroke();
    }
  }
}
