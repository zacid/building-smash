// The ground, painted on a canvas so that blasts can leave scorch marks, plus river and bridges.
import * as THREE from 'three';
import { SIZE, ROADS, ROAD, BLOCK, WATER, rng } from '../world/city.js';
import { shape } from './models.js';

const PAD = 50, PX = 4, MARKS = 2500;
const mark = new THREE.Object3D();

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
    speckle(-PAD, -PAD, SIZE + PAD * 2, SIZE + PAD * 2, ['#4f9f3d', '#62b449'], 5000);
    rect(0, 0, SIZE, SIZE, '#4d505b');
    speckle(0, 0, SIZE, SIZE, ['#494c57', '#525560'], 2500);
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
      if (b.kind === 'zoo') {
        rect(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, '#dcc690');
        const ground = { elephant: '#b0a894', giraffe: '#d8b860', lion: '#e0c070', penguin: '#d8f0ff' }[b.animal];
        rect(x0 + 2, z0 + 2, 20, 20, ground);
        speckle(x0 + 2, z0 + 2, 20, 20, b.animal === 'penguin' ? ['#ffffff'] : ['#8fbf4a', '#c2a860'], 90);
        if (b.animal === 'penguin' || b.animal === 'elephant') {
          g.fillStyle = '#3f9be8';
          g.beginPath(); g.arc((x0 + 14 + PAD) * PX, (z0 + 14 + PAD) * PX, 4.5 * PX, 0, 7); g.fill();
        }
      }
      if (b.kind === 'funfair') {
        rect(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, '#c8a0e0');
        for (let i = 1; i < BLOCK - 2; i += 2) for (let j = 1; j < BLOCK - 2; j += 2) if ((i + j) % 4 === 0) rect(x0 + i, z0 + j, 2, 2, '#e0c0f0');
      }
      if (b.kind === 'stadium') {
        rect(x0 + 5, z0 + 5, 14, 14, '#3fae3a');
        for (let i = 5; i < 19; i += 4) rect(x0 + i, z0 + 5, 2, 14, '#4cc046');
        rect(x0 + 5, z0 + 11.8, 14, .4, '#ffffff');
        g.strokeStyle = '#ffffff'; g.lineWidth = 2;
        g.strokeRect((x0 + 5.5 + PAD) * PX, (z0 + 5.5 + PAD) * PX, 13 * PX, 13 * PX);
        g.beginPath(); g.arc((x0 + 12 + PAD) * PX, (z0 + 12 + PAD) * PX, 2.5 * PX, 0, 7); g.stroke();
      }
      if (b.kind === 'yard') {
        rect(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, '#8d919c');
        rect(x0 + 3, z0 + 11, 8, 10, '#5a5e6a');
        for (const x of [3, 10.6]) rect(x0 + x, z0 + 11, .4, 10, '#e0342a');
        g.fillStyle = '#5a5e6a'; g.beginPath(); g.arc((x0 + 17 + PAD) * PX, (z0 + 17 + PAD) * PX, 5.5 * PX, 0, 7); g.fill();
        g.strokeStyle = '#ffe14a'; g.lineWidth = 4; g.stroke();
        for (const x of [15, 18.4]) rect(x0 + x, z0 + 14, .7, 6, '#ffffff');
        rect(x0 + 15, z0 + 16.6, 4, .7, '#ffffff');
      }
      if (b.kind === 'petrol') {
        rect(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, '#6a6e7a');
        for (const x of [8, 12, 16]) rect(x0 + x - .5, z0 + 6, 2, 4, '#ffd23a');
      }
      if (b.kind === 'base') {
        // The home base: a landing pad and two parking places.
        rect(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, '#9aa0ac');
        g.fillStyle = '#5a5e6a';
        g.beginPath(); g.arc((x0 + 12 + PAD) * PX, (z0 + 6.5 + PAD) * PX, 5.4 * PX, 0, 7); g.fill();
        g.strokeStyle = '#a6ff2e'; g.lineWidth = 4; g.stroke();
        for (const x of [2, 15]) { rect(x0 + x, z0 + 14, 7, 9, '#5a5e6a'); rect(x0 + x, z0 + 14, .4, 9, '#a6ff2e'); rect(x0 + x + 6.6, z0 + 14, .4, 9, '#a6ff2e'); }
        rect(x0 + 17.5, z0 + 3, 6, 16 - 5, '#5a5e6a');
        rect(x0 + 17.5, z0 + 3, 6, .4, '#a6ff2e'); rect(x0 + 17.5, z0 + 13.6, 6, .4, '#a6ff2e');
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
    for (const b of blocks.filter(b => b.kind === 'zoo')) {
      g.fillStyle = '#14202c'; g.font = `bold ${PX * 3}px monospace`; g.textAlign = 'center';
      g.fillText('ZOO', (b.x0 + 12 + PAD) * PX, (b.z0 + 23.5 + PAD) * PX);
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
    this.night = { value: 0 };
    const water = new THREE.ShaderMaterial({
      uniforms: { time: this.time, night: this.night },
      vertexShader: 'varying vec3 at; void main(){ at = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at,1.); }',
      fragmentShader: `uniform float time, night; varying vec3 at;
        void main(){
          vec2 p = floor(at.xz * 2.) / 2.;
          float w = sin(p.x * .55 + time * 1.6 + sin(p.y * .8)) + sin(p.y * 1.3 - time * 1.1 + p.x * .2);
          vec3 c = vec3(.03, .2, .55);
          if (w > 1.15) c = vec3(.35, .65, .9); else if (w > .5) c = vec3(.07, .32, .7);
          gl_FragColor = vec4(c * (1. - .7 * night), 1.);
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
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1e181a, transparent: true, opacity: .22, depthWrite: false }), MARKS);
    this.marks.frustumCulled = false;
    this.marks.count = this.next = 0;
    this.group.add(this.marks);
    scene.add(this.group);
  }

  repair() { this.marks.count = this.next = 0; }

  scorch(x, z, radius) {
    if (z > WATER.z0 && z < WATER.z1) return;
    const n = Math.min(24, Math.ceil(radius * 3));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, d = Math.random() * radius;
      mark.position.set(Math.floor(x + Math.cos(a) * d) + .5, .02 + (this.next % 7) * .001, Math.floor(z + Math.sin(a) * d) + .5);
      mark.scale.setScalar(1 + Math.random() * 1.4);
      mark.updateMatrix();
      this.marks.setMatrixAt(this.next, mark.matrix);
      this.next = (this.next + 1) % MARKS;
      this.marks.count = Math.max(this.marks.count, this.next);
    }
    this.marks.instanceMatrix.needsUpdate = true;
  }

  update(dt) { this.time.value += dt; }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.texture.dispose();
  }
}
