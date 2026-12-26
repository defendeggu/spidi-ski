import * as THREE from 'three';
import { angleDiff, type Track } from '@spidi-ski/shared';
import { graphics } from '../renderer';

/** Places on the podium: winner in the middle, second at his right hand, third at his left (seen from the front: left and right). */
export const PODIUM = [{ x: 0, h: 0.42 }, { x: -1.15, h: 0.28 }, { x: 1.15, h: 0.18 }] as const;
const BLOCK = { w: 1.05, d: 0.82 };
/** floor of the stage (m) */
const FLOOR = { w: 6.6, d: 4.4, z: 0.5 };
const TABLE = { x: 0.98, z: 1.02, h: 0.78 };
/** the stage turns from the piste towards the sun, at most this far: the grandstand stays behind it (radians) */
const TURN = 1.25;

/** Where the stage stands: behind the finish, level on the highest point below it, its front between piste and sun. */
export function stagePlace(t: Track, sun: { x: number; z: number }) {
  const c = t.center(t.length), tg = t.tangent(t.length), { centre, radius } = t.runout, flat = Math.hypot(tg.x, tg.z);
  const back = centre + radius * 0.25, uphill = Math.atan2(-tg.x, -tg.z);
  const yaw = uphill + Math.max(-TURN, Math.min(TURN, angleDiff(uphill, Math.atan2(sun.x, sun.z))));
  const position = new THREE.Vector3(c.x + (tg.x / flat) * back, 0, c.z + (tg.z / flat) * back);
  const points = [-0.5, 0, 0.5].flatMap((a) => [-0.5, 0, 0.5].map((b) => new THREE.Vector3(a * FLOOR.w, 0, b * FLOOR.d + FLOOR.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(position)));
  position.y = Math.max(...points.map((p) => t.heightAt(p.x, p.z).y)) + 0.14;
  return { position, yaw, corners: points.filter((_, i) => i % 2 === 0 && i !== 4) };
}

function panel(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Stage in the run-out behind the finish, facing the piste: floor, podium, back wall, table for the flowers. */
export class Stage {
  /** x to the right and z towards the audience, y = 0 on the floor */
  readonly group = new THREE.Group();
  readonly table = new THREE.Vector3(TABLE.x, 0, TABLE.z);
  private readonly items: { dispose(): void }[] = [];

  constructor(t: Track, title: string, places: number, sun: { x: number; z: number }) {
    const { position, yaw } = stagePlace(t, sun);
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    this.box(FLOOR.w, 2, FLOOR.d, 0, -1, FLOOR.z, 0xe9eef6);
    this.box(3.6, 0.012, 2.1, 0, 0.006, 1.5, 0xb01e2c);
    for (const [i, p] of PODIUM.slice(0, places).entries()) {
      this.box(BLOCK.w, p.h, BLOCK.d, p.x, p.h / 2, 0, 0x1f4fb8);
      this.box(BLOCK.w + 0.03, 0.035, BLOCK.d + 0.03, p.x, p.h - 0.01, 0, 0xf4f6fa);
      if (places > 1) this.sign(0.24, 0.24 * Math.min(1, p.h / 0.26), p.x - (i ? 0 : 0.3), p.h / 2, BLOCK.d / 2 + 0.004, panel(64, 64, (g) => {
        g.fillStyle = '#1f4fb8';
        g.fillRect(0, 0, 64, 64);
        g.fillStyle = '#ffffff';
        g.font = 'italic 900 58px Arial Black, Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(i + 1), 30, 35);
      }));
    }
    // one step in front of the winner for the woman with the medals
    this.box(0.85, 0.2, 0.6, 0.35, 0.1, 0.78, 0x2b62cf);
    this.wall(title);
    this.box(0.05, TABLE.h, 0.05, TABLE.x, TABLE.h / 2, TABLE.z, 0x2b3242);
    this.add(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 24).translate(TABLE.x, TABLE.h, TABLE.z), new THREE.MeshLambertMaterial({ color: 0xf4f6fa }));
  }

  /** where the flowers stand until she takes them: the grip, just above the table */
  flowerSpot() {
    return new THREE.Vector3(TABLE.x, TABLE.h + 0.2, TABLE.z);
  }

  private wall(title: string) {
    const w = 5.8, h = 2.9, z = -1.15;
    this.box(w + 0.16, h + 0.16, 0.08, 0, h / 2 + 0.2, z - 0.05, 0x14233f);
    for (const x of [-w / 2, w / 2]) this.box(0.12, h + 0.6, 0.12, x, (h + 0.6) / 2, z - 0.1, 0x2b3242);
    this.sign(w, h, 0, h / 2 + 0.2, z, panel(1024, 512, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, 512);
      sky.addColorStop(0, '#12315f');
      sky.addColorStop(1, '#2f6fc4');
      g.fillStyle = sky;
      g.fillRect(0, 0, 1024, 512);
      // mountains
      const ridge = (color: string, points: number[]) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, 512);
        points.forEach((y, i) => g.lineTo((i / (points.length - 1)) * 1024, y));
        g.lineTo(1024, 512);
        g.fill();
      };
      ridge('#5e93d8', [330, 250, 320, 210, 300, 240, 340, 230, 310]);
      ridge('#dfeaf8', [430, 350, 410, 330, 420, 360, 400, 340, 430]);
      g.textAlign = 'center';
      g.fillStyle = '#ffffff';
      g.font = 'italic 900 78px Arial Black, Arial, sans-serif';
      g.fillText('SPIDI SKI', 512, 92);
      g.font = 'italic 700 40px Arial, sans-serif';
      g.fillStyle = '#ffd75a';
      g.fillText(title, 512, 146, 960);
    }));
  }

  private box(w: number, h: number, d: number, x: number, y: number, z: number, color: number) {
    this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), new THREE.MeshLambertMaterial({ color }));
  }

  private sign(w: number, h: number, x: number, y: number, z: number, map: THREE.Texture) {
    this.items.push(map);
    // glows a little, so it can be read in the shade
    this.add(new THREE.PlaneGeometry(w, h).translate(x, y, z), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }));
  }

  private add(g: THREE.BufferGeometry, m: THREE.Material) {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = graphics !== 'low';
    this.items.push(g, m);
    this.group.add(mesh);
  }

  dispose() {
    this.items.forEach((x) => x.dispose());
  }
}
