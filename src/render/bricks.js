// Draws the bricks: one big batch for the standing city, one small batch for each falling piece.
import * as THREE from 'three';
import { EMPTY } from '../world/voxels.js';

export const cut = { value: new THREE.Vector4(0, 0, 0, 0) }; // see-through circle round the player, in view space

export function brickMaterial() {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = shader => {
    shader.uniforms.uCut = cut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind; varying float vKind; varying vec3 vAt; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vAt = position; vFace = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uCut; varying float vKind; varying vec3 vAt; varying vec3 vFace;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uCut.w > 0.) {
          vec3 seen = -vViewPosition;
          if (seen.z > uCut.z + 2.5 && length(seen.xy - uCut.xy) < uCut.w
              && (mod(floor(gl_FragCoord.x), 2.) > .5 || mod(floor(gl_FragCoord.y), 2.) > .5)) discard;
        }
        vec3 f = abs(vFace);
        vec2 q = f.x > .5 ? vAt.zy : f.y > .5 ? vAt.xz : vAt.xy;
        float rim = max(abs(q.x), abs(q.y));
        if (vFace.y > .5) {
          // the stud on top, as on a toy brick
          float d = length(q);
          diffuseColor.rgb *= d < .27 ? 1.18 : d < .36 ? .68 : 1.;
        } else if (vKind > 1.5 && vKind < 2.5 && f.y < .5) {
          if (rim > .38) diffuseColor.rgb = vec3(.55, .57, .6);
          else diffuseColor.rgb *= (q.x + q.y > .18 && q.x + q.y < .34) ? 1.7 : (q.y < -.05 ? .62 : .9);
        } else if (rim > .43) diffuseColor.rgb *= .78;`);
  };
  return m;
}

const box = new THREE.BoxGeometry(1, 1, 1);
const dummy = new THREE.Object3D();
const color = new THREE.Color();

function batch(count, material) {
  const geometry = box.clone();
  geometry.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

export class Bricks {
  constructor(scene, world) {
    this.scene = scene;
    this.material = brickMaterial();
    this.slot = new Int32Array(world.type.length).fill(-1);
    this.mesh = batch(world.total, this.material);
    let n = 0;
    for (let i = 0; i < world.type.length; i++) {
      if (world.type[i] === EMPTY) continue;
      const [x, y, z] = world.coords(i);
      dummy.position.set(x + .5, y + .5, z + .5);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(n, dummy.matrix);
      this.mesh.setColorAt(n, color.setHex(world.color[i]));
      this.mesh.geometry.attributes.kind.array[n] = world.type[i];
      this.slot[i] = n++;
    }
    scene.add(this.mesh);
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.falling = new Map();
    world.onRemove = i => {
      if (this.slot[i] < 0) return;
      this.mesh.setMatrixAt(this.slot[i], this.zero);
      this.mesh.instanceMatrix.needsUpdate = true;
    };
  }

  update(chunks) {
    for (const ch of chunks) {
      let f = this.falling.get(ch);
      if (!f) {
        f = { mesh: batch(ch.cells.length, this.material), version: -1 };
        this.scene.add(f.mesh);
        this.falling.set(ch, f);
      }
      if (f.version !== ch.version) {
        f.version = ch.version;
        ch.cells.forEach((c, n) => {
          dummy.position.set(c.x, c.y, c.z);
          dummy.updateMatrix();
          f.mesh.setMatrixAt(n, dummy.matrix);
          f.mesh.setColorAt(n, color.setHex(c.color));
          f.mesh.geometry.attributes.kind.array[n] = c.type;
        });
        f.mesh.count = ch.cells.length;
        f.mesh.instanceMatrix.needsUpdate = f.mesh.instanceColor.needsUpdate = f.mesh.geometry.attributes.kind.needsUpdate = true;
      }
      const [a, b] = ch.lean;
      f.mesh.position.set(ch.px, ch.py + ch.dy, ch.pz);
      if (a || b) f.mesh.quaternion.setFromAxisAngle(dummy.position.set(b, 0, -a).normalize(), ch.angle);
    }
    for (const [ch, f] of this.falling)
      if (!chunks.includes(ch)) { this.#drop(f.mesh); this.falling.delete(ch); }
  }

  #drop(mesh) { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }

  dispose() {
    for (const f of this.falling.values()) this.#drop(f.mesh);
    this.#drop(this.mesh);
    this.material.dispose();
  }
}
