// The street grid: square blocks with a street between each.
export const BLOCK = 24, ROAD = 10, N = 7, CELL = BLOCK + ROAD;
export const SIZE = N * BLOCK + (N + 1) * ROAD;
/** Middle line of each street, the same for both directions. */
export const ROADS = Array.from({ length: N + 1 }, (_, i) => i * CELL + ROAD / 2);
export const RIVER_ROW = 3;
