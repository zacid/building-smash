// Flying bricks, smoke, fire, flashes and shake.
import * as THREE from 'three';

const DEBRIS = 4500, SMOKE = 1800, FIRE = 1800;
const BURST = 500; // most new flying bricks in one frame
const dummy = new THREE.Object3D(), color = new THREE.Color();
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

/** A fixed set of little things; the oldest is reused when all are busy. */
class Pool {
  constructor(scene, count, geometry, material, shadows) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.count = 0; // grows with use
    this.items = Array.from({ length: count }, () => ({ life: 0 }));
    this.next = 0;
    this.live = 0;
    scene.add(this.mesh);
  }
  add(props, hex) {
    const i = this.next;
    this.next = (i + 1) % this.items.length;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    const it = Object.assign(this.items[i], { g: 0, drag: 0, rx: 0, ry: 0, wx: 0, wy: 0, bounce: false, grow: 0, age: 0 }, props);
    this.mesh.setColorAt(i, color.setHex(hex));
    this.mesh.instanceColor.needsUpdate = true;
    return it;
  }
  update(dt, world) {
    let live = 0, changed = false;
    this.items.forEach((p, i) => {
      if (p.life <= 0) return;
      changed = true;
      p.age += dt;
      p.life -= dt;
      if (p.life <= 0) { dummy.scale.setScalar(0); dummy.updateMatrix(); this.mesh.setMatrixAt(i, dummy.matrix); return; }
      live++;
      if (!p.asleep) {
        p.vy += p.g * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        let x = p.x + p.vx * dt, y = p.y + p.vy * dt, z = p.z + p.vz * dt;
        if (p.bounce) {
          if (world?.solid(x, y, z) && !world.solid(p.x, p.y, p.z)) { p.vx *= -.35; p.vz *= -.35; p.vy *= .3; x = p.x; y = p.y; z = p.z; }
          const floor = p.size * .5;
          if (y < floor) {
            y = floor;
            p.vy = Math.abs(p.vy) * .32; p.vx *= .6; p.vz *= .6; p.wx *= .5; p.wy *= .5;
            if (p.vy < 1.2 && Math.abs(p.vx) + Math.abs(p.vz) < .6) p.asleep = true;
          }
        }
        p.x = x; p.y = y; p.z = z;
        p.rx += p.wx * dt; p.ry += p.wy * dt;
      }
      const s = Math.max(0, (p.size + p.grow * p.age) * Math.min(1, p.life * (p.bounce ? .8 : 2.2)));
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    });
    this.live = live;
    if (changed) {
      const m = this.mesh.instanceMatrix;
      m.clearUpdateRanges();
      m.addUpdateRange(0, this.mesh.count * 16);
      m.needsUpdate = true;
    }
    if (!live) this.mesh.count = this.next = 0;
  }
  clear() {
    for (const p of this.items) p.life = 0;
    this.mesh.count = this.next = 0;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.debris = new Pool(scene, DEBRIS, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), true);
    this.smoke = new Pool(scene, SMOKE, new THREE.IcosahedronGeometry(.5, 0), new THREE.MeshLambertMaterial({ flatShading: true, alphaHash: true, opacity: .72 }), false);
    this.fire = new Pool(scene, FIRE, new THREE.IcosahedronGeometry(.5, 0), new THREE.MeshBasicMaterial(), false);
    this.rings = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 24).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      m.visible = false;
      scene.add(m);
      return { mesh: m, t: 1, r: 1 };
    });
    this.nextRing = 0;
    this.light = new THREE.PointLight(0xffb050, 0, 60, 1.6);
    scene.add(this.light);
    this.shake = 0;
    this.flash = 0;
    this.detail = 1; // turned down on a slow computer
    this.budget = BURST;
  }

  bricks({ cells, x, y, z, power }) {
    const want = Math.min(cells.length, 220, Math.ceil(this.budget));
    if (want <= 0) return;
    this.budget -= want;
    const step = cells.length / want;
    for (let k = 0; k < cells.length; k += step) {
      const c = cells[Math.floor(k)];
      const dx = c.x + .5 - x, dy = c.y + .5 - y, dz = c.z + .5 - z, d = Math.hypot(dx, dy, dz) || 1;
      const v = power * rand(.4, 1.3);
      this.debris.add({
        x: c.x + .5, y: c.y + .5, z: c.z + .5, vx: dx / d * v + rand(-2, 2), vy: dy / d * v + rand(2, 9), vz: dz / d * v + rand(-2, 2),
        g: -26, bounce: true, asleep: false, life: rand(5, 11), size: Math.random() < .25 ? .95 : rand(.4, .75), wx: rand(-7, 7), wy: rand(-7, 7),
      }, c.color);
    }
  }

  puff(x, y, z, { n = 1, spread = 1, speed = 2, up = 1, size = 1.5, grow = 1, life = 1, colors = [0x9a948c, 0xb8b2a8, 0x7d7872], pool = this.smoke } = {}) {
    // smoke looks better as many small puffs than as a few big ones
    if (pool === this.smoke) { n = Math.ceil(n * 1.6); size *= .62; grow *= .55; }
    for (let i = 0; i < n; i++) pool.add({
      x: x + rand(-spread, spread), y: Math.max(.2, y + rand(-spread, spread) * .6), z: z + rand(-spread, spread),
      vx: rand(-speed, speed), vy: rand(-speed * .3, speed) + up, vz: rand(-speed, speed), drag: 1.6, asleep: false,
      size: size * rand(.6, 1.4), grow, life: life * rand(.6, 1.3), ry: rand(0, 6), wy: rand(-1, 1),
    }, pick(colors));
  }

  flames(x, y, z, n, speed, size, life = .45) {
    this.puff(x, y, z, { n, spread: .5, speed, up: speed * .25, size, grow: -.6, life, colors: [0xfff4b0, 0xffd23a, 0xff8a1a, 0xff4a1a], pool: this.fire });
  }

  firework(x, y, z) {
    const hue = pick([0xff5a5a, 0x5aff7a, 0x5ac8ff, 0xffe14a, 0xff7ad9, 0xb98cff]);
    for (let i = 0; i < 70; i++) {
      const a = rand(0, 7), b = Math.acos(rand(-1, 1)), v = rand(9, 14);
      this.fire.add({ x, y, z, vx: Math.cos(a) * Math.sin(b) * v, vy: Math.cos(b) * v, vz: Math.sin(a) * Math.sin(b) * v, g: -7, drag: 1.4, asleep: false, size: rand(.35, .6), life: rand(.9, 1.6) }, i % 5 ? hue : 0xffffff);
    }
  }

  explosion({ x, y, z, r, kind }) {
    const big = r / 3.4;
    if (kind === 'stomp') { // dust and a ring, no fire
      for (let i = 0; i < 70; i++) { const a = rand(0, 7), v = rand(6, 20); this.smoke.add({ x, y: .5, z, vx: Math.cos(a) * v, vy: rand(0, 3), vz: Math.sin(a) * v, drag: 2, asleep: false, size: rand(.8, 1.6), grow: .7, life: rand(.8, 1.6) }, pick([0xb8ad98, 0xd8ceb8, 0x968c7c])); }
      const ring = this.rings[this.nextRing++ % this.rings.length];
      Object.assign(ring, { t: 0, r: r * 2 });
      ring.mesh.position.set(x, .3, z);
      this.shake = Math.min(2.2, this.shake + 1.3);
      return;
    }
    this.flames(x, y, z, Math.round(14 * big + 10), 7 * big + 4, 1.5 * big);
    this.puff(x, y, z, { n: Math.round(10 * big + 4), spread: r * .5, speed: 3 * big + 2, up: 3, size: 1.6 * big, grow: 1.4 * big, life: 1.6, colors: [0x55504e, 0x77716c, 0x9a948c] });
    for (let i = 0; i < 12 * big; i++) this.fire.add({ x, y, z, vx: rand(-18, 18), vy: rand(-6, 22), vz: rand(-18, 18), g: -30, asleep: false, size: .35, life: rand(.4, 1) }, 0xffe870);
    if (kind === 'mega') {
      // a mushroom cloud
      for (let i = 0; i < 60; i++) this.smoke.add({ x: x + rand(-2, 2), y: rand(1, 6), z: z + rand(-2, 2), vx: 0, vy: rand(6, 22), vz: 0, drag: .9, asleep: false, size: rand(1.8, 3.2), grow: .8, life: rand(1.8, 3) }, pick([0x8a7a70, 0x6e625c, 0xa89488]));
      for (let i = 0; i < 80; i++) { const a = rand(0, 7); this.fire.add({ x, y: 17 + rand(-2, 3), z, vx: Math.cos(a) * rand(3, 14), vy: rand(-2, 4), vz: Math.sin(a) * rand(3, 14), drag: 1.6, asleep: false, size: rand(2, 3.8), life: rand(.5, 1.2) }, pick([0xffd23a, 0xff8a1a, 0xff4a1a])); }
      this.flash = .8;
    }
    const ring = this.rings[this.nextRing++ % this.rings.length];
    Object.assign(ring, { t: 0, r: r * (kind === 'mega' ? 3.2 : 2) });
    ring.mesh.position.set(x, Math.max(.3, y - r * .5), z);
    this.light.position.set(x, y + 2, z);
    this.light.intensity = 260 * big;
    this.shake = Math.min(2.2, this.shake + .3 * big);
  }

  update(dt, world) {
    this.budget = BURST * this.detail;
    this.debris.update(dt, world);
    this.smoke.update(dt);
    this.fire.update(dt);
    for (const ring of this.rings) {
      ring.t += dt * 2.6;
      ring.mesh.visible = ring.t < 1;
      if (ring.t >= 1) continue;
      ring.mesh.scale.setScalar(ring.r * (.2 + ring.t * .8));
      ring.mesh.material.opacity = 1 - ring.t;
    }
    this.light.intensity *= Math.exp(-9 * dt);
    this.shake *= Math.exp(-7 * dt);
    this.flash *= Math.exp(-6 * dt);
  }

  dispose() {
    this.debris.dispose(); this.smoke.dispose(); this.fire.dispose();
    for (const r of this.rings) { r.mesh.removeFromParent(); r.mesh.geometry.dispose(); r.mesh.material.dispose(); }
    this.light.removeFromParent();
  }
}
