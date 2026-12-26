// Everything built from toy bricks that is not a building: the player, vehicles, cars, trees, crates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
const glass = new THREE.MeshLambertMaterial({ color: 0x6fd4ff, transparent: true, opacity: .42, depthWrite: false });
export const GREEN = 0x2fd04a, LIME = 0xa6ff2e, DARK = 0x1d5c2c, BLACK = 0x22232a, GREY = 0x6e7480, WHITE = 0xf2f4f7;
const PINK = 0xf0409a, TEAL = 0x12b5b0;
export const YELLOW = 0xffd23a;

function tint(geometry, hex) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
/** [width, height, depth, colour, x, y, z, yaw] */
const box = ([w, h, d, c, x = 0, y = 0, z = 0, ry = 0]) => tint(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), c);
export const stud = (c, x, y, z, r = .16) => tint(new THREE.CylinderGeometry(r, r, .14, 8).translate(x, y + .07, z), c);
export function shape(boxes, extra = []) {
  const mesh = new THREE.Mesh(mergeGeometries([...boxes.map(box), ...extra]), paint);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/**
 * A shape with a dark line round it: the same boxes a little bigger and turned inside out, so only their
 * far sides show. All one piece, so the line costs no extra drawing call. Thin trim gets none.
 */
export function inked(boxes, extra = []) {
  const line = boxes.filter(([w, h, d]) => Math.min(w, h, d) >= .18).map(([w, h, d, c, ...at]) => insideOut(box([w + .11, h + .11, d + .11, 0x05070a, ...at])));
  return shape(boxes, [...extra, ...line]);
}
function insideOut(g) {
  for (const a of Object.values(g.attributes)) {
    const s = a.itemSize, v = a.array;
    for (let t = 0; t + 3 * s <= v.length; t += 3 * s) for (let k = 0; k < s; k++) [v[t + s + k], v[t + 2 * s + k]] = [v[t + 2 * s + k], v[t + s + k]];
  }
  return g;
}
const group = (...children) => { const g = new THREE.Group(); g.add(...children); return g; };

function wheelShape(r, width, hub) {
  return mergeGeometries([
    tint(new THREE.CylinderGeometry(r, r, width, 12).rotateZ(Math.PI / 2), BLACK),
    tint(new THREE.CylinderGeometry(r * .56, r * .56, width + .06, 10).rotateZ(Math.PI / 2), hub),
    tint(new THREE.BoxGeometry(width + .1, r * .9, r * .18), BLACK),
    // tread blocks
    ...Array.from({ length: 10 }, (_, i) => tint(new THREE.BoxGeometry(width * .9, r * .2, r * .2).translate(0, r, 0).rotateX(i * Math.PI / 5), 0x34353d)),
  ]);
}
export function wheel(r, width, hub) {
  const m = new THREE.Mesh(wheelShape(r, width, hub), paint);
  m.castShadow = true;
  return m;
}

/** Both wheels of an axle turn together, so they are one piece. */
function wheels(parent, r, width, x, z, hub) {
  return [z, -z].map(pz => {
    const g = mergeGeometries([x, -x].map(px => wheelShape(r, width, hub).translate(px, 0, 0)));
    const axle = new THREE.Mesh(g, paint);
    axle.castShadow = true;
    axle.position.set(0, r, pz);
    parent.add(axle);
    return axle;
  });
}

export function makeLauncher(id) {
  const parts = {
    rocket: [[.34, .34, 1.7, DARK, 0, 0, 0], [.44, .44, .25, GREEN, 0, 0, .8], [.44, .44, .25, GREEN, 0, 0, -.8], [.14, .3, .14, BLACK, 0, -.25, .1], [.24, .24, .2, 0xff4a3a, 0, 0, 1]],
    cluster: [[.56, .56, 1.3, 0x3a4a6a], [.18, .18, .2, YELLOW, .14, .14, .7], [.18, .18, .2, YELLOW, -.14, .14, .7], [.18, .18, .2, YELLOW, .14, -.14, .7], [.18, .18, .2, YELLOW, -.14, -.14, .7]],
    mega: [[.65, .65, 1.1, BLACK], [.8, .8, .3, YELLOW, 0, 0, .6], [.5, .5, .4, 0xff4a3a, 0, 0, .9]],
    laser: [[.3, .4, 1.2, WHITE], [.14, .14, .8, 0xff2a6a, 0, 0, .9], [.4, .1, .5, TEAL, 0, .26, 0], [.3, .3, .12, 0xff7aa8, 0, 0, 1.3]],
    meteor: [[.3, .3, 1.1, 0x7a3a1a], [.7, .5, .3, 0xff8a1a, 0, 0, .7], [.35, .35, .3, YELLOW, 0, 0, .9]],
    hole: [[.55, .55, 1, 0x46217a], [.75, .75, .2, 0xb36bff, 0, 0, .55], [.35, .35, .35, 0x0a0014, 0, 0, .75]],
  };
  return shape(parts[id]);
}

export function makePlayer() {
  const leg = x => {
    const g = group(inked([[.34, .7, .42, DARK, 0, -.35, 0], [.36, .16, .52, BLACK, 0, -.66, .05]]));
    g.position.set(x, .74, 0);
    return g;
  };
  const legs = [leg(-.2), leg(.2)];
  const body = inked(
    [[.82, .72, .48, GREEN, 0, 1.11, 0], [.84, .12, .5, BLACK, 0, .8, 0], [.3, .3, .06, LIME, 0, 1.18, .26],
     [.2, .6, .26, GREEN, -.52, 1.1, 0], [.2, .22, .2, YELLOW, -.52, .7, .06], [.2, .26, .66, GREEN, .52, 1.3, .2], [.2, .22, .22, YELLOW, .52, 1.3, .6],
     [.1, .1, .04, BLACK, -.12, 1.76, .29], [.1, .1, .04, BLACK, .12, 1.76, .29], [.26, .06, .04, BLACK, 0, 1.6, .29],
     [.66, .26, .66, GREEN, 0, 1.99, 0], [.66, .1, .3, DARK, 0, 1.88, .38]],
    [tint(new THREE.CylinderGeometry(.29, .29, .46, 12).translate(0, 1.7, 0), YELLOW), stud(GREEN, 0, 2.12, 0, .17)]);
  const hand = new THREE.Group();
  hand.position.set(.62, 1.55, .15);
  const g = group(body, ...legs, hand);
  return { group: g, legs, hand };
}

export function makeMonster(color = GREEN, accent = LIME) {
  const body = inked(
    [[2.6, .7, 5, color, 0, 2.3, 0], [2.7, .2, 5.1, accent, 0, 2.62, 0], [2.4, 1.3, 2.2, color, 0, 3.3, -.3], [2.5, .2, 2.3, BLACK, 0, 4.05, -.3],
     [2.1, .7, .1, 0x8fdcff, 0, 3.45, .82], [.1, .7, 1.6, 0x8fdcff, 1.21, 3.45, -.3], [.1, .7, 1.6, 0x8fdcff, -1.21, 3.45, -.3],
     [1.9, .55, .1, BLACK, 0, 2.3, 2.52], [.45, .35, .12, YELLOW, .95, 2.4, 2.53], [.45, .35, .12, YELLOW, -.95, 2.4, 2.53],
     [1.6, .4, 4, BLACK, 0, 1.7, 0], [3.6, .25, .3, GREY, 0, 1.4, 1.9], [3.6, .25, .3, GREY, 0, 1.4, -1.9],
     [.25, 1, .25, GREY, 1.1, 1.9, 1.9], [.25, 1, .25, GREY, -1.1, 1.9, 1.9], [.25, 1, .25, GREY, 1.1, 1.9, -1.9], [.25, 1, .25, GREY, -1.1, 1.9, -1.9],
     [.3, .9, .3, GREY, .9, 3.3, -1.7], [.3, .9, .3, GREY, -.9, 3.3, -1.7]],
    [-.75, -.25, .25, .75].map(x => stud(YELLOW, x, 4.15, .5, .2)).concat([stud(accent, .6, 2.72, 1.6, .25), stud(accent, -.6, 2.72, 1.6, .25)]));
  const g = group(body);
  return { group: g, wheels: wheels(g, 1.35, 1.1, 1.95, 1.9, accent), radius: 1.35 };
}

export function makeRacer() {
  const body = inked(
    [[2.1, .5, 4.2, WHITE, 0, .75, 0], [1.7, .25, 1.2, WHITE, 0, 1.1, 1.4], [1.5, .2, .8, WHITE, 0, .85, 2.3],
     [1.6, .5, 1.6, BLACK, 0, 1.25, -.2], [1.4, .16, 1, WHITE, 0, 1.58, -.4], [2.14, .3, 1.4, BLACK, 0, .7, -.5],
     [2.2, .12, .6, BLACK, 0, 1.75, -2], [.14, .6, .3, BLACK, .8, 1.4, -2], [.14, .6, .3, BLACK, -.8, 1.4, -2],
     [1.6, .3, .1, 0x44464f, 0, .7, 2.12], [.4, .12, .12, LIME, .75, .95, 2.1], [.4, .12, .12, LIME, -.75, .95, 2.1],
     [.4, .15, .1, 0xff3a3a, .7, .9, -2.12], [.4, .15, .1, 0xff3a3a, -.7, .9, -2.12]],
    [stud(WHITE, .45, 1.2, 1.4), stud(WHITE, -.45, 1.2, 1.4), stud(GREY, 0, 1.66, -.4)]);
  const g = group(body);
  return { group: g, wheels: wheels(g, .62, .5, 1.12, 1.45, LIME), radius: .62 };
}

/** Modelled on the teal, pink and black brick jet. Nose towards +z. */
export function makeJet() {
  const boxes = [
    [1.5, .8, 4.6, GREY, 0, 1.3, -.2], [1.1, .6, 1.2, GREY, 0, 1.25, 2.5], [.9, .55, .8, BLACK, 0, 1.2, 3.45], [.55, .4, .7, BLACK, 0, 1.15, 4.15], [.25, .25, .3, BLACK, 0, 1.15, 4.65],
    [1.54, .16, 4.6, PINK, 0, 1.02, -.2], [1.14, .14, 1.2, TEAL, 0, 1.12, 2.5],
    [.34, .34, 4.2, TEAL, .82, 1.62, -.6], [.34, .34, 4.2, TEAL, -.82, 1.62, -.6],
    [1, .45, 1.6, 0x565b66, 0, 1.85, -1.5], [.7, .3, .7, BLACK, 0, 1.85, -2.6],
  ];
  for (let i = 0; i < 6; i++) for (const s of [1, -1]) boxes.push([.14, .03, .42, BLACK, s * .82, 1.8, 1.1 - i * .62, .6 * s]);
  const studs = [];
  // Delta wings out of black plates, stepped, with their studs.
  [1.9, 1.55, 1.2, .85, .5].forEach((len, i) => {
    const x = 1.25 + i * .5, z = -.7 - i * .36;
    for (const s of [1, -1]) {
      boxes.push([.5, .18, len, BLACK, s * x, 1.3, z]);
      for (let k = 0; k < Math.round(len / .4); k++) studs.push(stud(0x33343d, s * x, 1.39, z - len / 2 + .22 + k * .4, .14));
    }
  });
  for (const s of [1, -1]) {
    // tail fins: teal frame, black middle, leaning back and out
    for (let i = 0; i < 4; i++) {
      boxes.push([.16, .36, 1.2 - i * .22, TEAL, s * (.82 + i * .12), 1.95 + i * .34, -2.1 - i * .26]);
      if (i && i < 3) boxes.push([.19, .3, .5, BLACK, s * (.82 + i * .12), 1.95 + i * .34, -2.1 - i * .26]);
    }
    boxes.push([1.1, .14, .9, PINK, s * 1.35, 1.2, -2.7], [.7, .14, .6, PINK, s * 2, 1.2, -3.05]);
    boxes.push([.3, .5, .9, TEAL, s * .95, 1.25, .9]);
  }
  boxes.push([.34, .34, .1, YELLOW, 0, 1.95, .9], [.5, .3, .4, BLACK, 0, 1.75, .9], [.08, .06, .02, BLACK, .08, 2, .96], [.08, .06, .02, BLACK, -.08, 2, .96]);
  for (const [x, z] of [[0, 2.6], [1, -1], [-1, -1]]) boxes.push([.1, .7, .1, GREY, x, .6, z], [.22, .5, .5, BLACK, x, .25, z]);
  const body = inked(boxes, studs);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.scale.set(.62, .8, 1.5);
  canopy.position.set(0, 1.68, .8);
  const flame = new THREE.Group();
  for (const [r, len, c] of [[.42, 2.6, 0xff7a10], [.24, 1.8, 0xffe14a]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, len, 8).rotateX(-Math.PI / 2).translate(0, 0, -len / 2), new THREE.MeshBasicMaterial({ color: c }));
    flame.add(cone);
  }
  flame.position.set(0, 1.85, -2.95);
  const g = group(body, canopy, flame);
  return { group: g, flame, wheels: [], radius: 1 };
}

export function makeCar(kind, color) {
  if (kind === 'bigfoot') {
    const m = makeMonster(0x9b59d0, YELLOW);
    m.group.scale.setScalar(.72);
    return m;
  }
  let boxes, x = 1, z = 1.1;
  if (kind === 'bus') {
    boxes = [[2.1, 1.9, 5, color, 0, 1.6, 0], [2.14, .6, 4.4, 0x9fe3ff, 0, 1.95, -.1], [2.2, .15, 5.1, WHITE, 0, 2.6, 0], [1.9, .7, .1, 0x9fe3ff, 0, 1.9, 2.52]];
    z = 1.6;
  } else if (kind === 'icecream') {
    boxes = [[2, 1.7, 2.6, WHITE, 0, 1.6, -.6], [1.9, 1.1, 1.2, 0xff8ac2, 0, 1.25, 1.3], [1.7, .5, .1, 0x9fe3ff, 0, 1.55, 1.92], [2.04, .35, 2.62, 0xff8ac2, 0, 1.1, -.6],
      [.6, .5, .6, 0xd99a4e, 0, 2.7, -.6], [.9, .6, .9, 0xff9ecb, 0, 3.2, -.6], [.6, .4, .6, WHITE, 0, 3.65, -.6], [.2, .2, .2, 0xff2a3a, 0, 3.95, -.6]];
  } else {
    boxes = [[1.9, .65, 3.4, color, 0, .85, 0], [1.7, .65, 1.7, color, 0, 1.45, -.25], [1.74, .42, 1.4, 0x9fe3ff, 0, 1.5, -.25], [1.5, .42, 1.74, 0x9fe3ff, 0, 1.5, -.25],
      [1.75, .14, 1.75, color, 0, 1.82, -.25]];
  }
  const half = kind === 'bus' ? 2.5 : 1.75;
  boxes.push([.35, .22, .1, 0xfff3a0, .65, .95, half + .02], [.35, .22, .1, 0xfff3a0, -.65, .95, half + .02], [.35, .2, .1, 0xff3a3a, .65, .95, -half - .02], [.35, .2, .1, 0xff3a3a, -.65, .95, -half - .02]);
  const g = group(inked(boxes));
  return { group: g, wheels: wheels(g, .48, .36, x, z, 0xc8ccd4), radius: .48 };
}

const dummy = new THREE.Object3D();
export function treeMatrix(t, i) {
  dummy.position.set(t.x, 0, t.z); dummy.rotation.y = i * 1.7; dummy.scale.setScalar(t.s); dummy.updateMatrix();
  return dummy.matrix;
}

/** All trees in one batch; a felled tree is simply shrunk away. */
export function makeTrees(trees) {
  const geometry = mergeGeometries([
    box([.45, 2, .45, 0x7a4a26, 0, 1, 0]),
    box([2.2, 1.1, 2.2, 0x2f9e44, 0, 2.3, 0]), box([1.6, .9, 1.6, 0x45bd52, .15, 3.2, -.1]), box([.9, .7, .9, 0x6fd45c, -.1, 3.9, .1]),
    box([.8, .7, .8, 0x45bd52, .95, 2.9, .5]),
    stud(0x6fd45c, -.6, 2.85, .6), stud(0x6fd45c, .2, 4.25, .1), stud(0x6fd45c, -.6, 2.85, -.6),
  ]);
  const mesh = new THREE.InstancedMesh(geometry, paint, trees.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  trees.forEach((t, i) => mesh.setMatrixAt(i, treeMatrix(t, i)));
  return mesh;
}

/** A big green brick dinosaur. Feet on the ground, nose towards +z. */
export function makeDino() {
  const part = (boxes, studs, x, y, z) => { const g = group(inked(boxes, studs)); g.position.set(x, y, z); return g; };
  const legs = [-1.55, 1.55].map(x => part(
    [[1.1, 2.1, 1.7, GREEN, 0, -.8, -.1], [.85, 2, .95, DARK, 0, -2.5, .1], [1.35, .6, 2.1, DARK, 0, -3.7, .55],
     [.3, .3, .4, WHITE, -.42, -3.85, 1.75], [.3, .3, .4, WHITE, 0, -3.85, 1.75], [.3, .3, .4, WHITE, .42, -3.85, 1.75]], [], x, 4, -.2));
  const spikes = [[0, 6.45, 1.1], [0, 6.45, .2], [0, 6.45, -.7], [0, 6.45, -1.6], [0, 5.75, -2.8], [0, 5.1, -4.3], [0, 4.6, -5.6]];
  const body = inked(
    [[3, 2.8, 4.2, GREEN, 0, 5, -.2], [2.2, .7, 3.6, LIME, 0, 3.65, -.1], [2, 2.2, 1.7, GREEN, 0, 6.6, 2], [1.4, 1.8, .3, LIME, 0, 6.1, 2.9],
     [2.2, 1.9, 1.9, GREEN, 0, 4.9, -3], [1.6, 1.4, 1.8, GREEN, 0, 4.4, -4.5], [1, .9, 1.8, GREEN, 0, 4.1, -5.9], [.6, .5, 1.1, DARK, 0, 4, -7.1],
     // head
     [2.5, 1.5, 2.3, GREEN, 0, 8.3, 3.3], [2.2, 1, 1.5, GREEN, 0, 8.05, 5], [.34, .24, .2, BLACK, .6, 8.45, 5.8], [.34, .24, .2, BLACK, -.6, 8.45, 5.8],
     [.2, .7, .8, WHITE, 1.28, 8.6, 3.7], [.2, .7, .8, WHITE, -1.28, 8.6, 3.7], [.22, .4, .4, BLACK, 1.33, 8.55, 3.9], [.22, .4, .4, BLACK, -1.33, 8.55, 3.9],
     [.5, .35, 1, DARK, 1.05, 9.15, 3.7], [.5, .35, 1, DARK, -1.05, 9.15, 3.7],
     // little arms
     [.5, 1.3, .55, DARK, 1.72, 4.9, 1.4], [.5, .5, 1.1, DARK, 1.72, 4.3, 1.9], [.5, 1.3, .55, DARK, -1.72, 4.9, 1.4], [.5, .5, 1.1, DARK, -1.72, 4.3, 1.9],
     ...spikes.map(([x, y, z]) => [.4, .55, .55, YELLOW, x, y + .15, z]),
     ...[-.85, -.42, 0, .42, .85].map(x => [.24, .42, .2, WHITE, x, 7.4, 5.6])],
    [stud(LIME, .7, 9.05, 3, .25), stud(LIME, -.7, 9.05, 3, .25), stud(LIME, .9, 6.4, .6, .3), stud(LIME, -.9, 6.4, .6, .3), stud(LIME, .9, 6.4, -1, .3), stud(LIME, -.9, 6.4, -1, .3)]);
  const jaw = part([[2, .5, 3, DARK, 0, -.25, 1.5], [1.7, .1, 2.6, 0xff5a7a, 0, .03, 1.5], [.2, .3, .2, WHITE, .75, .2, 2.85], [.2, .3, .2, WHITE, -.75, .2, 2.85], [.2, .3, .2, WHITE, 0, .2, 2.85]], [], 0, 7.15, 2.7);
  return { group: group(body, jaw, ...legs), legs, jaw, wheels: [], radius: 1 };
}

/** A green rescue helicopter with a big magnet on a cable. Nose towards +z. */
export function makeHeli() {
  const body = inked(
    [[2.2, 1.7, 3.2, GREEN, 0, 1.6, .2], [1.8, .9, .9, 0x8fdcff, 0, 1.85, 2.2], [2.24, .3, 3.24, LIME, 0, 1.05, .2], [.6, .6, 3.4, GREEN, 0, 1.9, -3], [.18, 1.7, .8, LIME, 0, 2.6, -4.5], [1.8, .15, .5, DARK, 0, 1.9, -3.9],
     [.5, .5, .5, BLACK, 0, 2.7, .2], [.2, .2, 3.6, GREY, 1.1, .1, .3], [.2, .2, 3.6, GREY, -1.1, .1, .3], [.16, .7, .16, GREY, 1, .5, 1.2], [.16, .7, .16, GREY, -1, .5, 1.2], [.16, .7, .16, GREY, 1, .5, -.8], [.16, .7, .16, GREY, -1, .5, -.8]],
    [stud(YELLOW, .6, 2.45, .9, .22), stud(YELLOW, -.6, 2.45, .9, .22)]);
  const rotor = group(shape([[9, .1, .45, BLACK], [.45, .1, 9, BLACK], [.8, .2, .8, YELLOW]]));
  rotor.position.set(0, 3.1, .2);
  const tail = group(shape([[.1, 2.2, .25, BLACK], [.1, .25, 2.2, BLACK]]));
  tail.position.set(.45, 2.2, -4.5);
  const cable = shape([[.14, 1, .14, BLACK, 0, -.5, 0]]);
  const magnet = shape([[1.4, .35, 1.4, 0xd9453a], [.8, .3, .8, GREY, 0, .3, 0]]);
  cable.position.set(0, .8, .2);
  return { group: group(body, rotor, tail, cable, magnet), rotor, tail, cable, magnet, wheels: [], radius: 1 };
}

export function makeFireEngine() {
  const RED = 0xe0342a;
  const body = inked(
    [[2.6, 1.3, 6.2, RED, 0, 1.6, -.2], [2.6, 1.3, 1.9, RED, 0, 2.85, 1.95], [2.3, .7, .1, 0x8fdcff, 0, 3.05, 2.92], [2.66, .7, 1.2, 0x8fdcff, 0, 3, 1.95], [2.66, .25, 6.3, WHITE, 0, 1.75, -.2],
     [2.2, .5, .3, GREY, 0, 1.05, 2.95], [.45, .3, .1, YELLOW, .8, 1.55, 2.93], [.45, .3, .1, YELLOW, -.8, 1.55, 2.93],
     [.18, .18, 4.4, 0xc8ccd6, .65, 2.65, -1], [.18, .18, 4.4, 0xc8ccd6, -.65, 2.65, -1],
     ...[-2.9, -2.1, -1.3, -.5, .3].map(z => [1.3, .14, .18, 0xc8ccd6, 0, 2.65, z])],
    []);
  const turret = group(shape([[1, .5, 1, GREY, 0, .25, 0], [.45, .45, 1.9, BLACK, 0, .7, .8], [.62, .62, .35, YELLOW, 0, .7, 1.75]]));
  turret.position.set(0, 3.5, .6);
  const lamp = (x, color) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.6, .35, .6), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, 3.68, 2.3);
    return m;
  };
  const lamps = [lamp(.75, 0x3f7bff), lamp(-.75, 0xff3a3a)];
  const g = group(body, turret, ...lamps);
  return { group: g, turret, lamps, wheels: wheels(g, .85, .7, 1.35, 2.1, 0xc8ccd4), radius: .85 };
}

export const CRATE_COLORS = { cluster: 0xffd23a, mega: 0xff5a3a, laser: 0xff4a9a, meteor: 0xff9a2a, hole: 0xb36bff };

export function makeCrate(id) {
  const crate = shape([[1.5, 1.5, 1.5, GREEN], [1.62, .2, 1.62, LIME, 0, .66, 0], [1.62, .2, 1.62, LIME, 0, -.66, 0]], [stud(LIME, .35, .76, .35, .2), stud(LIME, -.35, .76, -.35, .2), stud(LIME, .35, .76, -.35, .2), stud(LIME, -.35, .76, .35, .2)]);
  const item = makeLauncher(id);
  item.position.y = 2;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 26, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: CRATE_COLORS[id], transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 13;
  return { group: group(crate, item, beam), crate, item };
}

export function makeMarker() {
  const m = new THREE.Mesh(new THREE.ConeGeometry(.7, 1.3, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: LIME }));
  return m;
}
