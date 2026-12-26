// The elevated railway: a square loop that runs above the middle of four streets. No graphics here.
import { N, ROADS, CELL } from './grid.js';
import { WALL, TRIM } from './voxels.js';

export const DECK = 7; // the layer of bricks the trains run on
const A = ROADS[1], B = ROADS[N - 1], SIDE = B - A;
export const LOOP = SIDE * 4;
export const SPAN = CELL / 2; // each pillar carries this much deck

/** Where on the map a distance round the loop is. */
export function railPoint(s) {
  s = ((s % LOOP) + LOOP) % LOOP;
  const side = Math.floor(s / SIDE), t = s - side * SIDE;
  if (side === 0) return { x: A + t, z: A, yaw: Math.PI / 2 };
  if (side === 1) return { x: B, z: A + t, yaw: 0 };
  if (side === 2) return { x: B - t, z: B, yaw: -Math.PI / 2 };
  return { x: A, z: B - t, yaw: Math.PI };
}

/** Builds the viaduct out of bricks, one piece per pillar so that each can fall on its own. */
export function buildViaduct(world) {
  for (let k = 0; k < LOOP / SPAN; k++) {
    const b = world.addBuilding({ kind: 'rail', color: 0x8b909c });
    const mid = railPoint(k * SPAN + SPAN / 2), flat = mid.z === A || mid.z === B;
    const px = flat ? Math.floor(mid.x) : mid.x, pz = flat ? mid.z : Math.floor(mid.z);
    for (let y = 0; y < DECK; y++) for (const dx of [-1, 0]) for (const dz of [-1, 0]) world.put(b, px + dx, y, pz + dz, WALL, y === DECK - 1 ? 0x6d7280 : 0x9da3ae);
    for (let t = 0; t <= SPAN; t += .5) {
      const p = railPoint(k * SPAN + t), along = p.z === A || p.z === B;
      for (let off = -2; off < 2; off++) {
        const x = Math.floor(along ? p.x : p.x + off), z = Math.floor(along ? p.z + off : p.z);
        const edge = off === -2 || off === 1;
        world.put(b, x, DECK, z, TRIM, edge ? 0xc8ccd6 : (along ? x : z) % 2 ? 0x5a3b28 : 0x3a3d46);
      }
    }
  }
}
