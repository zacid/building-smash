// Where cars may drive: from crossing to crossing, keeping to the left as in South Africa. No graphics here.
import { N, ROADS } from './city.js';

export const LANE = 2.2;
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** A route is a car's place between two crossings. */
export function newRoute(r) {
  const dir = Math.floor(r() * 4);
  const [dx, dz] = DIRS[dir];
  const i = dx ? (dx > 0 ? Math.floor(r() * N) : 1 + Math.floor(r() * N)) : Math.floor(r() * (N + 1));
  const j = dz ? (dz > 0 ? Math.floor(r() * N) : 1 + Math.floor(r() * N)) : Math.floor(r() * (N + 1));
  return { i, j, dir, s: r() };
}

export function exits(i, j, dir) {
  return [dir, (dir + 1) % 4, (dir + 3) % 4].filter(d => {
    const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
    return ni >= 0 && ni <= N && nj >= 0 && nj <= N;
  });
}

/** Moves a route on by a distance, choosing a turn at each crossing. */
export function advance(route, dist, r) {
  const len = ROADS[1] - ROADS[0];
  route.s += dist / len;
  while (route.s >= 1) {
    route.s -= 1;
    route.i += DIRS[route.dir][0];
    route.j += DIRS[route.dir][1];
    const options = exits(route.i, route.j, route.dir);
    route.dir = options.length && (options[0] !== route.dir || r() > .6)
      ? options[Math.floor(r() * options.length)] : options[0] ?? (route.dir + 2) % 4;
  }
}

export function routePosition(route) {
  const [dx, dz] = DIRS[route.dir];
  const len = ROADS[1] - ROADS[0];
  return {
    x: ROADS[route.i] + dx * route.s * len + dz * LANE,
    z: ROADS[route.j] + dz * route.s * len - dx * LANE,
    yaw: Math.atan2(dx, dz),
  };
}
