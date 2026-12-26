// The ground, painted on a canvas so that blasts can leave scorch marks, plus river and bridges.
import * as THREE from 'three';
import { SIZE, ROADS, ROAD, BLOCK, WATER, rng } from '../world/city.js';
import { shape } from './models.js';

const PAD = 50, PX = 4;

export class Scenery {
  constructor(scene, blocks, name) {
    this.group = new THREE.Group();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = (SIZE + PAD * 2) * PX;
    const g = this.g = canvas.getContext('2d');
    const r = rng(5);
    const rect = (x, z, w, d, c) => { g.fillStyle = c; g.fillRect((x + PAD) * PX, (z + PAD) * PX, w * PX, d * PX); };
    const speckle = (x, z, w, d, colors, n) => { for (let i = 0; i < n; i++) rect(x + r() * w, z + r() * d, .5, .5, colors[Math.floor(r() * colors.length)]); };

    rect(-PAD, -PAD, SIZE + PAD * 2, SIZE + PAD * 2, '#58a843');
    speckle(-PAD, -PAD, SIZE + PAD * 2, SIZE + PAD * 2, ['#4c9a3a', '#66b84c'], 14000);
    rect(0, 0, SIZE, SIZE, '#4d505b');
    speckle(0, 0, SIZE, SIZE, ['#464954', '#565965'], 9000);
    for (const c of ROADS) for (let t = 0; t < SIZE; t += 3) {
      if (ROADS.some(o => Math.abs(t + .75 - o) < ROAD / 2 + 1)) continue;
      rect(c - .2, t, .4, 1.6, '#f6e27a');
      rect(t, c - .2, 1.6, .4, '#f6e27a');
    }
    for (const x of ROADS) for (const z of ROADS) for (let k = -3.5; k <= 3; k += 1.4) {
      for (const s of [-1, 1]) {
        const off = s * (ROAD / 2 + .2) - .8;
        if (x + off > 0 && x + off < SIZE) rect(x + off, z + k, 1.6, .7, '#e8e8ee');
        if (z + off > 0 && z + off < SIZE) rect(x + k, z + off, .7, 1.6, '#e8e8ee');
      }
    }
    for (const b of blocks) {
      const { x0, z0 } = b;
      rect(x0, z0, BLOCK, BLOCK, '#b9b6ae');
      for (let i = 0; i < BLOCK; i += 2) { rect(x0 + i, z0, .25, BLOCK, '#aaa79f'); rect(x0, z0 + i, BLOCK, .25, '#aaa79f'); }
      if (b.kind === 'park' || b.kind === 'river') {
        rect(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, '#57b544');
        speckle(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, ['#4aa23a', '#72c952', '#72c952', '#ffe45a', '#ff8ac2'], 260);
      }
      if (b.kind === 'park') {
        rect(x0 + BLOCK / 2 - 1.5, z0 + 1, 3, BLOCK - 2, '#dcc690');
        rect(x0 + 1, z0 + BLOCK / 2 - 1.5, BLOCK - 2, 3, '#dcc690');
        g.fillStyle = '#3f9be8';
        g.beginPath(); g.arc((x0 + 12 + PAD) * PX, (z0 + 12 + PAD) * PX, 3.6 * PX, 0, 7); g.fill();
        g.strokeStyle = '#e8e4d8'; g.lineWidth = 3; g.stroke();
      }
      if (b.kind === 'base') {
        // The home base: a landing pad and two parking places.
        rect(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, '#9aa0ac');
        g.fillStyle = '#5a5e6a';
        g.beginPath(); g.arc((x0 + 12 + PAD) * PX, (z0 + 6.5 + PAD) * PX, 5.4 * PX, 0, 7); g.fill();
        g.strokeStyle = '#a6ff2e'; g.lineWidth = 4; g.stroke();
        for (const x of [2, 15]) { rect(x0 + x, z0 + 14, 7, 9, '#5a5e6a'); rect(x0 + x, z0 + 14, .4, 9, '#a6ff2e'); rect(x0 + x + 6.6, z0 + 14, .4, 9, '#a6ff2e'); }
        g.fillStyle = '#a6ff2e'; g.font = `bold ${PX * 3}px monospace`; g.textAlign = 'center';
        const label = (name || 'SMASH').toUpperCase().slice(0, 7); // what fits between the pad and the road
        g.save();
        g.translate((x0 + 12 + PAD) * PX, (z0 + 18.5 + PAD) * PX);
        g.rotate(Math.PI / 2); // reads the right way up from where the game starts
        g.fillStyle = '#14202c'; g.fillText(label, 2, 2);
        g.fillStyle = '#a6ff2e'; g.fillText(label, 0, 0);
        g.restore();
      }
    }
    // River bed and its banks.
    rect(-PAD, WATER.z0 - 1, SIZE + PAD * 2, WATER.z1 - WATER.z0 + 2, '#d8c48c');
    rect(-PAD, WATER.z0, SIZE + PAD * 2, WATER.z1 - WATER.z0, '#2f7fd0');

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + PAD * 2, SIZE + PAD * 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: this.texture }));
    ground.position.set(SIZE / 2, 0, SIZE / 2);
    ground.receiveShadow = true;
    this.group.add(ground);

    this.time = { value: 0 };
    const water = new THREE.ShaderMaterial({
      uniforms: { time: this.time },
      vertexShader: 'varying vec3 at; void main(){ at = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at,1.); }',
      fragmentShader: `uniform float time; varying vec3 at;
        void main(){
          vec2 p = floor(at.xz * 2.) / 2.;
          float w = sin(p.x * .55 + time * 1.6 + sin(p.y * .8)) + sin(p.y * 1.3 - time * 1.1 + p.x * .2);
          vec3 c = vec3(.03, .2, .55);
          if (w > 1.15) c = vec3(.35, .65, .9); else if (w > .5) c = vec3(.07, .32, .7);
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    const river = new THREE.Mesh(new THREE.PlaneGeometry(SIZE + PAD * 2, WATER.z1 - WATER.z0).rotateX(-Math.PI / 2), water);
    river.position.set(SIZE / 2, .04, (WATER.z0 + WATER.z1) / 2);
    this.group.add(river);

    const boxes = [];
    const len = WATER.z1 - WATER.z0 + 2, mid = (WATER.z0 + WATER.z1) / 2;
    for (const x of ROADS) {
      boxes.push([ROAD, .1, len, 0x555864, x, .06, mid]);
      for (let z = WATER.z0; z < WATER.z1; z += 3) boxes.push([.4, .03, 1.6, 0xf6e27a, x, .12, z + .8]);
      for (const s of [-1, 1]) {
        const edge = x + s * (ROAD / 2 - .15);
        boxes.push([.3, .3, len, 0xd9453a, edge, 1, mid]);
        for (let z = WATER.z0; z <= WATER.z1; z += 3) boxes.push([.35, 1, .35, 0xd9453a, edge, .5, z]);
      }
    }
    this.group.add(shape(boxes));
    this.dirty = 0;
    scene.add(this.group);
  }

  scorch(x, z, radius) {
    if (z > WATER.z0 && z < WATER.z1) return;
    const g = this.g;
    for (let i = 0; i < radius * 7; i++) {
      const a = Math.random() * 7, d = Math.random() * radius;
      g.fillStyle = `rgba(30,24,26,${.1 + Math.random() * .18})`;
      g.fillRect(Math.floor(x + Math.cos(a) * d + PAD) * PX, Math.floor(z + Math.sin(a) * d + PAD) * PX, PX * 2, PX * 2);
    }
    this.pending = true;
  }

  update(dt) {
    this.time.value += dt;
    this.dirty -= dt;
    if (this.pending && this.dirty <= 0) { this.texture.needsUpdate = true; this.pending = false; this.dirty = .15; }
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.texture.dispose();
  }
}
