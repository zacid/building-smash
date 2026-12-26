// Lays out the city: streets, towers, apartment blocks, parks and the river. No graphics here.
import { VoxelWorld, WALL, GLASS, FLOOR, TRIM } from './voxels.js';

export const BLOCK = 24, ROAD = 10, N = 5, CELL = BLOCK + ROAD;
export const SIZE = N * BLOCK + (N + 1) * ROAD;
export const HEIGHT = 56;
export const RIVER_ROW = 2;
export const WATER = { z0: ROAD + RIVER_ROW * CELL + 3, z1: ROAD + RIVER_ROW * CELL + BLOCK - 3 };
/** Middle line of each street, the same for both directions. */
export const ROADS = Array.from({ length: N + 1 }, (_, i) => i * CELL + ROAD / 2);

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TOWER = [0x4f8fd6, 0x8a9bb8, 0x52b5a5, 0xd9dde6, 0x6c6fc4, 0xc98b5e];
const FLATS = [0xc9553d, 0xe08a4f, 0xe8c15a, 0xd97a8c, 0x9a6bbd, 0xe9e2d0, 0x6fae5c, 0x5b8fb9];

export function generateCity(seed = 1) {
  const r = rng(seed);
  const pick = a => a[Math.floor(r() * a.length)];
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const world = new VoxelWorld(SIZE, HEIGHT, SIZE);
  const blocks = [], trees = [];

  for (let bz = 0; bz < N; bz++) for (let bx = 0; bx < N; bx++) {
    const x0 = ROAD + bx * CELL, z0 = ROAD + bz * CELL;
    let kind;
    if (bz === RIVER_ROW) kind = 'river';
    else if ((bx === 0 && bz === 1) || (bx === 3 && bz === 3) || (bx === 4 && bz === 0) || (bx === 1 && bz === 4)) kind = 'park';
    else if (bx >= 1 && bx <= 3 && bz <= 1) kind = 'towers';
    else kind = 'flats';
    blocks.push({ kind, x0, z0, bx, bz });

    if (kind === 'river') {
      for (let x = x0 + 2; x < x0 + BLOCK - 1; x += 6) {
        trees.push({ x: x + r() * 2, z: z0 + 1.4, s: .8 + r() * .3 });
        trees.push({ x: x + r() * 2, z: z0 + BLOCK - 1.4, s: .8 + r() * .3 });
      }
    } else if (kind === 'park') {
      for (let gz = 0; gz < 4; gz++) for (let gx = 0; gx < 4; gx++) {
        const x = x0 + 3 + gx * 6 + r() * 2 - 1, z = z0 + 3 + gz * 6 + r() * 2 - 1;
        // Keep the two paths and the pond in the middle free.
        if (Math.abs(x - x0 - BLOCK / 2) < 3 || Math.abs(z - z0 - BLOCK / 2) < 3) continue;
        trees.push({ x, z, s: .9 + r() * .6 });
      }
    } else if (kind === 'towers') {
      if (r() < .45) tower(x0 + 5, z0 + 5, int(12, 14), int(12, 14), int(9, 12));
      else for (const [ox, oz] of [[2, 2], [14, 2], [2, 14], [14, 14]])
        tower(x0 + ox, z0 + oz, int(7, 8), int(7, 8), int(5, 10));
    } else {
      if (r() < .5) for (const oz of [2, 14]) flats(x0 + 2, z0 + oz, 20, int(7, 8), int(3, 5));
      else for (const [ox, oz] of [[2, 2], [14, 2], [2, 14], [14, 14]]) flats(x0 + ox, z0 + oz, 8, 8, int(2, 4));
    }
  }

  // Green belt around the city.
  for (let i = -6; i <= SIZE + 6; i += 7) for (const [x, z] of [[i, -5], [i, SIZE + 5], [-5, i], [SIZE + 5, i]])
    if (!(z > WATER.z0 - 2 && z < WATER.z1 + 2)) trees.push({ x: x + r() * 2 - 1, z: z + r() * 2 - 1, s: 1 + r() * .8 });

  world.seal();
  return { world, blocks, trees };

  function tower(x0, z0, w, d, storeys) {
    const color = pick(TOWER), h = Math.min(HEIGHT - 4, storeys * 4);
    const b = world.addBuilding({ kind: 'tower', x0, z0, w, d, h, color });
    shell(b, x0, z0, w, d, h, 4, (edge, y) => (y % 4 === 0 || edge % 3 === 0 ? [WALL, color] : [GLASS, 0x9fe3ff]));
    ring(b, x0, z0, w, d, h, 0xf4f4f4);
    // A crown and a mast, so the skyline is not all flat.
    for (let y = h + 1; y < h + 4; y++) world.put(b, x0 + (w >> 1), y, z0 + (d >> 1), TRIM, 0xff5a4d);
  }

  function flats(x0, z0, w, d, storeys) {
    const color = pick(FLATS), h = storeys * 4;
    const b = world.addBuilding({ kind: 'flats', x0, z0, w, d, h, color });
    shell(b, x0, z0, w, d, h, 4, (edge, y) => {
      if (y < 3 && edge === (w >> 1)) return [TRIM, 0x6b3f2a]; // door
      const window = (y % 4 === 1 || y % 4 === 2) && edge % 3 !== 0;
      return window ? [GLASS, 0xbfe9ff] : [WALL, color];
    });
    ring(b, x0, z0, w, d, h, 0x8a3b32);
  }

  function shell(b, x0, z0, w, d, h, storey, face) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
      const ex = x === 0 || x === w - 1, ez = z === 0 || z === d - 1;
      if (ex || ez) {
        const [type, c] = ex && ez ? [WALL, b.color] : face(ex ? z : x, y);
        world.put(b, x0 + x, y, z0 + z, type, c);
      } else if (y % storey === storey - 1) world.put(b, x0 + x, y, z0 + z, FLOOR, 0xb9b4ac);
    }
  }

  function ring(b, x0, z0, w, d, y, color) {
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++)
      world.put(b, x0 + x, y, z0 + z, x === 0 || z === 0 || x === w - 1 || z === d - 1 ? TRIM : FLOOR,
        x === 0 || z === 0 || x === w - 1 || z === d - 1 ? color : 0x77726c);
  }
}
