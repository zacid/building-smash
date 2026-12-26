// Puts the game on the screen: the two cameras, and a picture for everything in the simulation.
import * as THREE from 'three';
import { PixelScreen } from './pixel.js';
import { Bricks, cut } from './bricks.js';
import { Scenery } from './scenery.js';
import { Effects } from './fx.js';
import * as M from './models.js';
import { SIZE, HEIGHT } from '../world/city.js';
import { VEHICLES } from '../game/sim.js';

const PITCH = .66;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const v3 = new THREE.Vector3();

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
    this.scene.add(new THREE.HemisphereLight(0xdcefff, 0x7a6a55, 1.55));
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2);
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
      const m = v.kind === 'monster' ? M.makeMonster() : v.kind === 'racer' ? M.makeRacer() : M.makeJet();
      m.marker = M.makeMarker();
      this.things.add(m.group, m.marker);
      return [v, m];
    }));
    this.cars = sim.cars.map(c => { const m = M.makeCar(c.kind, c.color); m.group.rotation.order = 'YXZ'; this.things.add(m.group); return m; });
    this.crates = sim.pickups.map(p => { const m = M.makeCrate(p.id); this.things.add(m.group); return m; });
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
    this.bricks.dispose(); this.scenery.dispose(); this.fx.dispose();
    this.things.removeFromParent();
    this.things.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.trees.dispose();
    this.held?.geometry.dispose();
    this.held?.removeFromParent();
    this.held = null;
    this.sim = null;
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
      case 'explosion':
        fx.explosion(e);
        if (e.y < 4) this.scenery.scorch(e.x, e.z, e.r * .9);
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

    const moving = p.moving > 0 && p.ground && !p.vehicle;
    this.player.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(this.time * 14 + i * Math.PI) * .8 : 0; });
    this.player.group.position.set(p.x, p.y, p.z);
    this.player.group.rotation.y = p.yaw;
    this.player.group.visible = !p.vehicle && !fps;
    this.ring.visible = this.player.group.visible && p.ground;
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
    this.bricks.update(sim.chunks);
    this.scenery.update(dt);
    this.fx.update(dt, sim.world);
    this.#cameras(dt, sim);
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
    const p = sim.player, v = p.vehicle, shake = this.fx.shake;
    const jolt = () => (Math.random() - .5) * shake;
    let turn = this.camYawWant - this.camYaw;
    this.camYaw += turn * Math.min(1, dt * 9);
    const k = 1 - Math.exp(-9 * dt);
    this.focus.x += (p.x - this.focus.x) * k;
    this.focus.y += (p.y - this.focus.y) * k;
    this.focus.z += (p.z - this.focus.z) * k;

    this.sun.position.set(this.focus.x - 60, 120, this.focus.z - 25);
    this.sun.target.position.set(this.focus.x, 0, this.focus.z);
    this.screen.material.uniforms.flash.value = this.fx.flash;

    if (this.mode === 'iso') {
      this.scene.fog = null;
      const h = this.zoom * (v ? (v.kind === 'jet' ? 1.45 : 1.2) : 1), w = h * this.width / this.height;
      Object.assign(this.iso, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
      this.iso.updateProjectionMatrix();
      const cos = Math.cos(PITCH);
      const dx = Math.sin(this.camYaw) * cos, dy = -Math.sin(PITCH), dz = Math.cos(this.camYaw) * cos;
      this.iso.position.set(this.focus.x - dx * 220 + jolt(), this.focus.y + 2 - dy * 220 + jolt(), this.focus.z - dz * 220 + jolt());
      this.iso.lookAt(this.iso.position.x + dx, this.iso.position.y + dy, this.iso.position.z + dz);
      this.iso.updateMatrixWorld();
      v3.set(p.x, p.y + 1, p.z).applyMatrix4(this.iso.matrixWorldInverse);
      // Open a hole only when something really is in the way.
      const hidden = [0.3, 1.7, v ? 4 : 1].some(h => sim.world.raycast(p.x, p.y + h, p.z, -dx, -dy, -dz, 90));
      this.cutSize += ((hidden ? (v ? 9 : 6) : 0) - this.cutSize) * Math.min(1, dt * 10);
      cut.value.set(v3.x, v3.y, v3.z, this.cutSize > .3 ? this.cutSize : 0);
    } else {
      this.scene.fog = this.fog;
      cut.value.w = 0;
      const { yaw, pitch } = this.look, cp = Math.cos(pitch);
      const dir = v3.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
      if (v) {
        // Behind the vehicle, swinging round with it.
        const back = v.kind === 'jet' ? 15 : v.kind === 'monster' ? 13 : 9;
        const from = { x: p.x, y: p.y + VEHICLES[v.kind].h + 1.5, z: p.z };
        const hit = sim.world.raycast(from.x, from.y, from.z, -dir.x, -dir.y, -dir.z, back);
        const dist = hit ? Math.max(3, hit.t - .5) : back;
        this.eye.position.set(from.x - dir.x * dist, Math.max(1, from.y - dir.y * dist), from.z - dir.z * dist);
      } else this.eye.position.set(p.x, p.y + 1.85, p.z);
      this.eye.position.x += jolt() * .5; this.eye.position.y += jolt() * .5; this.eye.position.z += jolt() * .5;
      this.eye.lookAt(this.eye.position.x + dir.x, this.eye.position.y + dir.y, this.eye.position.z + dir.z);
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
