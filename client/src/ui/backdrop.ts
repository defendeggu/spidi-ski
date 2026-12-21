import * as THREE from 'three';
import { renderViewports } from '../renderer';

/**
 * The scene behind the menus: a snowy slope with a few pines, the camera slowly circling.
 * From M1 on the practice slope itself is shown here.
 */
export class Backdrop {
  private camera = new THREE.PerspectiveCamera(50, 1, 0.5, 2000);
  private scene: THREE.Scene | null = null;
  private raf = 0;
  private last = 0;
  private time = 0;

  show() {
    if (!this.scene) this.scene = buildScene();
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.time += dt;
      const a = this.time * 0.05;
      this.camera.position.set(Math.sin(a) * 60, 22, Math.cos(a) * 60);
      this.camera.lookAt(0, 4, 0);
      renderViewports(this.scene!, [{ camera: this.camera, rect: [0, 0, 1, 1] }]);
    };
    this.raf = requestAnimationFrame(loop);
  }

  hide() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}

function buildScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc6ea);
  scene.fog = new THREE.Fog(0xcfe3f5, 80, 400);
  scene.add(new THREE.HemisphereLight(0xdff0ff, 0x8aa0c0, 1.6));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  sun.position.set(40, 80, 30);
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(600, 48), new THREE.MeshLambertMaterial({ color: 0xf4f8ff }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const leaves = new THREE.MeshLambertMaterial({ color: 0x2f5d3a });
  const trunk = new THREE.MeshLambertMaterial({ color: 0x5a3b22 });
  for (let i = 0; i < 40; i++) {
    const a = i * 2.399, r = 25 + (i % 7) * 9;
    const s = 0.8 + ((i * 37) % 10) / 15;
    const t = new THREE.Group();
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.2, 7, 7), leaves);
    top.position.y = 5;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 2, 6), trunk);
    stem.position.y = 1;
    t.add(top, stem);
    t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    t.scale.setScalar(s);
    scene.add(t);
  }
  return scene;
}
