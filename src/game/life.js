// Everything in the city that moves by itself apart from the traffic: train, animals, boats and the big wheel.
import { SIZE, WATER, BLOCK } from '../world/city.js';
import { railPoint, DECK, LOOP } from '../world/rail.js';

const HERDS = { elephant: 2, giraffe: 3, lion: 3, penguin: 6 };
const PACE = { elephant: 2.2, giraffe: 2.8, lion: 4.5, penguin: 1.6, boat: 5 };
export const CARRIAGES = 4, GAP = 8, TRAIN_SPEED = 14;
export const WHEEL_R = 11;

export class Life {
  constructor(sim) {
    this.sim = sim;
    this.reset();
  }

  reset() {
    const s = this.sim, r = s.r;
    this.animals = [];
    for (const block of s.blocks.filter(b => b.kind === 'zoo'))
      for (let i = 0; i < HERDS[block.animal]; i++) {
        const x = block.x0 + 5 + r() * 14, z = block.z0 + 5 + r() * 14;
        this.animals.push({ kind: block.animal, block, x, y: 0, z, yaw: r() * 7, vx: 0, vy: 0, vz: 0, turn: r() * 3, free: false, calm: 0 });
      }
    for (let i = 0; i < 4; i++)
      this.animals.push({ kind: 'boat', x: 20 + i * SIZE / 4, y: 0, z: (WATER.z0 + WATER.z1) / 2 + (i % 2 ? 4 : -4), yaw: i % 2 ? Math.PI / 2 : -Math.PI / 2, vx: 0, vy: 0, vz: 0, calm: 0 });
    this.train = { s: 0, wait: 0, cars: [] };
    this.#newTrain(10);
    const fair = s.blocks.find(b => b.wheel);
    this.wheel = fair && { ...fair.wheel, spin: 0, state: 'turning', dir: 1, t: 0, roll: 0, fall: 0 };
    this.pumps = s.world.buildings.filter(b => b?.kind === 'pump').map(b => ({ b, t: -1, gone: false }));
  }

  #newTrain(at) {
    this.train.s = at;
    this.train.cars = Array.from({ length: CARRIAGES }, (_, i) => {
      const p = railPoint(at - i * GAP);
      return { state: 'rail', x: p.x, y: DECK + 1, z: p.z, yaw: p.yaw, pitch: 0, roll: 0, t: 0 };
    });
  }

  update(dt) {
    this.#train(dt);
    for (const a of this.animals) a.kind === 'boat' ? this.#boat(dt, a) : this.#animal(dt, a);
    this.#wheel(dt);
    this.#pumps(dt);
  }

  /** Something went off, or drove past: throw what is within reach. Nothing alive gets hurt. */
  blast(x, y, z, reach) {
    const s = this.sim;
    for (const c of this.train.cars)
      if (c.state === 'rail' && Math.hypot(c.x - x, c.y + 1 - y, c.z - z) < reach + 2) this.#derail(c, x, z);
    for (const a of this.animals) {
      const d = Math.hypot(a.x - x, a.z - z);
      if (a.held || a.calm > 0 || d > reach + 1.5 || Math.abs(a.y + 1 - y) > reach + 3) continue;
      a.calm = 1.2;
      a.vx = (a.x - x) / (d || 1) * 9; a.vz = (a.z - z) / (d || 1) * 9; a.vy = 11;
      if (a.block) a.free = true;
      s.emit('animal', { kind: a.kind, x: a.x, y: a.y, z: a.z });
    }
    const w = this.wheel;
    if (w?.state === 'turning' && Math.hypot(w.x - x, w.y - y, w.z - z) < reach + 2) this.#loose(x);
  }

  // ---------------------------------------------------------------- train

  /** Lifts one carriage off the line; those behind it come off the rails. */
  unhook(c) {
    const behind = this.train.cars[this.train.cars.indexOf(c) + 1];
    if (behind) this.#derail(behind, behind.x + Math.sin(behind.yaw), behind.z + Math.cos(behind.yaw));
    c.state = 'held';
  }

  #derail(c, fx, fz) {
    const train = this.train.cars, i = train.indexOf(c);
    // Whatever is coupled behind comes off too.
    for (let k = i; k < train.length; k++) {
      const o = train[k];
      if (o.state !== 'rail') continue;
      const d = Math.hypot(o.x - fx, o.z - fz) || 1;
      Object.assign(o, { state: 'flying', t: -(k - i) * .12, vx: Math.sin(o.yaw) * TRAIN_SPEED * .7 + (o.x - fx) / d * 5, vz: Math.cos(o.yaw) * TRAIN_SPEED * .7 + (o.z - fz) / d * 5, vy: 5 });
    }
    this.sim.emit('derail', { x: c.x, y: c.y, z: c.z });
  }

  #train(dt) {
    const t = this.train, world = this.sim.world;
    if (t.cars.every(c => c.state === 'gone')) {
      if ((t.wait += dt) < 9) return;
      t.wait = 0;
      // Come back somewhere with track under all of it.
      for (let tries = 0; tries < 20; tries++) {
        const at = this.sim.r() * LOOP;
        if (Array.from({ length: CARRIAGES }, (_, i) => railPoint(at - i * GAP)).some(p => !world.solid(p.x, DECK + .5, p.z))) continue;
        this.#newTrain(at);
        this.sim.emit('train', { x: t.cars[0].x, z: t.cars[0].z });
        return;
      }
      return;
    }
    t.s += TRAIN_SPEED * dt;
    for (const [i, c] of t.cars.entries()) {
      if (c.state === 'rail') {
        const p = railPoint(t.s - i * GAP);
        Object.assign(c, { x: p.x, z: p.z, yaw: p.yaw });
        if (!world.solid(c.x, DECK + .5, c.z)) this.#derail(c, c.x - Math.sin(c.yaw), c.z - Math.cos(c.yaw));
      } else if (c.state === 'flying') {
        if ((c.t += dt) < 0) continue;
        c.vy -= 20 * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        c.pitch += 2.2 * dt; c.roll += 3 * dt;
        if (c.y <= .5 || (c.t > .3 && world.solid(c.x, c.y, c.z)) || c.t > 5) {
          c.state = 'gone';
          this.sim.explode(c.x, Math.max(1, c.y), c.z, 4.5, 'rocket');
        }
      }
    }
  }

  // ---------------------------------------------------------------- animals and boats

  #animal(dt, a) {
    const s = this.sim, world = s.world;
    a.calm -= dt;
    if (a.held) return;
    if (a.block && !a.free && a.block.fences.some(id => world.buildings[id].cells.size < world.buildings[id].cells0.length)) {
      a.free = true;
      s.emit('animal', { kind: a.kind, x: a.x, y: a.y, z: a.z });
    }
    const floor = a.y > 0 ? s.surface(a.x, a.z, a.y) : 0;
    if (a.y > floor || a.vy > 0) { // bouncing, or falling
      a.vy -= 26 * dt;
      const x = a.x + a.vx * dt, z = a.z + a.vz * dt;
      if (!world.solid(x, a.y + 1, z)) { a.x = x; a.z = z; }
      a.y = Math.max(a.vy > 0 ? 0 : floor, a.y + a.vy * dt);
      if (a.y <= floor && a.vy <= 0) a.vx = a.vz = a.vy = 0;
    } else if (a.y > 0) { // sitting on a roof, looking about
      if ((a.turn -= dt) <= 0) { a.turn = 1 + s.r() * 3; a.yaw += (s.r() - .5) * 2.5; }
    } else {
      if ((a.turn -= dt) <= 0) { a.turn = 1 + s.r() * 3; a.yaw += (s.r() - .5) * 2.5; }
      const step = PACE[a.kind] * (a.free ? 1.8 : 1) * dt;
      const x = a.x + Math.sin(a.yaw) * step, z = a.z + Math.cos(a.yaw) * step;
      const pen = a.block && !a.free;
      const out = pen ? x < a.block.x0 + 4 || x > a.block.x0 + BLOCK - 4 || z < a.block.z0 + 4 || z > a.block.z0 + BLOCK - 4
        : x < 1 || z < 1 || x > SIZE - 1 || z > SIZE - 1 || (z > WATER.z0 && z < WATER.z1);
      if (out || world.solid(x + Math.sin(a.yaw) * 1.5, .5, z + Math.cos(a.yaw) * 1.5)) { a.yaw += 2 + s.r() * 2; a.turn = 1; }
      else { a.x = x; a.z = z; }
    }
    a.x = Math.max(-6, Math.min(SIZE + 6, a.x));
    a.z = Math.max(-6, Math.min(SIZE + 6, a.z));
  }

  #boat(dt, a) {
    a.calm -= dt;
    a.x += Math.sin(a.yaw) * PACE.boat * dt;
    if (a.x > SIZE + 40) a.x = -40;
    if (a.x < -40) a.x = SIZE + 40;
    if (a.y > 0 || a.vy > 0) {
      a.vy -= 26 * dt;
      a.y = Math.max(0, a.y + a.vy * dt);
      if (!a.y) { a.vy = 0; this.sim.emit('splash', { x: a.x, z: a.z }); }
    }
  }

  // ---------------------------------------------------------------- the big wheel

  #loose(fromX) {
    const w = this.wheel;
    Object.assign(w, { state: 'rolling', dir: fromX > w.x ? -1 : 1, t: 0 });
    this.sim.emit('wheel', { x: w.x, y: w.y, z: w.z });
  }

  #wheel(dt) {
    const w = this.wheel, s = this.sim;
    if (!w) return;
    if (w.state === 'turning') {
      w.spin += .35 * dt;
      const stand = s.world.buildings[w.stand];
      if (stand.cells.size < stand.cells0.length * .65) this.#loose(w.x + (s.r() - .5));
    } else if (w.state === 'rolling') {
      // Drops to the ground and rolls off through whatever is there.
      w.t += dt;
      w.y = Math.max(WHEEL_R, w.y - 8 * dt);
      const speed = Math.min(14, w.t * 9);
      w.x += w.dir * speed * dt;
      w.spin -= w.dir * speed / WHEEL_R * dt;
      const front = w.x + w.dir * WHEEL_R * .8;
      const cells = [1.5, 5, 9].flatMap(h => s.world.explode(front, h, w.z, 2.6));
      if (cells.length) s.emit('bricks', { cells, x: front, y: 4, z: w.z, power: 9 });
      s.shove(front, 3, w.z, 4);
      if (w.t > 8 || w.x < -5 || w.x > SIZE + 5) { w.state = 'toppling'; w.t = 0; }
    } else if (w.state === 'toppling') {
      w.fall = Math.min(Math.PI / 2, w.fall + (w.t += dt) * 2 * dt);
      if (w.fall >= Math.PI / 2) {
        w.state = 'down';
        for (const k of [-7, 0, 7]) s.explode(w.x + k, 2, w.z + WHEEL_R * .6, 5, 'rocket');
      }
    }
  }

  // ---------------------------------------------------------------- petrol pumps

  #pumps(dt) {
    for (const p of this.pumps) {
      if (p.gone) continue;
      if (p.t < 0) { if (p.b.cells.size < p.b.cells0.length) p.t = .35; continue; }
      if ((p.t -= dt) > 0) continue;
      p.gone = true;
      const i = p.b.cells0[0], [x, , z] = this.sim.world.coords(i);
      this.sim.explode(x + .5, 2, z + 1, 8, 'mega');
    }
  }
}
