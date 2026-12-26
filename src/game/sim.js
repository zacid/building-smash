// The whole game without pictures or sound. It reports what happened in `events`; the screen and speakers react to those.
import { generateCity, rng, SIZE, HEIGHT, ROADS, WATER, CELL, ROAD } from '../world/city.js';
import { newRoute, advance, routePosition } from '../world/streets.js';
import { WEAPONS, weapon } from './weapons.js';
import { Life } from './life.js';

export const STARS = [.04, .1, .2];
export const EDGE = 8; // how far into the green belt one may go
export const HOSE = 34; // how far the water cannon reaches
export const flies = kind => kind === 'jet' || kind === 'heli';
export const REBUILD = 4.5; // seconds for the city to fly back together
const CAR_COLORS = [0xe0453a, 0x3a7be0, 0xf2c230, 0xf08a2a, 0x9b59d0, 0xf4f4f4, 0x30c4c9, 0xff7ab8];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const inWater = (x, z) => z > WATER.z0 && z < WATER.z1 && !ROADS.some(c => Math.abs(x - c) < ROAD / 2);

export const VEHICLES = {
  monster: { r: 2.3, h: 4, max: 20, accel: 18, turn: 2, seat: 4 },
  racer: { r: 1.6, h: 1.8, max: 34, accel: 26, turn: 2.6, seat: 1.6 },
  jet: { r: 3, h: 2.4, max: 30, accel: 20, turn: 2.1, seat: 2 },
  bike: { r: .9, h: 2.2, max: 19, accel: 24, turn: 3, seat: 1.8 },
  dino: { r: 2.6, h: 9, max: 14, accel: 24, turn: 2.2, seat: 9 },
  heli: { r: 2.6, h: 3.6, max: 22, accel: 18, turn: 2.3, seat: 2 },
  fire: { r: 2.3, h: 3.8, max: 22, accel: 18, turn: 2.1, seat: 4 },
};

export class Sim {
  constructor(seed = 1) { this.reset(seed); }

  reset(seed) {
    this.seed = seed;
    this.r = rng(seed * 7919 + 1);
    const city = generateCity(seed);
    // The home base: the park west of the start, kept open for the vehicles.
    const base = city.blocks.find(b => b.kind === 'park' && b.bx === 0 && b.bz === 1);
    base.kind = 'base';
    city.trees = city.trees.filter(t => !(t.x > base.x0 && t.x < base.x0 + 24 && t.z > base.z0 && t.z < base.z0 + 24));
    this.world = city.world; this.blocks = city.blocks;
    this.trees = city.trees.map(t => ({ ...t, alive: true }));
    this.base = base;
    this.events = [];
    this.time = 0;
    this.player = {
      x: base.x0 + 12, y: 0, z: base.z0 + 14, vy: 0, yaw: Math.PI / 2, ground: true, vehicle: null,
      weapon: 'rocket', ammo: { rocket: Infinity }, cool: 0, push: [0, 0], moving: 0,
    };
    const car = (kind, x, z, y = 0) => ({ kind, x, y, z, yaw: Math.PI / 2, speed: 0, vy: 0 });
    this.vehicles = [
      car('monster', base.x0 + 5, base.z0 + 19),
      car('racer', base.x0 + 18, base.z0 + 20),
      car('jet', base.x0 + 12, base.z0 + 6),
      car('dino', base.x0 + 21, base.z0 + 11),
      car('bike', base.x0 + 4, base.z0 + 11),
    ];
    const yard = city.blocks.find(b => b.kind === 'yard');
    this.vehicles.push(car('heli', yard.x0 + 17, yard.z0 + 17), car('fire', yard.x0 + 7, yard.z0 + 16));
    this.vehicles[6].yaw = 0;
    this.carried = null; // what the helicopter is holding
    this.spray = null; // the water cannon's arc
    this.firing = false;
    this.vehicles[3].yaw = Math.PI; // the dinosaur shows its face
    for (const v of this.vehicles) { v.home = [v.x, v.z, v.yaw]; v.stride = 0; v.vy = 0; }
    this.rebuilding = 0;
    this.cars = [];
    for (let i = 0; i < 58; i++) {
      const c = { state: 'drive', kind: i === 0 || i === 25 ? 'bigfoot' : i >= 46 ? 'cycle' : i % 9 === 4 ? 'bus' : i % 7 === 3 ? 'icecream' : 'car', color: CAR_COLORS[i % CAR_COLORS.length] };
      this.#spawnCar(c);
      this.cars.push(c);
    }
    this.shots = []; this.bombs = []; this.holes = []; this.beams = []; this.showers = []; this.chunks = [];
    this.pickups = [];
    const crates = ['cluster', 'mega', 'laser', 'meteor', 'hole'];
    // The first crate sits in plain view so that it is found straight away.
    this.pickups.push({ id: 'cluster', x: ROADS[1], z: base.z0 + 14, alive: true, wait: 0 });
    for (const id of [...crates, ...crates, 'mega', 'laser']) {
      const p = { id, alive: true, wait: 0 };
      this.#placePickup(p);
      this.pickups.push(p);
    }
    this.stars = 0;
    this.life = new Life(this);
  }

  get smashed() { return this.world.destroyed / this.world.total; }
  emit(type, data) { this.events.push({ type, ...data }); }

  #spawnCar(c) {
    for (let tries = 0; tries < 30; tries++) {
      c.route = newRoute(this.r);
      const p = routePosition(c.route);
      Object.assign(c, { x: p.x, y: 0, z: p.z, yaw: p.yaw });
      const far = !this.player || Math.hypot(p.x - this.player.x, p.z - this.player.z) > 40;
      if (far && !this.cars.some(o => o !== c && Math.hypot(o.x - p.x, o.z - p.z) < 8)) break;
    }
    Object.assign(c, { state: 'drive', speed: c.kind === 'cycle' ? 3.5 + this.r() * 2 : 6 + this.r() * 4, stuck: 0, roll: 0, pitch: 0, t: 0 });
  }

  #placePickup(p) {
    for (let tries = 0; tries < 40; tries++) {
      const along = 8 + this.r() * (SIZE - 16), road = ROADS[Math.floor(this.r() * ROADS.length)];
      [p.x, p.z] = this.r() < .5 ? [road, along] : [along, road];
      if (Math.hypot(p.x - this.player.x, p.z - this.player.z) > 25
        && !this.pickups.some(o => o !== p && Math.hypot(o.x - p.x, o.z - p.z) < 20)) break;
    }
  }

  // ---------------------------------------------------------------- one step

  /**
   * input: { x, z: walking direction in the world (walk) ; drive: -1..1, steer: -1..1 (vehicles);
   *          jump, down, fire: held; use: pressed this step; aim: {x,y,z} }
   */
  update(dt, input) {
    this.time += dt;
    const p = this.player;
    if (this.rebuilding > 0 && (this.rebuilding -= dt) <= 0) this.emit('rebuilt', {});
    if (input.use) this.#use();
    if (p.vehicle) this.#drive(dt, input); else this.#walk(dt, input);
    for (const v of this.vehicles) if (v !== p.vehicle) this.#coast(dt, v);
    p.cool -= dt;
    const kind = p.vehicle?.kind, ready = this.rebuilding <= 0;
    this.spray = null;
    // What the mouse button does depends on the seat: water, the magnet, or the weapon in hand.
    if (kind === 'fire') { if (input.fire && input.aim && ready) this.#spray(dt, input.aim); }
    else if (kind === 'heli') { if (input.fire && !this.firing && ready) this.#magnet(); }
    else if (input.fire && input.aim && p.cool <= 0 && ready) this.fire(input.aim);
    this.firing = !!input.fire;
    this.aim = input.aim ?? this.aim;
    this.#traffic(dt);
    this.#shots(dt);
    this.#bombs(dt);
    this.#beams(dt);
    this.#showers(dt);
    this.#holes(dt);
    this.#collapse();
    this.#chunks(dt);
    this.life.update(dt);
    this.#carry(dt);
    this.#pickups(dt);
    while (this.stars < STARS.length && this.smashed >= STARS[this.stars]) this.emit('star', { n: ++this.stars });
  }

  // ---------------------------------------------------------------- putting it all back

  /** Every building, tree and car comes back, ready to be smashed again. Crates and weapons stay as they are. */
  rebuild() {
    if (this.rebuilding > 0) return;
    this.rebuilding = REBUILD;
    this.shots = []; this.bombs = []; this.holes = []; this.beams = []; this.showers = []; this.chunks = [];
    const bricks = this.world.restore();
    for (const t of this.trees) t.alive = true;
    for (const c of this.cars) if (c.state !== 'drive') this.#spawnCar(c);
    this.stars = 0;
    this.carried = null;
    this.spray = null;
    this.life.reset();
    // Nobody gets walled in: whoever now stands inside a building goes home.
    const p = this.player;
    for (const v of this.vehicles) {
      if (!this.#blocked(v.x, v.z, v.y, VEHICLES[v.kind].r, VEHICLES[v.kind].h)) continue;
      if (p.vehicle === v) p.vehicle = null;
      Object.assign(v, { x: v.home[0], y: 0, z: v.home[1], yaw: v.home[2], speed: 0, vy: 0 });
    }
    if (!p.vehicle && this.#blocked(p.x, p.z, p.y)) Object.assign(p, { x: this.base.x0 + 12, y: 0, z: this.base.z0 + 14, vy: 0, push: [0, 0] });
    this.emit('rebuild', { bricks, seconds: REBUILD });
  }

  // ---------------------------------------------------------------- walking

  #blocked(x, z, y, r = .4, h = 1.8) {
    const w = this.world;
    for (let cy = Math.floor(y + .01); cy <= Math.floor(y + h); cy++)
      for (let cz = Math.floor(z - r); cz <= Math.floor(z + r); cz++)
        for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++)
          if (w.solid(cx, cy, cz)) return true;
    return false;
  }

  #walk(dt, input) {
    const p = this.player;
    let mx = input.x || 0, mz = input.z || 0;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    p.moving = Math.min(1, len);
    const wet = p.y < .1 && inWater(p.x, p.z);
    const speed = (wet ? 6 : 11) * dt;
    const vx = mx * speed + p.push[0] * dt, vz = mz * speed + p.push[1] * dt;
    p.push[0] *= Math.exp(-4 * dt); p.push[1] *= Math.exp(-4 * dt);
    for (const [axis, d] of [['x', vx], ['z', vz]]) {
      if (!d) continue;
      const next = { x: p.x, z: p.z, [axis]: clamp(p[axis] + d, -EDGE, SIZE + EDGE) };
      if (!this.#blocked(next.x, next.z, p.y)) p[axis] = next[axis];
      else if (p.ground && !this.#blocked(next.x, next.z, Math.floor(p.y) + 1.01)) { p[axis] = next[axis]; p.y = Math.floor(p.y) + 1.01; }
    }
    if (input.jump && p.ground) { p.vy = 15; p.ground = false; this.emit('jump', {}); }
    p.vy -= 32 * dt;
    if (p.vy < -18) p.vy = -18;
    let y = p.y + p.vy * dt;
    if (p.vy > 0 && this.#blocked(p.x, p.z, y)) { p.vy = 0; y = p.y; }
    if (p.vy <= 0 && (y <= 0 || this.#blocked(p.x, p.z, y))) {
      if (!p.ground && p.vy < -8) this.emit('land', { x: p.x, y: Math.max(0, y), z: p.z, wet });
      y = y <= 0 ? 0 : Math.floor(y) + 1;
      p.vy = 0; p.ground = true;
    } else p.ground = false;
    p.y = y;
    // Never stay stuck inside something that appeared around us.
    if (this.#blocked(p.x, p.z, p.y)) p.y += 8 * dt;
    if (wet && p.moving && this.r() < dt * 6) this.emit('splash', { x: p.x, z: p.z });
  }

  // ---------------------------------------------------------------- vehicles

  nearVehicle() {
    const p = this.player;
    let best = null, d = 5;
    for (const v of this.vehicles) {
      const dist = Math.hypot(v.x - p.x, v.z - p.z) - VEHICLES[v.kind].r + 1.5;
      if (dist < d && Math.abs(v.y - p.y) < 4) { best = v; d = dist; }
    }
    return best;
  }

  #use() {
    const p = this.player;
    if (p.vehicle) {
      const v = p.vehicle, r = VEHICLES[v.kind].r + 1;
      p.vehicle = null;
      this.#drop();
      // Step out on the first side that has room; in the air one floats down.
      for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
        p.x = clamp(v.x + Math.sin(v.yaw + a) * r, -EDGE, SIZE + EDGE);
        p.z = clamp(v.z + Math.cos(v.yaw + a) * r, -EDGE, SIZE + EDGE);
        p.y = v.y;
        if (!this.#blocked(p.x, p.z, p.y)) break;
      }
      p.vy = 0; p.ground = false; p.yaw = v.yaw;
      this.emit('exit', { kind: v.kind });
    } else {
      const v = this.nearVehicle();
      if (!v) return;
      p.vehicle = v;
      this.emit('enter', { kind: v.kind });
    }
  }

  #coast(dt, v) {
    v.speed *= Math.exp(-2.5 * dt);
    if (Math.abs(v.speed) < .1) v.speed = 0;
    if (v.y > 0) {
      v.vy = Math.max(-6, v.vy - 8 * dt);
      const y = Math.max(0, v.y + v.vy * dt);
      // A jet left in the air settles on whatever roof is under it.
      if (this.world.solid(v.x, y, v.z)) v.vy = 0; else { v.y = y; if (!y) v.vy = 0; }
    }
    if (v.speed) {
      v.x = clamp(v.x + Math.sin(v.yaw) * v.speed * dt, -EDGE, SIZE + EDGE);
      v.z = clamp(v.z + Math.cos(v.yaw) * v.speed * dt, -EDGE, SIZE + EDGE);
    }
  }

  #drive(dt, input) {
    const p = this.player, v = p.vehicle, s = VEHICLES[v.kind], jet = v.kind === 'jet', heli = v.kind === 'heli', air = jet || heli;
    const want = input.drive || 0;
    if (want) v.speed += want * s.accel * dt * (want * v.speed < 0 ? 2.2 : 1);
    else v.speed *= Math.exp(-(heli ? 2.4 : jet ? 1.6 : 1.1) * dt);
    v.speed = clamp(v.speed, -s.max * .35, s.max);
    const grip = air ? 1 : clamp(Math.abs(v.speed) / 6, 0, 1) * Math.sign(v.speed || 1);
    v.yaw -= (input.steer || 0) * s.turn * (v.kind === 'dino' ? 1 : grip) * dt;
    if (v.kind === 'dino') this.#dino(dt, input, v);
    if (air) {
      const lift = (input.jump ? 1 : 0) - (input.down ? 1 : 0);
      v.vy += (lift * (heli ? 13 : 16) - v.vy) * Math.min(1, 5 * dt);
      v.y = clamp(v.y + v.vy * dt, 0, HEIGHT + 6);
      // Flying forward on the ground takes off by itself.
      if (v.y < 3 && (heli ? want : v.speed > 14) && !input.down) v.y += 6 * dt;
    }
    let nx = v.x + Math.sin(v.yaw) * v.speed * dt, nz = v.z + Math.cos(v.yaw) * v.speed * dt;
    if (nx < -EDGE || nx > SIZE + EDGE) { v.speed *= -.4; nx = v.x; }
    if (nz < -EDGE || nz > SIZE + EDGE) { v.speed *= -.4; nz = v.z; }
    v.x = nx; v.z = nz;
    this.#ram(dt, v);
    Object.assign(p, { x: v.x, y: v.y, z: v.z, yaw: v.yaw, vy: 0, ground: false });
    if (input.honk) this.emit(v.kind === 'dino' ? 'roar' : v.kind === 'fire' ? 'siren' : 'honk', { kind: v.kind });
  }

  /** Heavy footsteps, and Space for a jump that shakes the ground where it lands. */
  #dino(dt, input, v) {
    if (input.jump && v.y <= 0) { v.vy = 17; v.y = .01; this.emit('jump', {}); }
    if (v.y > 0) {
      v.vy -= 36 * dt;
      v.y = Math.max(0, v.y + v.vy * dt);
      if (!v.y) {
        v.vy = 0;
        this.explode(v.x, 1.5, v.z, 7.5, 'stomp');
      }
      return;
    }
    v.stride += Math.abs(v.speed) * dt;
    if (v.stride > 4) { v.stride -= 4; this.emit('step', { x: v.x, y: 0, z: v.z }); }
  }

  /** Whatever a moving vehicle drives or flies into gets smashed. */
  #ram(dt, v) {
    const s = VEHICLES[v.kind], fast = Math.abs(v.speed), way = Math.sign(v.speed || 1);
    const fx = v.x + Math.sin(v.yaw) * way * s.r * .7, fz = v.z + Math.cos(v.yaw) * way * s.r * .7;
    const lift = v.kind === 'monster' ? 2.6 : .8;
    if (fast > 2 || Math.abs(v.vy) > 3) {
      const radius = v.kind === 'monster' ? 3.8 : v.kind === 'jet' ? 3 : v.kind === 'bike' ? 1.1 : v.kind === 'heli' ? 2.4 : v.kind === 'fire' ? 3 : 1.6 + fast / 30;
      // The dinosaur is tall: feet, body and head all break things.
      const cells = v.kind === 'dino'
        ? [[2.2, 4.4], [5.4, 3.2], [8.2, 2.4]].flatMap(([h, r]) => this.world.explode(fx, v.y + h, fz, r))
        : this.world.explode(fx, v.y + lift, fz, radius);
      if (cells.length) {
        this.emit('bricks', { cells, x: fx, y: v.y + lift, z: fz, power: 6 + fast * .4 });
        this.emit('crunch', { x: fx, y: v.y, z: fz, size: cells.length });
        v.speed *= v.kind === 'racer' ? .72 : v.kind === 'monster' ? .93 : v.kind === 'dino' ? .94 : .9;
      }
    }
    if (fast > 3) this.life.blast(fx, v.y + (v.kind === 'dino' ? 7 : 1), fz, s.r);
    for (const c of this.cars) {
      if (c.state !== 'drive' || Math.abs(c.y - v.y) > 3 || Math.hypot(c.x - v.x, c.z - v.z) > s.r + 1.6) continue;
      if (fast > 3) this.#launch(c, v.x, v.y, v.z, 8 + fast * .5);
    }
    for (const t of this.trees)
      if (t.alive && v.y < 3 && fast > 3 && Math.hypot(t.x - v.x, t.z - v.z) < s.r + .6) this.#fell(t, v.x, v.z);
  }

  // ---------------------------------------------------------------- water cannon and magnet

  /** The top of whatever is under a point: a roof, a bridge deck, or the ground. */
  surface(x, z, y) {
    for (let cy = Math.min(Math.floor(y), HEIGHT - 1); cy >= 0; cy--) if (this.world.solid(x, cy, z)) return cy + 1;
    return 0;
  }

  /** A point on the water's path; t runs from the nozzle (0) to the aimed spot (1). */
  static arc(s, t, out = {}) {
    out.x = s.from.x + (s.aim.x - s.from.x) * t;
    out.z = s.from.z + (s.aim.z - s.from.z) * t;
    out.y = s.from.y + (s.aim.y - s.from.y) * t + 4 * s.lift * t * (1 - t);
    return out;
  }

  #spray(dt, aim) {
    const p = this.player;
    const from = { x: p.x + Math.sin(p.yaw) * .6, y: p.y + 4.4, z: p.z + Math.cos(p.yaw) * .6 };
    const far = Math.hypot(aim.x - from.x, aim.z - from.z), k = Math.min(1, HOSE / (far || 1));
    const to = { x: from.x + (aim.x - from.x) * k, y: k < 1 ? Math.max(0, aim.y * k) : aim.y, z: from.z + (aim.z - from.z) * k };
    // A hose bucks about, so it chews a patch instead of drilling one hole.
    const sway = Math.sin(this.time * 8) * 2.2, side = Math.hypot(to.x - from.x, to.z - from.z) || 1;
    to.x -= (aim.z - from.z) * k / side * sway;
    to.z += (aim.x - from.x) * k / side * sway;
    to.y = Math.max(0, to.y + Math.sin(this.time * 5.3) * 1.8);
    const s = { from, aim: to, lift: Math.hypot(to.x - from.x, to.z - from.z) * .09, end: 1.6 };
    const at = {};
    // The water stops at the first thing in its way.
    for (let t = .06; t <= 1.6; t += .015) {
      Sim.arc(s, t, at);
      if (at.y <= 0 || this.world.solid(at.x, at.y, at.z)) { s.end = t; break; }
    }
    s.hit = Sim.arc(s, s.end);
    this.spray = s;
    if ((this.hose = (this.hose ?? 0) - dt) > 0) return;
    this.hose = .07;
    const { x, y, z } = s.hit;
    if (y > .4) {
      const cells = this.world.explode(x, y, z, 2.3);
      if (cells.length) this.emit('bricks', { cells, x: s.from.x, y: s.from.y, z: s.from.z, power: 9 });
    }
    this.shove(x, Math.max(1, y), z, 2.5, 11);
    for (const t of this.trees) if (t.alive && y < 5 && Math.hypot(t.x - x, t.z - z) < 1.8) this.#fell(t, from.x, from.z);
  }

  /** The nearest thing under the helicopter that the magnet could lift. */
  grabbable() {
    const v = this.player.vehicle;
    if (v?.kind !== 'heli' || this.carried) return null;
    let best = null, near = 5.5;
    const look = (type, obj) => {
      const d = Math.hypot(obj.x - v.x, obj.z - v.z);
      if (d < near && obj.y <= v.y + 1.5) { near = d; best = { type, obj }; }
    };
    for (const c of this.cars) if (c.state === 'drive') look('car', c);
    for (const c of this.life.train.cars) if (c.state === 'rail') look('train', c);
    for (const a of this.life.animals) if (a.kind !== 'boat') look('animal', a);
    return best;
  }

  #magnet() {
    if (this.carried) return this.#drop();
    const found = this.grabbable();
    if (!found) return this.emit('miss', {});
    const { type, obj } = found;
    if (type === 'car') obj.state = 'held';
    else if (type === 'train') this.life.unhook(obj);
    else { obj.held = true; obj.vx = obj.vy = obj.vz = 0; if (obj.block) obj.free = true; }
    this.carried = found;
    this.emit('grab', { kind: obj.kind ?? type, x: obj.x, y: obj.y, z: obj.z });
  }

  #drop() {
    if (!this.carried) return;
    const { type, obj } = this.carried, v = this.vehicles[5];
    const vx = Math.sin(v.yaw) * v.speed, vz = Math.cos(v.yaw) * v.speed;
    this.carried = null;
    if (type === 'car') Object.assign(obj, { state: 'flying', dropped: true, vx, vz, vy: 0, t: 0, spin: [(this.r() - .5) * 3, this.r() - .5, (this.r() - .5) * 3] });
    else if (type === 'train') Object.assign(obj, { state: 'flying', vx, vz, vy: 0, t: 0 });
    else Object.assign(obj, { held: false, vx: vx * .5, vz: vz * .5, vy: -.1 });
    this.emit('drop', { kind: obj.kind ?? type, x: obj.x, y: obj.y, z: obj.z });
  }

  /** The load swings up on its cable and follows the helicopter. */
  #carry(dt) {
    if (!this.carried) return;
    const { obj } = this.carried, v = this.vehicles[5], k = 1 - Math.exp(-7 * dt);
    obj.x += (v.x - obj.x) * k;
    obj.z += (v.z - obj.z) * k;
    obj.y += (Math.max(0, v.y - 4.5) - obj.y) * k;
  }

  // ---------------------------------------------------------------- traffic

  #launch(c, fx, fy, fz, power) {
    const dx = c.x - fx, dz = c.z - fz, d = Math.hypot(dx, dz) || 1;
    c.state = 'flying';
    c.vx = dx / d * power; c.vz = dz / d * power; c.vy = 6 + power * .6;
    c.spin = [(this.r() - .5) * 10, (this.r() - .5) * 6, (this.r() - .5) * 10];
    c.t = 0;
    this.emit('carhit', { x: c.x, y: c.y, z: c.z });
  }

  #traffic(dt) {
    const p = this.player;
    for (const c of this.cars) {
      if (c.state === 'held') continue;
      if (c.state === 'gone') {
        if ((c.t -= dt) <= 0) this.#spawnCar(c);
        continue;
      }
      if (c.state === 'flying') {
        c.t += dt;
        c.vy -= 22 * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        c.pitch += c.spin[0] * dt; c.yaw += c.spin[1] * dt; c.roll += c.spin[2] * dt;
        if ((c.t > .15 && (c.y <= 0 || this.world.solid(c.x, c.y + .5, c.z))) || c.t > 6) {
          c.state = 'gone';
          const x = c.x, y = Math.max(.5, c.y), z = c.z;
          c.t = 7;
          // A monkey on a bike just bounces off home; cars go bang.
          if (c.kind === 'cycle') this.emit('animal', { kind: 'monkey', x, y, z });
          else this.explode(x, y, z, c.dropped ? 4.5 : 2.4, 'car');
          c.dropped = false;
        }
        continue;
      }
      // Wait behind anything that is in the way, but not for ever.
      const dx = Math.sin(c.yaw), dz = Math.cos(c.yaw);
      const ahead = o => {
        const rx = o.x - c.x, rz = o.z - c.z, f = rx * dx + rz * dz;
        return f > .5 && f < 6 && Math.abs(rx * dz - rz * dx) < 1.8 && (o.y ?? 0) < 2;
      };
      const wait = c.stuck < 3 && (ahead(p) || this.vehicles.some(ahead) || this.cars.some(o => o !== c && o.state === 'drive' && ahead(o)));
      c.stuck = wait ? c.stuck + dt : Math.max(0, c.stuck - dt * .5);
      if (!wait) advance(c.route, c.speed * dt, this.r);
      const t = routePosition(c.route);
      const k = Math.min(1, dt * 10);
      c.x += (t.x - c.x) * k; c.z += (t.z - c.z) * k;
      const turn = Math.atan2(Math.sin(t.yaw - c.yaw), Math.cos(t.yaw - c.yaw));
      c.yaw += turn * Math.min(1, dt * 8);
    }
  }

  #fell(t, fx, fz) {
    t.alive = false;
    this.emit('tree', { tree: t, x: t.x, z: t.z, fx, fz });
  }

  // ---------------------------------------------------------------- weapons

  muzzle() {
    const p = this.player;
    if (p.vehicle?.kind === 'dino') // out of its mouth
      return { x: p.x + Math.sin(p.yaw) * 5.4, y: p.y + 7.6, z: p.z + Math.cos(p.yaw) * 5.4 };
    if (p.vehicle) {
      const s = VEHICLES[p.vehicle.kind];
      return { x: p.x + Math.sin(p.yaw) * s.r, y: p.y + s.seat * .7, z: p.z + Math.cos(p.yaw) * s.r };
    }
    return { x: p.x + Math.sin(p.yaw) * .9, y: p.y + 1.5, z: p.z + Math.cos(p.yaw) * .9 };
  }

  select(id) {
    if ((this.player.ammo[id] ?? 0) > 0) { this.player.weapon = id; this.emit('switch', { id }); }
  }

  cycle(step) {
    const have = WEAPONS.filter(w => (this.player.ammo[w.id] ?? 0) > 0).map(w => w.id);
    const i = have.indexOf(this.player.weapon);
    this.select(have[(i + step + have.length) % have.length]);
  }

  fire(aim) {
    const p = this.player, w = weapon(p.weapon);
    if (!p.vehicle) p.yaw = Math.atan2(aim.x - p.x, aim.z - p.z);
    const m = this.muzzle();
    let dx = aim.x - m.x, dy = aim.y - m.y, dz = aim.z - m.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    dx /= d; dy /= d; dz /= d;
    p.cool = w.cooldown;
    if (w.id === 'laser') this.beams.push({ t: w.duration, from: m, to: m, tick: 0 });
    else if (w.id === 'meteor') this.showers.push({ x: aim.x, z: aim.z, left: w.count, next: 0 });
    else this.shots.push({ kind: w.id, x: m.x, y: m.y, z: m.z, dx, dy, dz, speed: w.speed, life: 4, dist: w.id === 'hole' ? d : Infinity });
    this.emit('fire', { id: w.id, ...m, dx, dy, dz });
    if (w.ammo !== Infinity && --p.ammo[w.id] <= 0) { delete p.ammo[w.id]; p.weapon = 'rocket'; this.emit('empty', { id: w.id }); }
  }

  /** A blast: takes bricks, throws cars, fells trees and gives the player a harmless shove. */
  explode(x, y, z, r, kind = 'rocket') {
    const cells = this.world.explode(x, y, z, r);
    this.emit('explosion', { x, y, z, r, kind });
    if (cells.length) this.emit('bricks', { cells, x, y, z, power: 5 + r * 2 });
    const reach = kind === 'mega' ? r * 2.4 : r + 2;
    this.shove(x, y, z, reach, 6 + r * 1.6);
    for (const t of this.trees) if (t.alive && y < r + 5 && Math.hypot(t.x - x, t.z - z) < reach - 1) this.#fell(t, x, z);
    const p = this.player, d = Math.hypot(p.x - x, p.y + 1 - y, p.z - z);
    if (!p.vehicle && d < reach && d > .1) {
      const k = (1 - d / reach) * 22;
      p.push = [(p.x - x) / d * k, (p.z - z) / d * k];
      p.vy = Math.max(p.vy, k * .5); p.ground = false;
    }
  }

  /** Throws whatever is moving near a point: cars, train, animals, boats. */
  shove(x, y, z, reach, power = 10) {
    for (const c of this.cars)
      if (c.state === 'drive' && Math.hypot(c.x - x, c.y + 1 - y, c.z - z) < reach) this.#launch(c, x, y, z, power);
    this.life.blast(x, y, z, reach);
  }

  #hitsSomething(x, y, z) {
    if (y <= 0 || this.world.solid(x, y, z)) return true;
    if (this.cars.some(c => c.state === 'drive' && Math.hypot(c.x - x, c.y + 1 - y, c.z - z) < 1.7)) return true;
    if (this.life.train.cars.some(c => c.state === 'rail' && Math.hypot(c.x - x, c.y + 1 - y, c.z - z) < 2.2)) return true;
    if (this.life.animals.some(a => Math.hypot(a.x - x, a.y + 1.2 - y, a.z - z) < 1.6)) return true;
    return this.trees.some(t => t.alive && Math.abs(t.x - x) < t.s && Math.abs(t.z - z) < t.s && y < 4.5 * t.s);
  }

  #shots(dt) {
    this.shots = this.shots.filter(s => {
      let left = s.speed * dt;
      s.life -= dt;
      while (left > 0) {
        const step = Math.min(.4, left);
        left -= step;
        s.x += s.dx * step; s.y += s.dy * step; s.z += s.dz * step;
        s.dist -= step;
        if (this.#hitsSomething(s.x, s.y, s.z) || s.dist <= 0) { this.#impact(s); return false; }
      }
      const out = s.x < -40 || s.z < -40 || s.x > SIZE + 40 || s.z > SIZE + 40 || s.y > HEIGHT + 40;
      if (s.life <= 0 || out) { this.emit('fizzle', { x: s.x, y: s.y, z: s.z }); return false; }
      return true;
    });
  }

  #impact(s) {
    const w = weapon(s.kind), y = Math.max(.6, s.y);
    if (s.kind === 'hole') { this.holes.push({ x: s.x, y: Math.max(4, y), z: s.z, t: 0 }); this.emit('holeopen', { x: s.x, y, z: s.z }); return; }
    this.explode(s.x, y, s.z, w.radius, s.kind);
    if (s.kind === 'cluster') for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + this.r(), v = 7 + this.r() * 9;
      this.bombs.push({ x: s.x - s.dx, y: y + .5, z: s.z - s.dz, vx: Math.cos(a) * v, vy: 5 + this.r() * 12, vz: Math.sin(a) * v, t: .5 + this.r() * .8, radius: 2.8, meteor: false });
    }
  }

  #bombs(dt) {
    this.bombs = this.bombs.filter(b => {
      b.t -= dt;
      if (!b.meteor) b.vy -= 25 * dt;
      const n = Math.ceil(Math.hypot(b.vx, b.vy, b.vz) * dt / .5) || 1;
      for (let i = 0; i < n; i++) {
        b.x += b.vx * dt / n; b.y += b.vy * dt / n; b.z += b.vz * dt / n;
        if (b.y <= 0 || this.world.solid(b.x, b.y, b.z) || (!b.meteor && b.t <= 0)) {
          this.explode(b.x, Math.max(.6, b.y), b.z, b.radius, b.meteor ? 'meteor' : 'bomblet');
          return false;
        }
      }
      return b.t > -4;
    });
  }

  #showers(dt) {
    this.showers = this.showers.filter(s => {
      s.next -= dt;
      while (s.next <= 0 && s.left > 0) {
        s.next += .17;
        s.left--;
        const a = this.r() * Math.PI * 2, d = Math.sqrt(this.r()) * 10;
        const tx = s.x + Math.cos(a) * d, tz = s.z + Math.sin(a) * d;
        this.bombs.push({ x: tx - 18, y: 70, z: tz - 8, vx: 18, vy: -70, vz: 8, t: 2, radius: weapon('meteor').radius, meteor: true });
        this.emit('meteor', { x: tx, z: tz });
      }
      return s.left > 0;
    });
  }

  #beams(dt) {
    const w = weapon('laser');
    this.beams = this.beams.filter(b => {
      b.t -= dt; b.tick -= dt;
      const m = this.muzzle(), a = this.aim ?? b.to;
      // The beam swings from one side of the target to the other, slicing as it goes.
      const sweep = (1 - 2 * Math.max(0, b.t) / w.duration) * 9;
      const flat = Math.hypot(a.x - m.x, a.z - m.z) || 1;
      let dx = a.x - (a.z - m.z) / flat * sweep - m.x, dy = a.y - m.y, dz = a.z + (a.x - m.x) / flat * sweep - m.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      dx /= d; dy /= d; dz /= d;
      // The beam goes right through buildings and stops only at the ground.
      // Not much further than what is aimed at, or one shot would mow down the whole city.
      const reach = Math.min(70, d + 16);
      const len = dy < -.001 ? Math.min(reach, m.y / -dy) : reach;
      b.from = m;
      b.to = { x: m.x + dx * len, y: m.y + dy * len, z: m.z + dz * len };
      if (b.tick <= 0) {
        b.tick = .03;
        const cells = [];
        for (let t = 1; t <= len; t += 1) {
          const x = m.x + dx * t, y = m.y + dy * t, z = m.z + dz * t;
          const here = this.world.explode(x, y, z, w.radius);
          for (const c of here) cells.push(c);
          for (const car of this.cars) if (car.state === 'drive' && Math.hypot(car.x - x, car.y + 1 - y, car.z - z) < 2) this.#launch(car, m.x, m.y, m.z, 10);
          if (y < 4) for (const tr of this.trees) if (tr.alive && Math.hypot(tr.x - x, tr.z - z) < 1.5) this.#fell(tr, m.x, m.z);
        }
        for (let t = 4; t <= len; t += 4) this.life.blast(m.x + dx * t, m.y + dy * t, m.z + dz * t, 1);
        if (cells.length) this.emit('bricks', { cells, x: cells[0].x, y: cells[0].y, z: cells[0].z, power: 7 });
      }
      return b.t > 0;
    });
  }

  #holes(dt) {
    const w = weapon('hole');
    this.holes = this.holes.filter(h => {
      h.t += dt;
      const r = 3 + (w.radius - 3) * Math.min(1, h.t / w.duration);
      // Pull bricks off from the outside in, a few hundred a second.
      const got = [];
      for (let tries = 0; tries < 900 && got.length < Math.ceil(420 * dt); tries++) {
        const x = Math.floor(h.x + (this.r() * 2 - 1) * r), y = Math.floor(h.y + (this.r() * 2 - 1) * r), z = Math.floor(h.z + (this.r() * 2 - 1) * r);
        if (!this.world.solid(x, y, z) || Math.hypot(x + .5 - h.x, y + .5 - h.y, z + .5 - h.z) > r) continue;
        const c = this.world.remove(this.world.index(x, y, z));
        if (c) got.push(c);
      }
      if (got.length) this.emit('suck', { cells: got, hole: h });
      for (const c of this.cars) if (c.state === 'drive' && Math.hypot(c.x - h.x, c.z - h.z) < r * 2) this.#launch(c, h.x * 2 - c.x, 0, h.z * 2 - c.z, 9);
      for (const t of this.trees) if (t.alive && Math.hypot(t.x - h.x, t.z - h.z) < r) this.#fell(t, h.x, h.z);
      this.life.blast(h.x, h.y, h.z, r);
      if (h.t < w.duration) return true;
      this.emit('holeclose', { x: h.x, y: h.y, z: h.z });
      this.explode(h.x, h.y, h.z, 7, 'mega');
      return false;
    });
  }

  // ---------------------------------------------------------------- falling buildings

  #collapse() {
    if (!this.world.dirty.size) return;
    for (const fall of this.world.collapse()) {
      const [px, py, pz] = fall.pivot;
      // Tiny scraps just become flying bricks.
      if (fall.cells.length < 12) { this.emit('bricks', { cells: fall.cells, x: px, y: py, z: pz, power: 3 }); continue; }
      const cells = fall.cells.map(c => ({ x: c.x + .5 - px, y: c.y + .5 - py, z: c.z + .5 - pz, color: c.color, type: c.type }));
      this.chunks.push({ cells, px, py, pz, lean: fall.lean, dy: 0, vy: -1, angle: 0, spin: 0, t: 0, version: 0 });
      this.emit('collapse', { x: px, y: py, z: pz, size: cells.length });
    }
  }

  /** Where a brick of a falling piece is right now. */
  chunkPoint(ch, c, out = {}) {
    const [a, b] = ch.lean, cos = Math.cos(ch.angle), sin = Math.sin(ch.angle);
    const along = c.x * a + c.z * b, across = -c.x * b + c.z * a;
    const tilted = a || b ? along * cos + c.y * sin : 0;
    out.x = ch.px + (a || b ? tilted * a - across * b : c.x);
    out.z = ch.pz + (a || b ? tilted * b + across * a : c.z);
    out.y = ch.py + ch.dy + (a || b ? c.y * cos - along * sin : c.y);
    return out;
  }

  #chunks(dt) {
    const at = {};
    this.chunks = this.chunks.filter(ch => {
      ch.t += dt;
      ch.vy = Math.max(-22, ch.vy - 13 * dt);
      ch.dy += ch.vy * dt;
      if (ch.lean[0] || ch.lean[1]) { ch.spin += .35 * dt; ch.angle = Math.min(1.35, ch.angle + ch.spin * dt); }
      const burst = [];
      let crushed = 0;
      for (let i = ch.cells.length - 1; i >= 0; i--) {
        const c = ch.cells[i];
        this.chunkPoint(ch, c, at);
        let hit = at.y <= .5 || ch.t > 7;
        if (!hit && this.world.solid(at.x, at.y, at.z)) {
          // It takes a brick of what it lands on with it.
          const gone = this.world.remove(this.world.index(Math.floor(at.x), Math.floor(at.y), Math.floor(at.z)));
          if (gone) burst.push(gone);
          hit = true;
          crushed++;
        }
        if (!hit) continue;
        burst.push({ x: at.x - .5, y: Math.max(0, at.y - .5), z: at.z - .5, color: c.color, type: c.type });
        ch.cells[i] = ch.cells[ch.cells.length - 1];
        ch.cells.pop();
      }
      if (burst.length) {
        ch.version++;
        const mid = burst[burst.length >> 1];
        this.emit('bricks', { cells: burst, x: ch.px, y: Math.max(0, mid.y - 2), z: ch.pz, power: 7 });
        this.emit('rubble', { x: mid.x, y: mid.y, z: mid.z, size: burst.length });
      }
      // What it rests on slows it down.
      if (crushed > 6) ch.vy *= Math.exp(-2 * dt);
      return ch.cells.length > 0;
    });
  }

  // ---------------------------------------------------------------- crates

  #pickups(dt) {
    const p = this.player, reach = p.vehicle ? VEHICLES[p.vehicle.kind].r + 1.5 : 2.2;
    for (const c of this.pickups) {
      if (!c.alive) {
        if ((c.wait -= dt) <= 0) { this.#placePickup(c); c.alive = true; }
        continue;
      }
      if (Math.hypot(c.x - p.x, c.z - p.z) > reach || p.y > 8) continue;
      c.alive = false; c.wait = 10;
      p.ammo[c.id] = Math.min(99, (p.ammo[c.id] ?? 0) + weapon(c.id).ammo);
      p.weapon = c.id;
      this.emit('pickup', { id: c.id, x: c.x, z: c.z });
    }
  }
}
export { CELL };
