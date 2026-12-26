// A small round map in the corner, turned to match the screen, so the zoo can be found.
import { SIZE, ROADS, BLOCK, WATER } from '../world/city.js';
import { railPoint, LOOP } from '../world/rail.js';

const SCALE = .42; // map pixels per metre
const COLORS = { towers: '#6f95e8', flats: '#d9765a', park: '#57b544', zoo: '#ffb02e', funfair: '#d070e8', stadium: '#f4f4f4', petrol: '#ff4a3a', base: '#a6ff2e', yard: '#c01818', river: '#57b544' };

export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.frame = 0;
  }

  draw(sim, view) {
    if (this.sim === sim && this.frame++ % 4) return;
    this.sim = sim;
    const g = this.g, mid = this.canvas.width / 2, p = sim.player;
    const yaw = view.mode === 'iso' ? view.camYaw : view.look.yaw;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#3f7a34';
    g.fillRect(0, 0, mid * 2, mid * 2);
    // The way the camera looks is up.
    g.setTransform(-cos * SCALE, -sin * SCALE, sin * SCALE, -cos * SCALE, mid, mid);
    g.translate(-p.x, -p.z);
    g.fillStyle = '#4d505b';
    g.fillRect(0, 0, SIZE, SIZE);
    for (const b of sim.blocks) { g.fillStyle = COLORS[b.kind]; g.fillRect(b.x0, b.z0, BLOCK, BLOCK); }
    g.fillStyle = '#3f9be8';
    g.fillRect(-40, WATER.z0, SIZE + 80, WATER.z1 - WATER.z0);
    g.fillStyle = '#4d505b';
    for (const x of ROADS) g.fillRect(x - 3, WATER.z0, 6, WATER.z1 - WATER.z0);
    g.strokeStyle = '#14202c'; g.lineWidth = 3;
    g.beginPath();
    for (let s = 0; s <= LOOP; s += 34) { const at = railPoint(s); s ? g.lineTo(at.x, at.z) : g.moveTo(at.x, at.z); }
    g.stroke();
    const dot = (x, z, r, c) => { g.fillStyle = c; g.fillRect(x - r, z - r, r * 2, r * 2); };
    for (const c of sim.life.train.cars) if (c.state === 'rail') dot(c.x, c.z, 4, '#ffffff');
    for (const a of sim.life.animals) if (a.free) dot(a.x, a.z, 2.5, '#8a4a1a');
    // Signs stay upright and never fall off the edge of the map.
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = 'bold 10px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const sign = (x, z, text, color) => {
      const dx = x - p.x, dz = z - p.z;
      let u = (-cos * dx + sin * dz) * SCALE, v = -(sin * dx + cos * dz) * SCALE;
      const far = Math.hypot(u, v), edge = mid - 11;
      if (far > edge) { u *= edge / far; v *= edge / far; }
      g.fillStyle = '#14202c'; g.fillText(text, mid + u + 1, mid + v + 1);
      g.fillStyle = color; g.fillText(text, mid + u, mid + v);
    };
    const zoo = sim.blocks.filter(b => b.kind === 'zoo');
    sign(zoo.reduce((n, b) => n + b.x0 + 12, 0) / zoo.length, zoo.reduce((n, b) => n + b.z0 + 12, 0) / zoo.length, 'ZOO', '#ffffff');
    if (sim.life.wheel) sign(sim.life.wheel.x, sim.life.wheel.z, '✺', '#ffffff');
    sign(sim.base.x0 + 12, sim.base.z0 + 12, '⌂', '#ffffff');
    // The player: an arrow.
    const way = p.yaw - yaw;
    g.translate(mid, mid);
    g.rotate(-way);
    g.fillStyle = '#14202c'; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(-6, 6); g.fill();
    g.fillStyle = '#a6ff2e'; g.beginPath(); g.moveTo(0, -5); g.lineTo(3.5, 4); g.lineTo(-3.5, 4); g.fill();
  }
}
