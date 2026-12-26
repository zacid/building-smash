// Lays out the city: streets, towers, apartment blocks, parks and the river. No graphics here.
import { VoxelWorld, WALL, GLASS, FLOOR, TRIM } from './voxels.js';
import { buildViaduct } from './rail.js';
import { BLOCK, ROAD, N, CELL, SIZE, ROADS, RIVER_ROW } from './grid.js';
export { BLOCK, ROAD, N, CELL, SIZE, ROADS, RIVER_ROW };

export const HEIGHT = 56;
/** Blocks with a purpose, as "bx,bz". The rest become towers or flats. */
const SPECIAL = {
  '0,0': 'yard',
  '0,1': 'park', '6,0': 'park', '1,4': 'park', '4,5': 'park', '0,6': 'park', '6,4': 'park',
  '2,4': 'zoo:elephant', '3,4': 'zoo:giraffe', '2,5': 'zoo:lion', '3,5': 'zoo:penguin',
  '5,1': 'funfair', '5,4': 'stadium', '1,2': 'petrol', '5,5': 'petrol',
};
export const WATER = { z0: ROAD + RIVER_ROW * CELL + 3, z1: ROAD + RIVER_ROW * CELL + BLOCK - 3 };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TOWER = [0x3b8ee8, 0x6f95e8, 0x27c0aa, 0xf1e4c8, 0x7d68e0, 0xe8914a];
const FLATS = [0xc9553d, 0xe08a4f, 0xe8c15a, 0xd97a8c, 0x9a6bbd, 0xe9e2d0, 0x6fae5c, 0x5b8fb9];

export function generateCity(seed = 1) {
  const r = rng(seed);
  const pick = a => a[Math.floor(r() * a.length)];
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const world = new VoxelWorld(SIZE, HEIGHT, SIZE);
  const blocks = [], trees = [];

  for (let bz = 0; bz < N; bz++) for (let bx = 0; bx < N; bx++) {
    const x0 = ROAD + bx * CELL, z0 = ROAD + bz * CELL;
    let kind, animal;
    if (bz === RIVER_ROW) kind = 'river';
    else if (SPECIAL[`${bx},${bz}`]) [kind, animal] = SPECIAL[`${bx},${bz}`].split(':');
    else if (bx >= 2 && bx <= 4 && bz <= 2) kind = 'towers';
    else kind = 'flats';
    const block = { kind, animal, x0, z0, bx, bz };
    blocks.push(block);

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
    } else if (kind === 'zoo') zoo(block);
    else if (kind === 'funfair') funfair(block);
    else if (kind === 'stadium') stadium(x0, z0);
    else if (kind === 'petrol') petrol(x0, z0);
    else if (kind === 'yard') yard(x0, z0);
    else {
      if (r() < .5) for (const oz of [2, 14]) flats(x0 + 2, z0 + oz, 20, int(7, 8), int(3, 5));
      else for (const [ox, oz] of [[2, 2], [14, 2], [2, 14], [14, 14]]) flats(x0 + ox, z0 + oz, 8, 8, int(2, 4));
    }
  }

  buildViaduct(world);

  // Green belt around the city.
  for (let i = -6; i <= SIZE + 6; i += 7) for (const [x, z] of [[i, -5], [i, SIZE + 5], [-5, i], [SIZE + 5, i]])
    if (!(z > WATER.z0 - 2 && z < WATER.z1 + 2)) trees.push({ x: x + r() * 2 - 1, z: z + r() * 2 - 1, s: 1 + r() * .8 });

  world.seal();
  return { world, blocks, trees };

  /** A pen with a brick fence; each side stands on its own so the animals can be let out. */
  function zoo(block) {
    const { x0, z0 } = block;
    block.fences = [];
    for (let side = 0; side < 4; side++) {
      const b = world.addBuilding({ kind: 'fence', color: 0xb5793f });
      block.fences.push(b.id);
      for (let i = 2; i <= 21; i++) {
        if (side === 0 && i >= 10 && i <= 13) continue; // the gate
        const [x, z] = [[x0 + i, z0 + 2], [x0 + 21, z0 + i], [x0 + i, z0 + 21], [x0 + 2, z0 + i]][side];
        if (i % 3 === 2 || i === 21) { world.put(b, x, 0, z, WALL, 0x8a5a2e); world.put(b, x, 1, z, WALL, 0x8a5a2e); }
        world.put(b, x, 2, z, TRIM, 0xd9a05a);
      }
    }
    // Two tall posts and a bright beam over the gate.
    const gate = world.addBuilding({ kind: 'gate', color: 0x2fd04a });
    for (let y = 0; y < 6; y++) for (const x of [9, 14]) world.put(gate, x0 + x, y, z0 + 1, WALL, 0x2fd04a);
    for (let x = 9; x <= 14; x++) world.put(gate, x0 + x, 6, z0 + 1, TRIM, x % 2 ? 0xffd23a : 0xff5a3a);
  }

  /** The two legs that hold up the big wheel. */
  function funfair(block) {
    const cx = block.x0 + 12, cz = block.z0 + 12;
    const b = world.addBuilding({ kind: 'stand', color: 0xf4f4f4 });
    for (let y = 0; y < 14; y++) for (const z of [cz - 3, cz + 2]) for (const x of [cx - 1, cx]) world.put(b, x, y, z, WALL, y % 2 ? 0xff5a4d : 0xf4f4f4);
    block.wheel = { x: cx, y: 13, z: cz, stand: b.id };
    for (const [ox, oz, c] of [[2, 2, 0xff5ab0], [17, 2, 0x4ad8ff], [2, 17, 0xffd23a], [17, 17, 0xa6ff2e]]) {
      const tent = world.addBuilding({ kind: 'tent', color: c });
      for (let y = 0; y < 3; y++) shellRing(tent, block.x0 + ox, block.z0 + oz, 5, 5, y, i => (i % 2 ? c : 0xf4f4f4));
      for (let y = 3; y < 6; y++) { const k = y - 3; for (let x = k; x < 5 - k; x++) for (let z = k; z < 5 - k; z++) world.put(tent, block.x0 + ox + x, y, block.z0 + oz + z, TRIM, (x + z) % 2 ? c : 0xf4f4f4); }
    }
  }

  /** Four stands of stepped seats round a pitch. */
  function stadium(x0, z0) {
    const seats = [0x2fd04a, 0xf4f4f4, 0x3b8ee8, 0xffd23a];
    for (let side = 0; side < 4; side++) {
      const b = world.addBuilding({ kind: 'stadium', color: seats[side] });
      for (let row = 0; row < 4; row++) for (let i = 4; i < 20; i++) {
        const d = 4 - row, [x, z] = [[i, d], [23 - d, i], [i, 23 - d], [d, i]][side];
        for (let y = 0; y <= row; y++) world.put(b, x0 + x, y, z0 + z, y === row ? TRIM : WALL, y === row ? seats[(row + side) % 4] : 0xb9b4ac);
      }
      const [lx, lz] = [[1, 1], [22, 1], [22, 22], [1, 22]][side];
      for (let y = 0; y < 12; y++) world.put(b, x0 + lx, y, z0 + lz, WALL, 0x8a909c);
      for (let k = -1; k <= 1; k++) world.put(b, x0 + lx + k, 12, z0 + lz, TRIM, 0xfff3a0);
    }
  }

  /** The fire station. The yard in front of it is left clear for the engine and the helicopter. */
  function yard(x0, z0) {
    const b = world.addBuilding({ kind: 'station', color: 0xd9362b });
    shell(b, x0 + 2, z0 + 2, 20, 7, 8, 4, (edge, y) => {
      if (y < 3 && ((edge > 2 && edge < 8) || (edge > 11 && edge < 17))) return [TRIM, y === 2 ? 0xf4f4f4 : 0x3a3f4c]; // big doors
      return y > 4 && y < 7 && edge % 3 ? [GLASS, 0xbfe9ff] : [WALL, 0xd9362b];
    });
    ring(b, x0 + 2, z0 + 2, 20, 7, 8, 0xf4f4f4);
    for (let y = 9; y < 12; y++) world.put(b, x0 + 4, y, z0 + 4, TRIM, y === 11 ? 0xffd23a : 0xf4f4f4);
  }

  /** A shop, a canopy and three pumps that go off with a very big bang. */
  function petrol(x0, z0) {
    const shop = world.addBuilding({ kind: 'flats', color: 0xf4f4f4 });
    shell(shop, x0 + 3, z0 + 15, 18, 6, 4, 4, (edge, y) => (y === 1 || y === 2) && edge % 3 ? [GLASS, 0xbfe9ff] : [WALL, 0xf4f4f4]);
    ring(shop, x0 + 3, z0 + 15, 18, 6, 4, 0x2fd04a);
    const roof = world.addBuilding({ kind: 'canopy', color: 0x2fd04a });
    for (const x of [5, 18]) for (const z of [4, 10]) for (let y = 0; y < 5; y++) world.put(roof, x0 + x, y, z0 + z, WALL, 0xd9dde6);
    ring(roof, x0 + 4, z0 + 3, 16, 9, 5, 0x2fd04a);
    for (const x of [8, 12, 16]) {
      const pump = world.addBuilding({ kind: 'pump', color: 0xff3a3a });
      for (let y = 0; y < 2; y++) for (const dz of [0, 1]) world.put(pump, x0 + x, y, z0 + 7 + dz, WALL, y ? 0xffd23a : 0xff3a3a);
    }
  }

  function shellRing(b, x0, z0, w, d, y, color) {
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++)
      if (x === 0 || z === 0 || x === w - 1 || z === d - 1) world.put(b, x0 + x, y, z0 + z, WALL, color(x + z));
  }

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
