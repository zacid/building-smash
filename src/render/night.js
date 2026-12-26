// The lights that come on after dark: street lamps and headlights. All drawn in three batches.
import * as THREE from 'three';
import { N, ROAD, CELL, BLOCK, RIVER_ROW } from '../world/city.js';

/** A soft round pool of light, painted once. */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), fade = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

const dummy = new THREE.Object3D();
const BEAMS = 80;

export class Lights {
  constructor(scene) {
    this.spots = [];
    for (let bz = 0; bz < N; bz++) for (let bx = 0; bx < N; bx++) {
      if (bz === RIVER_ROW) continue;
      const x = ROAD + bx * CELL, z = ROAD + bz * CELL;
      for (const [ox, oz] of [[.6, .6], [BLOCK - .6, .6], [.6, BLOCK - .6], [BLOCK - .6, BLOCK - .6]]) this.spots.push({ x: x + ox, z: z + oz, up: true });
    }
    const n = this.spots.length;
    const texture = this.texture = glowTexture();
    const glow = (opacity, color) => new THREE.MeshBasicMaterial({ map: texture, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.3, 5, .3).translate(0, 2.5, 0), new THREE.MeshLambertMaterial({ color: 0x3a4050 }), n);
    this.heads = new THREE.InstancedMesh(new THREE.BoxGeometry(.8, .4, .8).translate(0, 5.1, 0), new THREE.MeshBasicMaterial({ color: 0xcfd3da }), n);
    this.pools = new THREE.InstancedMesh(flat(), glow(0, 0xffc860), n);
    this.beams = new THREE.InstancedMesh(flat(), glow(0, 0xfff0c0), BEAMS);
    for (const m of [this.posts, this.heads, this.pools, this.beams]) { m.frustumCulled = false; scene.add(m); }
    this.spots.forEach((_, i) => this.#place(i));
    this.night = 0;
  }

  #place(i) {
    const s = this.spots[i];
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(s.x, 0, s.z);
    dummy.scale.setScalar(s.up ? 1 : 0);
    dummy.updateMatrix();
    this.posts.setMatrixAt(i, dummy.matrix);
    this.heads.setMatrixAt(i, dummy.matrix);
    dummy.position.y = .09;
    dummy.scale.setScalar(s.up ? 13 : 0);
    dummy.updateMatrix();
    this.pools.setMatrixAt(i, dummy.matrix);
    this.posts.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = this.pools.instanceMatrix.needsUpdate = true;
  }

  /** A blast takes the lamps with it. */
  knock(x, z, r) {
    this.spots.forEach((s, i) => { if (s.up && Math.hypot(s.x - x, s.z - z) < r) { s.up = false; this.#place(i); } });
  }

  repair() { this.spots.forEach((s, i) => { s.up = true; this.#place(i); }); }

  /** night: 0 (day) to 1; movers: anything with x, z, yaw that shows headlights. */
  update(night, movers) {
    this.night = night;
    this.pools.material.opacity = night * .5;
    this.beams.material.opacity = night * .45;
    this.heads.material.color.setHex(0xcfd3da).lerp(new THREE.Color(0xffe59a), night);
    this.pools.visible = this.beams.visible = night > .01;
    if (!this.beams.visible) return;
    let n = 0;
    for (const m of movers) {
      if (n >= BEAMS) break;
      dummy.position.set(m.x + Math.sin(m.yaw) * 5.5, (m.y || 0) + .11, m.z + Math.cos(m.yaw) * 5.5);
      dummy.rotation.set(0, m.yaw, 0);
      dummy.scale.set(4.5, 1, 9);
      dummy.updateMatrix();
      this.beams.setMatrixAt(n++, dummy.matrix);
    }
    this.beams.count = n;
    this.beams.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of [this.posts, this.heads, this.pools, this.beams]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
    this.texture.dispose();
  }
}
