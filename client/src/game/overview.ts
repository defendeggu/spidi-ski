import * as THREE from 'three';
import type { Sim } from '@spidi-ski/shared';
import { cssColor } from '../render/skierModel';
import { html, setHtml } from '../ui/html';
import { formatTime } from '../ui/hud';
import { formatPoints } from '../ui/parkRuns';

/** metres behind, above and ahead of the leader */
const BACK = 28;
const HIGH = 24;
const AHEAD = 12;

/** 3 players: the fourth field shows the leader from high behind and the standings (concept 5.4). */
export class Overview {
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 9000);
  readonly lead = new THREE.Vector3();
  private panel = document.createElement('div');
  private pos = new THREE.Vector3();

  constructor(parent: HTMLElement, rect: readonly [number, number, number, number]) {
    this.panel.className = 'hud-standings';
    const [x, y, w, h] = rect;
    Object.assign(this.panel.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
    parent.appendChild(this.panel);
  }

  /** `riders`: everybody in the simulation, the opponents too, in its order */
  update(sim: Sim, order: readonly number[], riders: readonly { name: string; color: number }[], dt: number) {
    // high behind the leader along the piste, looking a little ahead of him
    const lead = sim.skiers[order[0]];
    const tg = sim.track.tangent(lead.s);
    // at the start: stay in front of the start arch, its banner would hide the skiers
    const back = Math.max(2, Math.min(BACK, lead.s - 3));
    const want = new THREE.Vector3(lead.pos.x - tg.x * back, lead.pos.y + HIGH, lead.pos.z - tg.z * back);
    this.lead.set(lead.pos.x, lead.pos.y, lead.pos.z);
    this.pos.lerp(want, this.pos.lengthSq() ? Math.min(1, dt * 2) : 1);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(lead.pos.x + tg.x * AHEAD, lead.pos.y, lead.pos.z + tg.z * AHEAD);
    const rows = order.map((i, k) => {
      const r = sim.racers[i];
      const trick = sim.skiers[i].trick;
      const info = r.dnf ? 'nicht im Ziel' : trick ? `${formatPoints(trick.score)} P` : r.finishMs ? formatTime(r.finishMs / 1000, true) : `${Math.round((sim.skiers[i].s / sim.course.finishS) * 100)} %`;
      return html`<li>${k + 1}. <i style="background:${cssColor(riders[i].color)}"></i>${riders[i].name}<span>${info}</span></li>`;
    });
    setHtml(this.panel, html`<h3>Stand</h3><ol>${rows}</ol>`);
  }

  dispose() {
    this.panel.remove();
  }
}
