// Things that help the player see what is going on: how high an aircraft is, and the fire engine's water.
import * as THREE from 'three';

const LIME = 0xa6ff2e, GOLD = 0xffe14a;
const flat = (inner, outer) => new THREE.RingGeometry(inner, outer, 24).rotateX(-Math.PI / 2);
const solid = (color, more) => new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true, ...more });
const dummy = new THREE.Object3D();

/** A ring right under the aircraft, a dotted line up to it, and a ring round whatever the magnet can lift. */
export class HeightMarker {
  constructor(parent) {
    this.ring = new THREE.Mesh(flat(.8, 1), solid(LIME));
    this.spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), solid(0x0a1420, { opacity: .35 }));
    this.target = new THREE.Mesh(flat(.75, 1), solid(GOLD));
    this.dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(.22, .8, .22), solid(0xffffff), 48);
    this.dashes.frustumCulled = false;
    for (const m of [this.spot, this.ring, this.dashes, this.target]) { m.renderOrder = 3; parent.add(m); }
  }

  update(time, craft, ground, grab) {
    const up = craft ? craft.y - ground : 0, show = up > .6;
    this.ring.visible = this.spot.visible = this.dashes.visible = show;
    this.target.visible = !!grab;
    if (grab) {
      this.target.position.set(grab.obj.x, grab.obj.y + .2, grab.obj.z);
      this.target.scale.setScalar(2.6 + Math.sin(time * 9) * .4);
    }
    if (!show) return;
    this.ring.material.color.setHex(grab ? GOLD : LIME);
    this.ring.position.set(craft.x, ground + .15, craft.z);
    this.spot.position.set(craft.x, ground + .12, craft.z);
    this.ring.scale.setScalar(3.2 + Math.sin(time * 5) * .2);
    this.spot.scale.setScalar(2.6);
    let n = 0;
    for (let y = ground + .8 + (time * 2 % 1.6); y < craft.y - .6 && n < 48; y += 1.6, n++) {
      dummy.position.set(craft.x, y, craft.z);
      dummy.updateMatrix();
      this.dashes.setMatrixAt(n, dummy.matrix);
    }
    this.dashes.count = n;
    this.dashes.instanceMatrix.needsUpdate = true;
  }
}

/** The water cannon's stream: a string of drops along the arc. */
export class Water {
  constructor(parent) {
    this.drops = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 90);
    this.drops.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < 90; i++) this.drops.setColorAt(i, c.setHex([0xffffff, 0x8fdcff, 0x3fa8ff, 0x6fc4ff][i % 4]));
    this.drops.count = 0;
    parent.add(this.drops);
  }

  update(time, spray, arc) {
    if (!spray) { this.drops.count = 0; return; }
    const at = {};
    for (let i = 0; i < 90; i++) {
      const t = ((i / 90 + time * 1.7) % 1) * spray.end;
      arc(spray, t, at);
      const jitter = .15 + t * .5;
      dummy.position.set(at.x + Math.sin(i * 12.9 + time * 30) * jitter, at.y + Math.sin(i * 7.3 + time * 23) * jitter, at.z + Math.cos(i * 4.1 + time * 27) * jitter);
      dummy.scale.setScalar(.25 + t * .3);
      dummy.updateMatrix();
      this.drops.setMatrixAt(i, dummy.matrix);
    }
    dummy.scale.setScalar(1);
    this.drops.count = 90;
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
