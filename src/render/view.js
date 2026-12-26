// Puts the game on the screen: the two cameras, and a picture for everything in the simulation.
import * as THREE from 'three';
import { PixelScreen } from './pixel.js';
import { Bricks, cut, night } from './bricks.js';
import { Lights } from './night.js';
import { HeightMarker, Water } from './helpers.js';
import { Scenery } from './scenery.js';
import { Effects } from './fx.js';
import * as M from './models.js';
import * as C from './critters.js';
import { SIZE, HEIGHT } from '../world/city.js';
import { VEHICLES, Sim, flies } from '../game/sim.js';

const PITCH = .66;
// Day and night: sky, the light from all round, and the sun (or moon).
const DAY = { sky: new THREE.Color(0x8fd0ff), top: new THREE.Color(0xdcefff), floor: new THREE.Color(0x7d6b56), hemi: 1.6, sun: new THREE.Color(0xfff0d0), power: 2.3 };
const DARK = { sky: new THREE.Color(0x0b1232), top: new THREE.Color(0x8096e0), floor: new THREE.Color(0x2a2844), hemi: .85, sun: new THREE.Color(0x9fb4ff), power: .75 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const v3 = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
const SUN = new THREE.Vector3(-60, 120, -25);
const SUN_RIGHT = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), SUN_UP = SUN.clone().normalize().cross(SUN_RIGHT);
/** Nudges a point onto a grid of the given step across and up. */
function snap(point, across, upward, stepX, stepY) {
  const a = point.dot(across), b = point.dot(upward);
  return point.addScaledVector(across, Math.round(a / stepX) * stepX - a).addScaledVector(upward, Math.round(b / stepY) * stepY - b);
}

export class View {
  constructor(canvas, name) {
    this.name = name;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.screen = new PixelScreen(this.renderer);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8fd0ff);
    this.fog = new THREE.Fog(0x8fd0ff, 70, 240);
    this.hemi = new THREE.HemisphereLight(0xdcefff, 0x7d6b56, 1.6);
    this.scene.add(this.hemi);
    this.night = false;
    this.dusk = 0;
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -.0004;
    this.sun.shadow.normalBias = .5;
    Object.assign(this.sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 });
    this.scene.add(this.sun, this.sun.target);

    this.iso = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
    this.eye = new THREE.PerspectiveCamera(75, 1, .2, 500);
    this.scene.add(this.eye);
    this.mode = 'iso';
    this.camYaw = Math.PI / 4;
    this.camYawWant = this.camYaw;
    this.zoom = 38;
    this.look = { yaw: Math.PI / 2, pitch: 0 };
    this.focus = new THREE.Vector3();
    this.time = 0;
    this.cutSize = 0;
    this.resize();
  }

  get camera() { return this.mode === 'iso' ? this.iso : this.eye; }

  /** A slow computer: give up a little of the picture, one step at a time, to keep the movement smooth. */
  easeOff() {
    this.level = Math.min(4, (this.level ?? 0) + 1);
    if (this.level === this.eased) return;
    this.eased = this.level;
    if (this.level === 1) {
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    } else if (this.level === 2) this.fx.detail = .4;
    else if (this.level === 3) { this.screen.rows = 360; this.resize(); }
    else if (this.level === 4) this.sun.castShadow = false;
  }

  resize() {
    this.width = window.innerWidth; this.height = window.innerHeight;
    this.screen.resize(this.width, this.height);
    this.eye.aspect = this.width / this.height;
    this.eye.updateProjectionMatrix();
  }

  /** Throws away the old city's pictures and builds the new one. */
  load(sim) {
    this.unload();
    this.sim = sim;
    this.bricks = new Bricks(this.scene, sim.world);
    this.scenery = new Scenery(this.scene, sim.blocks, this.name);
    this.fx = new Effects(this.scene);
    if (this.level >= 2) this.fx.detail = .4;
    this.things = new THREE.Group();
    this.scene.add(this.things);
    this.trees = M.makeTrees(sim.trees);
    this.treeIndex = new Map(sim.trees.map((t, i) => [t, i]));
    this.things.add(this.trees);
    this.player = M.makePlayer();
    this.ghost = this.#ghost(this.player.group);
    this.things.add(this.player.group);
    // A bright ring so the small green hero is easy to find.
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.85, 1.2, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.things.add(this.ring);
    this.vehicles = new Map(sim.vehicles.map(v => {
      const m = { monster: M.makeMonster, racer: M.makeRacer, jet: M.makeJet, dino: M.makeDino, bike: C.makeBike, heli: M.makeHeli, fire: M.makeFireEngine }[v.kind]();
      m.marker = M.makeMarker();
      this.things.add(m.group, m.marker);
      return [v, m];
    }));
    this.cars = sim.cars.map(c => { const m = c.kind === 'cycle' ? C.makeCycle(c.color) : M.makeCar(c.kind, c.color); m.group.rotation.order = 'YXZ'; this.things.add(m.group); return m; });
    this.crates = sim.pickups.map(p => { const m = M.makeCrate(p.id); this.things.add(m.group); return m; });
    this.animals = [];
    this.#meet(sim);
    this.train = [0, 1, 2, 3].map(i => { const m = C.makeTrainCar(i); m.rotation.order = 'YXZ'; this.things.add(m); return m; });
    this.bigWheel = C.makeBigWheel();
    this.things.add(this.bigWheel.group);
    this.lights = new Lights(this.scene);
    this.heights = new HeightMarker(this.things);
    this.water = new Water(this.things);
    this.rocket = 1;
    this.shots = new Map();
    this.beamPool = [];
    this.holePool = [];
    this.weapon = null;
    this.focus.set(sim.player.x, 0, sim.player.z);
    this.look.yaw = sim.player.yaw;
    this.look.pitch = 0;
  }

  unload() {
    if (!this.sim) return;
    this.bricks.dispose(); this.scenery.dispose(); this.fx.dispose(); this.lights.dispose();
    this.things.removeFromParent();
    this.things.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.trees.dispose();
    this.held?.geometry.dispose();
    this.held?.removeFromParent();
    this.held = null;
    this.sim = null;
  }

  /** Pictures for the animals and boats; a rebuild brings a fresh set. */
  #meet(sim) {
    for (const m of this.animals) { m.removeFromParent(); m.traverse(o => o.geometry?.dispose()); }
    this.animals = sim.life.animals.map(a => { const m = C.makeAnimal(a.kind); this.things.add(m); return m; });
  }

  #life(sim) {
    sim.life.animals.forEach((a, i) => {
      const m = this.animals[i], walking = a.y === 0 && a.kind !== 'boat';
      m.position.set(a.x, a.y + (walking ? Math.abs(Math.sin(this.time * 7 + i)) * .14 : a.kind === 'boat' ? Math.sin(this.time * 2 + i) * .1 : 0), a.z);
      m.rotation.set(a.y > 0 ? Math.sin(a.y * .8) * .3 : 0, a.yaw, walking ? Math.sin(this.time * 7 + i) * .05 : 0);
    });
    sim.life.train.cars.forEach((c, i) => {
      const m = this.train[i];
      m.visible = c.state !== 'gone';
      m.position.set(c.x, c.y, c.z);
      m.rotation.set(c.pitch, c.yaw, c.roll);
    });
    const w = sim.life.wheel, big = this.bigWheel;
    big.group.position.set(w.x, 0, w.z);
    big.tip.rotation.x = w.fall;
    big.turn.position.y = w.y;
    big.turn.rotation.z = w.spin;
    for (const s of big.seats) s.rotation.z = -w.spin; // seats hang level
  }

  /** A flat green copy of the player that shows through walls. */
  #ghost(model) {
    const material = new THREE.MeshBasicMaterial({ color: M.LIME, transparent: true, opacity: .55, depthFunc: THREE.GreaterDepth, depthWrite: false });
    const meshes = [];
    model.traverse(o => { if (o.isMesh) meshes.push(o); });
    return meshes.map(m => { const g = new THREE.Mesh(m.geometry, material); g.renderOrder = 2; m.add(g); return g; });
  }

  // ---------------------------------------------------------------- events

  handle(e) {
    const fx = this.fx;
    switch (e.type) {
      case 'bricks': fx.bricks(e); break;
      case 'suck': this.#suck(e); break;
      case 'rebuild':
        this.bricks.rebuild(e.bricks, e.seconds);
        this.scenery.repair();
        this.lights.repair();
        fx.debris.clear(); fx.smoke.clear();
        this.sim.trees.forEach((t, i) => this.trees.setMatrixAt(i, M.treeMatrix(t, i)));
        this.#meet(this.sim);
        this.trees.instanceMatrix.needsUpdate = true;
        break;
      case 'rebuilt':
        for (let i = 0; i < 140; i++) fx.fire.add({ x: this.focus.x + (Math.random() - .5) * 50, y: 4 + Math.random() * 26, z: this.focus.z + (Math.random() - .5) * 50, vx: 0, vy: 2 + Math.random() * 4, vz: 0, asleep: false, size: .5, life: .6 + Math.random() }, [0xffffff, 0xa6ff2e, 0xffe14a][i % 3]);
        break;
      case 'grab': case 'drop': fx.puff(e.x, e.y + 1, e.z, { n: 4, spread: .8, size: .6, life: .4, colors: [0xffffff, 0xffe14a] }); break;
      case 'derail': fx.flames(e.x, e.y + 2, e.z, 30, 9, 1.4, .6); fx.shake = Math.min(2.2, fx.shake + .8); break;
      case 'wheel': fx.flames(e.x, e.y, e.z, 60, 14, 1, .8); fx.shake = Math.min(2.2, fx.shake + 1); break;
      case 'animal': fx.puff(e.x, e.y + .4, e.z, { n: 5, spread: .8, size: .7, life: .5 }); break;
      case 'step': fx.puff(e.x, .3, e.z, { n: 4, spread: 1.6, speed: 3, size: .8, life: .6 }); fx.shake = Math.min(2.2, fx.shake + .45); break;
      case 'roar': this.roar = 1; fx.shake = Math.min(2.2, fx.shake + .9); break;
      case 'explosion':
        fx.explosion(e);
        if (e.y < 7) this.lights.knock(e.x, e.z, e.r);
        if (e.y < 4 && e.kind !== 'stomp') this.scenery.scorch(e.x, e.z, e.r * .9);
        break;
      case 'collapse':
        fx.puff(e.x, 1, e.z, { n: 30, spread: 6, speed: 7, size: 3, grow: 2.5, life: 2.4 });
        fx.shake = Math.min(2.2, fx.shake + .8);
        break;
      case 'rubble':
        if (Math.random() < .25) fx.puff(e.x, e.y, e.z, { n: 3, spread: 3, speed: 4, size: 2.4, grow: 2, life: 1.8 });
        fx.shake = Math.min(1.4, fx.shake + .02);
        break;
      case 'crunch': fx.puff(e.x, e.y + 1, e.z, { n: 2, spread: 1.5, size: 1.6, life: .8 }); fx.shake = Math.min(1, fx.shake + .08); break;
      case 'tree': {
        const i = this.treeIndex.get(e.tree);
        this.trees.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
        this.trees.instanceMatrix.needsUpdate = true;
        const cells = Array.from({ length: 16 }, (_, k) => ({ x: e.x - .5 + Math.random() - .5, y: k < 3 ? k * .7 : 1.8 + Math.random() * 2, z: e.z - .5 + Math.random() - .5, color: k < 3 ? 0x7a4a26 : k % 2 ? 0x2f9e44 : 0x6fd45c }));
        fx.bricks({ cells, x: e.fx, y: 0, z: e.fz, power: 7 });
        break;
      }
      case 'fire': {
        fx.flames(e.x, e.y, e.z, 5, 2, .6, .2);
        fx.puff(e.x - e.dx, e.y, e.z - e.dz, { n: 3, spread: .2, size: .5, life: .5, colors: [0xdddddd] });
        break;
      }
      case 'splash': case 'land':
        if (e.type === 'splash' || e.wet) fx.puff(e.x, .4, e.z, { n: 6, spread: .5, speed: 3, up: 3, size: .5, grow: 0, life: .5, colors: [0xffffff, 0x9fd8ff] });
        else fx.puff(e.x, e.y + .2, e.z, { n: 5, spread: .6, size: .6, life: .5 });
        break;
      case 'pickup': fx.flames(e.x, 2, e.z, 24, 8, .7, .7); break;
      case 'star':
        for (let i = 0; i < 160; i++) fx.fire.add({ x: this.focus.x + (Math.random() - .5) * 40, y: 18 + Math.random() * 14, z: this.focus.z + (Math.random() - .5) * 40, vx: (Math.random() - .5) * 6, vy: Math.random() * 6, vz: (Math.random() - .5) * 6, g: -9, asleep: false, size: .6, life: 2 + Math.random() }, [0x3cff62, 0xffe14a, 0xff5ab0, 0x4ad8ff][i % 4]);
        break;
      case 'holeclose': fx.flames(e.x, e.y, e.z, 60, 20, 2, .6); fx.flash = .5; break;
      case 'fizzle': fx.puff(e.x, e.y, e.z, { n: 3, size: .7, life: .4 }); break;
    }
  }

  #suck({ cells, hole }) {
    for (let i = 0; i < cells.length; i += 2) {
      const c = cells[i], dx = hole.x - c.x, dy = hole.y - c.y, dz = hole.z - c.z;
      // fly in along a swirl, arriving as they vanish
      this.fx.debris.add({ x: c.x + .5, y: c.y + .5, z: c.z + .5, vx: dx * 1.6 - dz * 1.2, vy: dy * 1.6, vz: dz * 1.6 + dx * 1.2, drag: .3, asleep: false, size: .7, life: .65, wx: 8, wy: 8 }, c.color);
    }
  }

  // ---------------------------------------------------------------- each frame

  update(dt, sim, controls) {
    this.time += dt;
    const p = sim.player, fps = this.mode === 'fps';
    this.roar = Math.max(0, (this.roar ?? 0) - dt);
    const riding = p.vehicle?.kind === 'dino' || p.vehicle?.kind === 'bike';

    const moving = p.moving > 0 && p.ground && !p.vehicle;
    this.player.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(this.time * 14 + i * Math.PI) * .8 : 0; });
    this.player.group.position.set(p.x, p.y, p.z);
    this.player.group.rotation.y = p.yaw;
    this.player.group.visible = riding || (!p.vehicle && !fps);
    // On the dinosaur's back, sitting down.
    if (riding) {
      const dino = p.vehicle.kind === 'dino';
      this.player.group.position.set(p.x - Math.sin(p.yaw) * .4, p.y + (dino ? 6.45 : .8), p.z - Math.cos(p.yaw) * .4);
      this.player.legs.forEach((l, i) => { l.rotation.x = dino ? -1.4 : -.8 + Math.sin(this.time * p.vehicle.speed * .5 + i * Math.PI) * .5; });
    }
    this.ring.visible = this.player.group.visible && p.ground && !p.vehicle;
    this.ring.position.set(p.x, p.y + .08, p.z);
    if (this.weapon !== p.weapon) {
      this.weapon = p.weapon;
      for (const old of this.player.hand.children) old.geometry.dispose();
      this.player.hand.clear();
      this.player.hand.add(M.makeLauncher(p.weapon));
      this.held?.geometry.dispose();
      this.held?.removeFromParent();
      this.held = M.makeLauncher(p.weapon);
      this.held.traverse(o => { o.castShadow = false; });
      this.eye.add(this.held);
    }
    this.kick = Math.max(0, (this.kick ?? 0) - dt * 4);
    this.held.visible = fps && !p.vehicle;
    this.held.scale.setScalar(.34);
    this.held.position.set(.48, -.4 + Math.sin(this.time * 9) * .008 * (moving ? 2 : .3), -1.15 + this.kick * .2);
    this.held.rotation.set(this.kick * .2, Math.PI, 0);

    for (const [v, m] of this.vehicles) {
      m.group.position.set(v.x, v.y, v.z);
      m.group.rotation.set(0, v.yaw, 0);
      const driven = p.vehicle === v;
      for (const w of m.wheels) w.rotation.x += v.speed * dt / m.radius;
      if (m.rotor) {
        const going = driven || v.y > 0;
        this.spin = (this.spin ?? 0) + dt * (going ? 22 : 0);
        m.rotor.rotation.y = this.spin;
        m.tail.rotation.x = this.spin * 1.4;
        // Lean into the way it is flying.
        m.group.rotation.order = 'YXZ';
        if (v.y > 0) m.group.rotation.set(v.speed * .009, v.yaw, (driven ? controls?.steer ?? 0 : 0) * .18);
        // The magnet hangs below, and reaches down to whatever it is holding.
        const load = driven || v.y > 0 ? sim.carried?.obj : null;
        const drop = load ? Math.max(.6, v.y - load.y - 2) : Math.min(1.2, v.y);
        m.cable.scale.y = drop + .1;
        m.magnet.position.set(0, .8 - drop, .2);
      }
      if (m.turret) {
        const aim = driven && sim.spray?.aim;
        m.turret.rotation.y = aim ? Math.atan2(aim.x - v.x, aim.z - v.z) - v.yaw : 0;
        m.lamps.forEach((l, i) => { l.visible = !driven || (Math.floor(this.time * 6) + i) % 2 === 0; });
      }
      if (m.jaw) {
        const walk = Math.abs(v.speed) > .5 && v.y <= 0;
        m.legs.forEach((l, i) => { l.rotation.x = v.y > 0 ? -.5 : walk ? Math.sin(v.stride / 4 * Math.PI + i * Math.PI) * .55 : 0; });
        m.jaw.rotation.x = driven && this.roar > 0 ? Math.sin(Math.min(1, this.roar) * Math.PI) * .7 : .04 + Math.max(0, Math.sin(this.time * 1.5)) * .08;
      }
      if (m.flame) {
        m.flame.visible = driven || v.y > 0;
        m.flame.scale.set(1, 1, .5 + Math.abs(v.speed) / 25 + Math.random() * .25);
        if (v.y > 0) m.group.rotation.z = (driven ? (controls?.steer ?? 0) : 0) * .28;
        m.group.rotation.order = 'YXZ';
      }
      m.marker.visible = !p.vehicle && !(fps && Math.hypot(v.x - p.x, v.z - p.z) < 16);
      m.marker.position.set(v.x, v.y + VEHICLES[v.kind].h + 2 + Math.sin(this.time * 4) * .35, v.z);
      m.marker.rotation.y = this.time * 2;
    }
    sim.cars.forEach((c, i) => {
      const m = this.cars[i];
      m.group.visible = c.state !== 'gone';
      m.group.position.set(c.x, c.y, c.z);
      m.group.rotation.set(c.pitch, c.yaw, c.roll);
      if (c.state === 'drive') for (const w of m.wheels) w.rotation.x += c.speed * dt / m.radius;
      else if (c.state === 'flying' && Math.random() < dt * 30) this.fx.flames(c.x, c.y + 1, c.z, 1, 1, .9);
    });
    sim.pickups.forEach((c, i) => {
      const m = this.crates[i];
      m.group.visible = c.alive;
      m.group.position.set(c.x, 0, c.z);
      m.crate.position.y = 1 + Math.sin(this.time * 3 + i) * .2;
      m.crate.rotation.y = this.time * .8;
      m.item.rotation.y = -this.time * 2;
      m.item.position.y = 2.8 + Math.sin(this.time * 3 + i) * .2;
    });
    this.#projectiles(dt, sim);
    const craft = p.vehicle && flies(p.vehicle.kind) ? p.vehicle : null;
    this.heights.update(this.time, craft, craft ? sim.surface(craft.x, craft.z, craft.y) : 0, sim.grabbable());
    this.water.update(this.time, sim.spray, Sim.arc);
    if (sim.spray && Math.random() < dt * 30) this.fx.puff(sim.spray.hit.x, sim.spray.hit.y, sim.spray.hit.z, { n: 3, spread: .8, speed: 5, up: 4, size: .7, grow: 0, life: .5, colors: [0xffffff, 0x9fd8ff, 0x3fa8ff] });
    this.#daylight(dt, sim);
    this.#life(sim);
    this.bricks.update(sim.chunks, dt);
    this.scenery.update(dt);
    this.fx.update(dt, sim.world);
    this.#cameras(dt, sim);
  }

  /** Eases between day and night, and lets off fireworks after dark. */
  #daylight(dt, sim) {
    const want = this.night ? 1 : 0;
    this.dusk += Math.max(-dt * 1.4, Math.min(dt * 1.4, want - this.dusk));
    const t = this.dusk;
    this.scene.background.lerpColors(DAY.sky, DARK.sky, t);
    this.fog.color.copy(this.scene.background);
    this.hemi.color.lerpColors(DAY.top, DARK.top, t);
    this.hemi.groundColor.lerpColors(DAY.floor, DARK.floor, t);
    this.hemi.intensity = DAY.hemi + (DARK.hemi - DAY.hemi) * t;
    this.sun.color.lerpColors(DAY.sun, DARK.sun, t);
    this.sun.intensity = DAY.power + (DARK.power - DAY.power) * t;
    night.value = t;
    this.scenery.night.value = t;
    const movers = sim.cars.filter(c => c.state === 'drive' && c.kind !== 'cycle');
    for (const v of sim.vehicles) if (v === sim.player.vehicle && !flies(v.kind) && v.kind !== 'dino') movers.unshift(v);
    this.lights.update(t, movers);
    if (t > .8 && (this.rocket -= dt) <= 0) {
      this.rocket = .8 + Math.random() * 1.6;
      const at = () => (Math.random() - .5) * 46;
      this.fx.firework(this.focus.x + at(), 20 + Math.random() * 14, this.focus.z + at());
      this.onFirework?.();
    }
  }

  #projectiles(dt, sim) {
    const live = new Set();
    const show = (obj, make) => {
      live.add(obj);
      let m = this.shots.get(obj);
      if (!m) { m = make(); this.shots.set(obj, m); this.things.add(m); }
      m.position.set(obj.x, obj.y, obj.z);
      return m;
    };
    for (const s of sim.shots) {
      const m = show(s, () => {
        const g = M.makeLauncher(s.kind === 'hole' ? 'hole' : s.kind);
        g.scale.setScalar(s.kind === 'mega' ? 1.6 : 1);
        return g;
      });
      m.lookAt(s.x + s.dx, s.y + s.dy, s.z + s.dz);
      this.fx.flames(s.x - s.dx * 1.2, s.y - s.dy * 1.2, s.z - s.dz * 1.2, 1, .5, .7, .18);
      this.fx.puff(s.x - s.dx * 2, s.y - s.dy * 2, s.z - s.dz * 2, { n: 1, spread: .15, speed: .4, up: .3, size: .5, grow: 1.4, life: .7, colors: [0xffffff, 0xd8d8d8] });
    }
    for (const b of sim.bombs) {
      show(b, () => M.shape(b.meteor ? [[1.6, 1.6, 1.6, 0x6a3a22], [1.1, 1.9, 1.1, 0x8a4a2a]] : [[.55, .55, .55, M.BLACK], [.2, .2, .2, 0xff5a3a, 0, .36, 0]])).rotation.x = this.time * 7;
      if (b.meteor) this.fx.flames(b.x, b.y, b.z, 3, 2, 1.8, .4);
    }
    for (const [obj, m] of this.shots) if (!live.has(obj)) { m.removeFromParent(); m.geometry.dispose(); this.shots.delete(obj); }

    while (this.beamPool.length < sim.beams.length) {
      const g = new THREE.Group();
      for (const [r, c, o] of [[.22, 0xffffff, 1], [.75, 0xff2a7a, .5]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })));
      this.things.add(g);
      this.beamPool.push(g);
    }
    this.beamPool.forEach((g, i) => {
      const b = sim.beams[i];
      g.visible = !!b;
      if (!b) return;
      g.position.set(b.from.x, b.from.y, b.from.z);
      g.lookAt(b.to.x, b.to.y, b.to.z);
      const w = 1 + Math.sin(this.time * 60) * .2;
      g.scale.set(w, w, Math.hypot(b.to.x - b.from.x, b.to.y - b.from.y, b.to.z - b.from.z));
      this.fx.flames(b.to.x, Math.max(.5, b.to.y), b.to.z, 2, 6, .8, .3);
    });

    while (this.holePool.length < sim.holes.length) {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x06000f }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, .3, 6, 20), new THREE.MeshBasicMaterial({ color: 0xc070ff }));
      const g = new THREE.Group();
      g.add(core, ring);
      this.things.add(g);
      this.holePool.push(g);
    }
    this.holePool.forEach((g, i) => {
      const h = sim.holes[i];
      g.visible = !!h;
      if (!h) return;
      g.position.set(h.x, h.y, h.z);
      g.scale.setScalar(1 + Math.min(2, h.t) * .8 + Math.sin(this.time * 20) * .12);
      g.children[1].rotation.set(1.2 + Math.sin(this.time * 2) * .3, this.time * 5, 0);
    });
  }

  #cameras(dt, sim) {
    const p = sim.player, v = p.vehicle;
    // A soft, short wobble that follows a smooth curve. Small knocks hardly register; only big blasts are felt.
    const strength = Math.min(1, this.fx.shake / 2.2) ** 1.5 * .45;
    const swayX = (Math.sin(this.time * 34) + Math.sin(this.time * 19 + 2) * .5) / 1.5 * strength;
    const swayY = (Math.sin(this.time * 27 + 1) + Math.sin(this.time * 43) * .4) / 1.4 * strength;
    let turn = this.camYawWant - this.camYaw;
    this.camYaw += turn * Math.min(1, dt * 9);
    const k = 1 - Math.exp(-9 * dt);
    this.focus.x += (p.x - this.focus.x) * k;
    // An aircraft must be seen to climb, so the view follows it only part of the way up.
    const air = v && flies(v.kind);
    this.focus.y += ((air ? p.y * .5 : p.y) - this.focus.y) * k;
    this.focus.z += (p.z - this.focus.z) * k;

    // The sun travels with the view in whole shadow pixels, so shadow edges do not crawl.
    this.sun.target.position.copy(snap(v3.set(this.focus.x, 0, this.focus.z), SUN_RIGHT, SUN_UP, 140 / 2048, 140 / 2048));
    this.sun.position.copy(this.sun.target.position).add(SUN);
    this.screen.material.uniforms.flash.value = this.fx.flash;

    if (this.mode === 'iso') {
      this.scene.fog = null;
      const h = this.zoom * (v ? (air ? 1.45 + p.y / 220 : v.kind === 'dino' ? 1.35 : v.kind === 'bike' ? 1.05 : 1.2) : 1), w = h * this.width / this.height;
      Object.assign(this.iso, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
      this.iso.updateProjectionMatrix();
      const cos = Math.cos(PITCH);
      const dx = Math.sin(this.camYaw) * cos, dy = -Math.sin(PITCH), dz = Math.cos(this.camYaw) * cos;
      this.iso.position.set(this.focus.x - dx * 220, this.focus.y + 2 - dy * 220 + swayY, this.focus.z - dz * 220);
      // sideways as seen on the screen
      this.iso.position.x -= Math.cos(this.camYaw) * swayX;
      this.iso.position.z += Math.sin(this.camYaw) * swayX;
      this.iso.lookAt(this.iso.position.x + dx, this.iso.position.y + dy, this.iso.position.z + dz);
      this.iso.updateMatrixWorld();
      // Move in whole art pixels, so edges stay put as the camera follows.
      const art = this.screen.target;
      snap(this.iso.position, right.setFromMatrixColumn(this.iso.matrixWorld, 0), up.setFromMatrixColumn(this.iso.matrixWorld, 1), w / art.width, h / art.height);
      this.iso.updateMatrixWorld();
      v3.set(p.x, p.y + 1, p.z).applyMatrix4(this.iso.matrixWorldInverse);
      // Open a hole only when something really is in the way.
      const hidden = [0.3, 1.7, v ? 4 : 1].some(h => sim.world.raycast(p.x, p.y + h, p.z, -dx, -dy, -dz, 90));
      this.cutSize += ((hidden ? (v ? 9 : 6) : 0) - this.cutSize) * Math.min(1, dt * 10);
      cut.value.set(v3.x, v3.y, v3.z, this.cutSize > .3 ? this.cutSize : 0);
      // The silhouette only when behind something, or it paints over the hero in plain sight.
      for (const g of this.ghost) g.visible = hidden && !v;
    } else {
      this.scene.fog = this.fog;
      for (const g of this.ghost) g.visible = false;
      cut.value.w = 0;
      const { yaw, pitch } = this.look, cp = Math.cos(pitch);
      const dir = v3.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
      if (v) {
        // Behind the vehicle, swinging round with it.
        const back = v.kind === 'jet' ? 15 : v.kind === 'heli' ? 14 : v.kind === 'fire' ? 13 : v.kind === 'dino' ? 19 : v.kind === 'monster' ? 13 : v.kind === 'bike' ? 7 : 9;
        const from = { x: p.x, y: p.y + VEHICLES[v.kind].h + (v.kind === 'dino' ? 4 : 1.5), z: p.z };
        const hit = sim.world.raycast(from.x, from.y, from.z, -dir.x, -dir.y, -dir.z, back);
        const dist = hit ? Math.max(3, hit.t - .5) : back;
        this.eye.position.set(from.x - dir.x * dist, Math.max(1, from.y - dir.y * dist), from.z - dir.z * dist);
      } else this.eye.position.set(p.x, p.y + 1.85, p.z);
      this.eye.lookAt(this.eye.position.x + dir.x, this.eye.position.y + dir.y, this.eye.position.z + dir.z);
      // nudge the picture, not the place, so nearby walls do not jump about
      this.eye.rotateX(swayY * .018);
      this.eye.rotateY(swayX * .018);
      this.eye.updateMatrixWorld();
    }
  }

  toggle() {
    this.mode = this.mode === 'iso' ? 'fps' : 'iso';
    if (this.mode === 'fps') {
      this.look.yaw = this.sim.player.yaw;
      this.look.pitch = this.sim.player.vehicle ? -.25 : .08;
    }
    return this.mode;
  }

  /** The point in the world under the mouse (iso) or in the middle of the screen (first person). */
  aim(mouseX, mouseY) {
    const sim = this.sim, cam = this.camera;
    const ndc = this.mode === 'iso' ? [mouseX / this.width * 2 - 1, -(mouseY / this.height) * 2 + 1] : [0, 0];
    const o = new THREE.Vector3(ndc[0], ndc[1], -1).unproject(cam);
    const d = new THREE.Vector3(ndc[0], ndc[1], 1).unproject(cam).sub(o).normalize();
    let skip = 0;
    if (this.mode === 'iso') {
      // Aim through whatever the see-through circle has opened up.
      v3.copy(o).applyMatrix4(cam.matrixWorldInverse);
      if (Math.hypot(v3.x - cut.value.x, v3.y - cut.value.y) < cut.value.w) skip = Math.max(0, v3.z - cut.value.z - 2.5);
      // Start no higher than the city, which also keeps the ray test short.
      if (d.y < 0) skip = Math.max(skip, (o.y - (HEIGHT + 30)) / -d.y);
    } else if (sim.player.vehicle) skip = o.distanceTo(v3.set(sim.player.x, sim.player.y + 2, sim.player.z)) * .8;
    o.addScaledVector(d, skip);

    let best = 220;
    const brick = sim.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, best);
    if (brick) best = brick.t;
    if (d.y < -1e-4) best = Math.min(best, o.y / -d.y);
    const sphere = (x, y, z, r) => {
      v3.set(x - o.x, y - o.y, z - o.z);
      const along = v3.dot(d);
      if (along > 0 && along < best && v3.lengthSq() - along * along < r * r) best = along;
    };
    for (const c of sim.cars) if (c.state === 'drive') sphere(c.x, c.y + 1, c.z, 1.8);
    for (const t of sim.trees) if (t.alive) sphere(t.x, 2.5 * t.s, t.z, 1.2 * t.s);
    best += .2;
    return { x: clamp(o.x + d.x * best, -60, SIZE + 60), y: clamp(o.y + d.y * best, 0, HEIGHT + 30), z: clamp(o.z + d.z * best, -60, SIZE + 60) };
  }

  render() { this.screen.render(this.scene, this.camera); }
}
