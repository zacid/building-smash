// The models for things that live in or move round the city. All face +z and stand on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shape, inked, stud, wheel, GREEN, LIME, DARK, BLACK, GREY, WHITE, YELLOW } from './models.js';
import { WHEEL_R } from '../game/life.js';

const group = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };
const eyes = (x, y, z) => [[.16, .2, .08, BLACK, x, y, z], [.16, .2, .08, BLACK, -x, y, z]];
const legs = (c, x, z, h, w = .4) => [[x, z], [-x, z], [x, -z], [-x, -z]].map(([px, pz]) => [w, h, w, c, px, h / 2, pz]);

const ANIMALS = {
  elephant() {
    const c = 0x9aa3b5, d = 0x7f889a;
    return inked([...legs(d, .75, 1, 1.2, .65), [2.3, 1.8, 3, c, 0, 2.1, 0], [1.6, 1.5, 1.3, c, 0, 2.7, 2], [.25, 1.4, 1.1, d, 1.05, 2.8, 1.7], [.25, 1.4, 1.1, d, -1.05, 2.8, 1.7],
      [.5, 1.3, .5, c, 0, 1.8, 2.8], [.45, .45, .7, c, 0, 1.1, 3.05], [.18, .18, .8, WHITE, .45, 2, 2.9], [.18, .18, .8, WHITE, -.45, 2, 2.9], [.2, .9, .2, d, 0, 2, -1.6], ...eyes(.5, 3, 2.66)]);
  },
  giraffe() {
    const c = 0xffc53a, d = 0xb8702a;
    return inked([...legs(c, .45, .7, 2.2, .35), [1.3, 1.2, 2.1, c, 0, 2.8, 0], [.6, 2.8, .6, c, 0, 4.6, .9], [.8, .7, 1.3, c, 0, 6.2, 1.2], [.18, .5, .18, d, .22, 6.75, .9], [.18, .5, .18, d, -.22, 6.75, .9],
      [.5, .5, .06, d, .2, 3, 1.08], [.06, .5, .6, d, .67, 2.9, -.4], [.06, .4, .5, d, .67, 3.1, .5], [.06, .5, .6, d, -.67, 2.8, .2], [.06, .4, .5, d, -.67, 3.1, -.6], [.64, .35, .35, d, 0, 4.2, .9], [.64, .35, .35, d, 0, 5.2, .9], ...eyes(.25, 6.4, 1.87)]);
  },
  lion() {
    const c = 0xe8a640, d = 0x9a4f1c;
    return inked([...legs(c, .5, .8, .8, .4), [1.3, 1, 2.3, c, 0, 1.3, 0], [1.7, 1.7, .5, d, 0, 2, 1.15], [1.1, 1.1, .7, c, 0, 2, 1.6], [.5, .35, .25, 0xfff0c8, 0, 1.7, 2.05], [.2, .15, .06, BLACK, 0, 1.9, 2.18],
      [.2, .2, 1, c, 0, 1.6, -1.6], [.4, .4, .4, d, 0, 1.6, -2.15], ...eyes(.3, 2.2, 1.96)]);
  },
  penguin() {
    return inked([[.9, 1.3, .7, BLACK, 0, .9, 0], [.65, 1, .1, WHITE, 0, .85, .36], [.8, .65, .7, BLACK, 0, 1.85, 0], [.3, .18, .35, 0xff8a1a, 0, 1.75, .5], [.18, .8, .4, BLACK, .55, 1, 0], [.18, .8, .4, BLACK, -.55, 1, 0],
      [.3, .2, .6, 0xff8a1a, .25, .1, .1], [.3, .2, .6, 0xff8a1a, -.25, .1, .1], ...eyes(.2, 2, .37)]);
  },
  boat() {
    return inked([[2.4, .8, 5.2, 0xd9453a, 0, .5, 0], [1.6, .7, 1, 0xd9453a, 0, .55, 3], [2.5, .2, 5.3, WHITE, 0, 1, 0], [1.8, 1.1, 1.8, WHITE, 0, 1.65, -.8], [1.84, .4, 1.84, 0x6fd4ff, 0, 1.8, -.8],
      [.5, 1, .5, YELLOW, 0, 2.6, -1.2], [.1, 2, .1, GREY, 0, 2, 1.4], [.08, .6, .9, LIME, 0, 2.7, 1.85]]);
  },
};
export const makeAnimal = kind => group(ANIMALS[kind]());

/** A monkey sitting at (0, y, z). */
function monkey(y) {
  const c = 0x8a5a2e, d = 0xe8c090;
  return inked([[.6, .7, .45, c, 0, y, -.3], [.7, .6, .55, c, 0, y + .7, -.2], [.5, .4, .08, d, 0, y + .65, .1], [.2, .3, .2, c, .46, y + .75, -.2], [.2, .3, .2, c, -.46, y + .75, -.2],
    [.14, .14, .9, c, .35, y, .1], [.14, .14, .9, c, -.35, y, .1], [.18, .8, .18, c, .22, y - .6, -.1], [.18, .8, .18, c, -.22, y - .6, -.1], [.12, .12, .9, c, 0, y - .2, -.9], ...eyes(.14, y + .75, .15)]);
}

function bicycle(color) {
  const frame = inked([[.18, .18, 1.6, color, 0, .9, 0], [.18, .8, .18, color, 0, .95, -.4], [.18, 1, .18, color, 0, 1.05, .7], [1, .18, .18, BLACK, 0, 1.6, .7], [.4, .18, .55, BLACK, 0, 1.4, -.45], [.5, .4, .45, color === GREEN ? LIME : WHITE, 0, 1.2, 1.05]]);
  const wheels = [.95, -.95].map(z => { const w = wheel(.62, .2, WHITE); w.position.set(0, .62, z); return w; });
  return { frame, wheels };
}

export function makeBike() {
  const { frame, wheels } = bicycle(GREEN);
  return { group: group(frame, ...wheels), wheels, radius: .62 };
}

export function makeCycle(color) {
  const { frame, wheels } = bicycle(color);
  const rider = monkey(1.75);
  frame.geometry = mergeGeometries([frame.geometry, rider.geometry]);
  return { group: group(frame, ...wheels), wheels, radius: .62 };
}

/** Engine (i = 0) or carriage; 7 long, sitting on the rails. */
export function makeTrainCar(i) {
  const c = i ? [0, 0x3b8ee8, 0xffd23a, 0xff5ab0][i] : GREEN;
  const boxes = [[2.6, .5, 6.8, BLACK, 0, .55, 0]];
  for (const z of [-2.3, 2.3]) for (const x of [-1.2, 1.2]) boxes.push([.3, .7, 1.2, GREY, x, .35, z]);
  if (i) boxes.push([2.7, 2.2, 6.4, c, 0, 1.9, 0], [2.76, .8, 5.6, 0x9fe3ff, 0, 2.2, 0], [2.8, .3, 6.6, WHITE, 0, 3.15, 0], [2.78, .9, .5, c, 0, 2.2, 0], [2.78, .9, .4, c, 0, 2.2, 1.9], [2.78, .9, .4, c, 0, 2.2, -1.9]);
  else boxes.push([2.2, 1.6, 4, c, 0, 1.6, 1.2], [2.7, 2.8, 2.6, c, 0, 2.2, -2], [2.76, .9, 1.8, 0x9fe3ff, 0, 2.7, -2], [3, .35, 3, LIME, 0, 3.75, -2], [.8, 1.4, .8, BLACK, 0, 3, 2.2], [1, .35, 1, YELLOW, 0, 3.8, 2.2], [.9, .9, .2, YELLOW, 0, 1.7, 3.25], [2.5, .5, .6, 0xd9453a, 0, .8, 3.5]);
  return group(inked(boxes));
}

/** The big wheel: `turn` spins, the outer group tips over when it finally falls. */
export function makeBigWheel() {
  const turn = new THREE.Group(), boxes = [], seats = [];
  const colors = [0xff5a3a, 0xffd23a, 0xa6ff2e, 0x4ad8ff, 0xff5ab0, 0xb36bff, GREEN, 0xff8a1a];
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2, x = Math.cos(a) * WHEEL_R, y = Math.sin(a) * WHEEL_R;
    for (const z of [-1, 1]) boxes.push(new THREE.BoxGeometry(2.3, .45, .45).rotateZ(a + Math.PI / 2).translate(x, y, z));
  }
  for (let i = 0; i < 8; i++) for (const z of [-1, 1]) boxes.push(new THREE.BoxGeometry(WHEEL_R, .25, .25).translate(WHEEL_R / 2, 0, 0).rotateZ(i / 8 * Math.PI * 2).translate(0, 0, z));
  const white = new THREE.MeshLambertMaterial({ color: 0xf4f4f4 });
  const rim = new THREE.Mesh(mergeGeometries(boxes), white);
  rim.castShadow = true;
  turn.add(rim);
  turn.add(shape([[1.2, 1.2, 6, DARK]]));
  for (let i = 0; i < 8; i++) {
    const seat = inked([[2, .3, 1.6, colors[i], 0, -1.6, 0], [2, .8, .2, colors[i], 0, -1.1, .7], [2, .8, .2, colors[i], 0, -1.1, -.7], [2.2, .25, 1.8, WHITE, 0, -.2, 0], [.15, 1.6, .15, GREY, 0, -.8, 0]], [stud(colors[i], 0, -.1, 0, .25)]);
    const a = i / 8 * Math.PI * 2;
    seat.position.set(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 0);
    turn.add(seat);
    seats.push(seat);
  }
  const tip = group(turn);
  return { group: group(tip), tip, turn, seats };
}
