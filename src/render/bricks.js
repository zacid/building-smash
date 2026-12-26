// Draws the bricks. The standing city is cut into square tiles, and each tile holds only the faces that can be
// seen, so a wall of a thousand bricks costs little more than its two sides. A damaged tile is made again.
import * as THREE from 'three';
import { EMPTY } from '../world/voxels.js';

export const night = { value: 0 }; // 0 by day, 1 when the lights are on
export const cut = { value: new THREE.Vector4(0, 0, 0, 0) }; // see-through circle round the player, in view space

const TILE = 34;
const BUDGET = 3; // milliseconds a frame for remaking damaged tiles

/**
 * mode 'mesh': the standing city, whose corners say where they are on their brick.
 * mode 'box': separate bricks. mode 'fly': separate bricks on their way home, moved by the graphics card.
 */
export function brickMaterial(mode, flight) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: mode === 'mesh' });
  m.customProgramCacheKey = () => 'brick-' + mode;
  m.onBeforeCompile = shader => {
    shader.uniforms.uCut = cut;
    shader.uniforms.uNight = night;
    let pars = '\nattribute float kind; varying float vKind; varying vec3 vAt; varying vec3 vFace; varying vec3 vCell;';
    let begin = '\nvKind = kind; vFace = normal;';
    if (mode === 'mesh') { pars += ' attribute vec3 local;'; begin += ' vAt = local * .5; vCell = floor(position - normal * .5);'; }
    else begin += ' vAt = position; vCell = floor(instanceMatrix[3].xyz);';
    if (mode === 'fly') {
      Object.assign(shader.uniforms, flight);
      pars += ' attribute vec3 away; attribute vec2 when; uniform float clock; uniform float span;';
      begin += `
        float t = clamp((clock - when.x) / span, 0., 1.);
        float k = 1. - pow(1. - t, 3.);
        float a = when.y * (1. - k), c = cos(a), s = sin(a);
        transformed.yz = mat2(c, s, -s, c) * transformed.yz;
        transformed.xz = mat2(c, -s, s, c) * transformed.xz;
        transformed += away * (1. - k);
        transformed.y += sin(t * 3.14159) * 4.;
        if (clock < when.x) transformed = vec3(0., -1000., 0.);`;
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + pars)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + begin);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uCut; uniform float uNight; varying float vKind; varying vec3 vAt; varying vec3 vFace; varying vec3 vCell;')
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
        } else if (rim > .43) diffuseColor.rgb *= .78;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // after dark, some of the rooms have their lights on
        if (uNight > 0. && vKind > 1.5 && vKind < 2.5 && f.y < .5 && rim <= .38
            && fract(sin(dot(floor(vCell / vec3(3., 2., 3.) + .001), vec3(12.99, 7.23, 3.77))) * 4375.85) < .5)
          totalEmissiveRadiance += vec3(1., .66, .2) * uNight * (q.y < -.05 ? .7 : 1.);`);
  };
  return m;
}

// The six faces of a brick: which way each points and its four corners, anticlockwise seen from outside.
const FACES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]].map(([axis, sign]) => {
  const u = (axis + 1) % 3, v = (axis + 2) % 3, n = [0, 0, 0];
  n[axis] = sign;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const c = [0, 0, 0];
    c[axis] = sign; c[u] = a; c[v] = b;
    return c;
  });
  if (sign < 0) corners.reverse();
  return { n, corners };
});

const box = new THREE.BoxGeometry(1, 1, 1);
const dummy = new THREE.Object3D();
const color = new THREE.Color();

/** Separate bricks, for falling pieces and for flying home. */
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
    this.world = world;
    this.material = brickMaterial('mesh');
    this.boxMaterial = brickMaterial('box');
    this.flight = { clock: { value: 0 }, span: { value: 1 } };
    this.flyMaterial = brickMaterial('fly', this.flight);
    this.across = Math.ceil(world.sx / TILE);
    this.layer = world.sx * world.sz;
    this.tileOf = new Uint8Array(this.layer); // which tile a column belongs to
    for (let z = 0; z < world.sz; z++) for (let x = 0; x < world.sx; x++)
      this.tileOf[z * world.sx + x] = Math.floor(z / TILE) * this.across + Math.floor(x / TILE);
    this.tiles = Array.from({ length: this.across * this.across }, () => ({ cells: [], mesh: null, room: 0, faces: 0, top: 0 }));
    for (let i = 0; i < world.type.length; i++) {
      if (world.type[i] === EMPTY) continue;
      const tile = this.tiles[this.tileOf[i % this.layer]];
      tile.cells.push(i);
      tile.top = Math.floor(i / this.layer) + 1; // cells come in order of height
    }
    this.hidden = new Uint8Array(world.type.length); // on their way home, so not yet part of the city
    this.dirty = new Set();
    for (let t = 0; t < this.tiles.length; t++) this.#remesh(t);
    this.falling = new Map();
    this.coming = []; // bricks flying back into place
    this.flyer = null;
    world.onRemove = i => this.#removed(i);
  }

  #removed(i) {
    if (this.hidden[i]) { // knocked out again before it arrived
      this.hidden[i] = 0;
      this.flyer.geometry.attributes.when.setX(this.comingAt[i], 1e9);
      this.flyer.geometry.attributes.when.needsUpdate = true;
    }
    // Its own tile, and any tile whose face it was covering.
    const { sx, sz } = this.world, column = i % this.layer, x = column % sx, z = (column - x) / sx;
    this.dirty.add(this.tileOf[column]);
    if (x % TILE === 0 && x > 0) this.dirty.add(this.tileOf[column - 1]);
    if (x % TILE === TILE - 1 && x < sx - 1) this.dirty.add(this.tileOf[column + 1]);
    if (z % TILE === 0 && z > 0) this.dirty.add(this.tileOf[column - sx]);
    if (z % TILE === TILE - 1 && z < sz - 1) this.dirty.add(this.tileOf[column + sx]);
  }

  #remesh(t) {
    const tile = this.tiles[t], { world, hidden, layer } = this, { sx, sy, sz, type } = world;
    const shown = [], steps = [1, -1, layer, -layer, sx, -sx];
    let faces = 0;
    for (const i of tile.cells) {
      if (type[i] === EMPTY || hidden[i]) continue;
      const x = i % sx, column = i % layer, z = (column - x) / sx, y = (i - column) / layer;
      // Open towards each of the six neighbours? The underside of the ground floor is never seen.
      const edge = [x === sx - 1, x === 0, y === sy - 1, y === 0, z === sz - 1, z === 0];
      let open = 0;
      for (let f = 0; f < 6; f++) {
        const j = i + steps[f];
        if (edge[f] ? f !== 3 : type[j] === EMPTY || hidden[j]) { open |= 1 << f; faces++; }
      }
      if (open) shown.push(i, x, y, z, open);
    }
    tile.faces = faces;
    if (!faces) { if (tile.mesh) tile.mesh.visible = false; return; }
    if (faces > tile.room) this.#grow(tile, t, Math.ceil(faces * 1.3) + 64);
    const g = tile.mesh.geometry, a = g.attributes;
    const position = a.position.array, normal = a.normal.array, colour = a.color.array, local = a.local.array, kind = a.kind.array;
    let v = 0;
    for (let s = 0; s < shown.length; s += 5) {
      const i = shown[s], x = shown[s + 1], y = shown[s + 2], z = shown[s + 3], open = shown[s + 4];
      color.setHex(world.color[i]);
      const r = color.r * 65535, gr = color.g * 65535, b = color.b * 65535, k = type[i];
      for (let f = 0; f < 6; f++) {
        if (!(open & 1 << f)) continue;
        const { n, corners } = FACES[f];
        for (let c = 0; c < 4; c++, v++) {
          const at = corners[c], o = v * 3;
          position[o] = x + (at[0] > 0 ? 1 : 0); position[o + 1] = y + (at[1] > 0 ? 1 : 0); position[o + 2] = z + (at[2] > 0 ? 1 : 0);
          normal[o] = n[0] * 127; normal[o + 1] = n[1] * 127; normal[o + 2] = n[2] * 127;
          colour[o] = r; colour[o + 1] = gr; colour[o + 2] = b;
          local[o] = at[0]; local[o + 1] = at[1]; local[o + 2] = at[2];
          kind[v] = k;
        }
      }
    }
    for (const name in a) {
      a[name].clearUpdateRanges();
      a[name].addUpdateRange(0, v * a[name].itemSize);
      a[name].needsUpdate = true;
    }
    g.setDrawRange(0, faces * 6);
    tile.mesh.visible = true;
  }

  /** A bigger set of buffers for a tile; damage opens up faces that were hidden. */
  #grow(tile, t, room) {
    const g = new THREE.BufferGeometry(), n = room * 4;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(n * 3), 3, true));
    g.setAttribute('local', new THREE.BufferAttribute(new Int8Array(n * 3), 3));
    g.setAttribute('kind', new THREE.BufferAttribute(new Uint8Array(n), 1));
    const index = new Uint32Array(room * 6);
    for (let f = 0; f < room; f++) index.set([f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3], f * 6);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const x = (t % this.across) * TILE + TILE / 2, z = Math.floor(t / this.across) * TILE + TILE / 2, y = tile.top / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), Math.hypot(TILE / 2, TILE / 2, y) + 1);
    if (tile.mesh) { tile.mesh.geometry.dispose(); tile.mesh.geometry = g; }
    else {
      tile.mesh = new THREE.Mesh(g, this.material);
      tile.mesh.castShadow = tile.mesh.receiveShadow = true;
      this.scene.add(tile.mesh);
    }
    tile.room = room;
  }

  /** How many faces the standing city is made of just now. */
  get faces() { return this.tiles.reduce((n, t) => n + t.faces, 0); }

  /** Restored bricks leap up out of the rubble and into place, ground floor first. */
  rebuild(indices, seconds) {
    this.#land();
    if (!indices.length) return;
    this.coming = indices;
    this.comingAt ??= new Int32Array(this.world.type.length);
    const mesh = this.flyer = batch(indices.length, this.flyMaterial);
    mesh.castShadow = false;
    const { world, layer } = this, sx = world.sx;
    const away = new Float32Array(indices.length * 3), when = new Float32Array(indices.length * 2);
    // Written straight into the buffers: there can be a great many, and this happens in one frame.
    const matrix = mesh.instanceMatrix.array, colour = mesh.instanceColor.array, kind = mesh.geometry.attributes.kind.array;
    const palette = new Map();
    for (let n = 0; n < indices.length; n++) {
      const i = indices[n], column = i % layer, x = column % sx, z = (column - x) / sx, y = (i - column) / layer;
      this.hidden[i] = 1;
      this.comingAt[i] = n;
      const m = n * 16;
      matrix[m] = matrix[m + 5] = matrix[m + 10] = matrix[m + 15] = 1;
      matrix[m + 12] = x + .5; matrix[m + 13] = y + .5; matrix[m + 14] = z + .5;
      let c = palette.get(world.color[i]);
      if (!c) palette.set(world.color[i], c = new THREE.Color(world.color[i]));
      colour[n * 3] = c.r; colour[n * 3 + 1] = c.g; colour[n * 3 + 2] = c.b;
      kind[n] = world.type[i];
      away[n * 3] = (Math.random() - .5) * 14; away[n * 3 + 1] = -y; away[n * 3 + 2] = (Math.random() - .5) * 14;
      when[n * 2] = (y / world.sy) * seconds * .7 + Math.random() * seconds * .2; when[n * 2 + 1] = (Math.random() - .5) * 7;
    }
    mesh.geometry.setAttribute('away', new THREE.InstancedBufferAttribute(away, 3));
    mesh.geometry.setAttribute('when', new THREE.InstancedBufferAttribute(when, 2));
    this.scene.add(mesh);
    this.flight.clock.value = 0;
    this.flight.span.value = seconds * .1 + .25;
    this.last = seconds * .9 + this.flight.span.value; // when the last one is in
  }

  /** Everything in flight becomes part of the city. */
  #land() {
    if (!this.coming.length) return;
    for (const i of this.coming) if (this.hidden[i]) { this.hidden[i] = 0; this.dirty.add(this.tileOf[i % this.layer]); }
    this.coming = [];
    this.landed = this.flyer; // kept on screen until the tiles have caught up
    this.flyer = null;
  }

  update(chunks, dt = 0) {
    if (this.coming.length && (this.flight.clock.value += dt) > this.last) this.#land();
    // Remake damaged tiles, a few milliseconds at a time so that no frame stalls.
    const start = performance.now();
    for (const t of this.dirty) {
      this.dirty.delete(t);
      this.#remesh(t);
      if (performance.now() - start > BUDGET) break;
    }
    if (this.landed && !this.dirty.size) { this.#drop(this.landed); this.landed = null; }

    for (const ch of chunks) {
      let f = this.falling.get(ch);
      if (!f) {
        f = { mesh: batch(ch.cells.length, this.boxMaterial), version: -1 };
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

  #drop(mesh) { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.dispose?.(); }

  dispose() {
    for (const f of this.falling.values()) this.#drop(f.mesh);
    for (const tile of this.tiles) if (tile.mesh) this.#drop(tile.mesh);
    if (this.flyer) this.#drop(this.flyer);
    if (this.landed) this.#drop(this.landed);
    this.material.dispose(); this.boxMaterial.dispose(); this.flyMaterial.dispose();
  }
}
