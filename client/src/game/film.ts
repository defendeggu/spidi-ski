import * as THREE from 'three';
import { viewAspect } from '../renderer';
import { setHtml, type SafeHtml } from '../ui/html';

/** A short scene after a race, drawn live in the scene of the race (rescue, award ceremony). */
export interface Film {
  readonly camera: THREE.PerspectiveCamera;
  /** what the shadow box follows */
  readonly focus: THREE.Vector3;
  /** 0..1: how loud the crowd cheers */
  readonly cheer: number;
  /** next picture; true when the film is over. `skip`: somebody pressed a key */
  update(dt: number, skip: boolean): boolean;
  dispose(): void;
}

/** from when on a key skips a film (s) */
const SKIP_FROM = 0.8;

export const ease = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** Black bars above and below the picture, the lower one with the text; a click skips the film. */
export class FilmFrame {
  private readonly panel = document.createElement('div');
  private clicked = false;

  constructor(private readonly parent: HTMLElement, text: SafeHtml, top?: SafeHtml) {
    this.panel.className = 'film';
    const [above, below] = ['film-top', 'film-text'].map((name) => {
      const el = document.createElement('div');
      el.className = name;
      this.panel.appendChild(el);
      return el;
    });
    if (top) setHtml(above, top);
    setHtml(below, text);
    this.panel.addEventListener('pointerdown', () => (this.clicked = true));
    parent.appendChild(this.panel);
    parent.classList.add('film-on');
  }

  over(time: number, duration: number, skip: boolean) {
    return time > duration || (time > SKIP_FROM && (skip || this.clicked));
  }

  /** Looks at a point: `half` is half the height of the picture between the bars at a distance of 1 m, `wide` at least half its width. */
  aim(camera: THREE.PerspectiveCamera, look: THREE.Vector3, half: number, wide = 0) {
    // the whole picture, or the field of one player in the splitscreen
    const { clientWidth: w, clientHeight } = this.panel, h = Math.max(1, clientHeight);
    camera.aspect = Math.max(0.4, w && clientHeight ? w / h : viewAspect());
    // the middle of the picture lies in the middle between the black bars, whatever height the text takes
    const [top, text] = Array.from(this.panel.children, (x) => x.clientHeight / h);
    camera.fov = (2 * Math.atan(Math.max(half / Math.max(0.4, 1 - top - text), wide / camera.aspect)) * 180) / Math.PI;
    camera.setViewOffset(1, 1, 0, (text - top) / 2, 1, 1);
    camera.lookAt(look);
  }

  dispose() {
    this.panel.remove();
    this.parent.classList.remove('film-on');
  }
}
