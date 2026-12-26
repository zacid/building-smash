import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelWorld, WALL, EMPTY } from '../src/world/voxels.js';
import { generateCity, SIZE, ROADS, WATER, rng } from '../src/world/city.js';
import { newRoute, advance, routePosition } from '../src/world/streets.js';

function pillar() {
  const w = new VoxelWorld(20, 20, 20);
  const b = w.addBuilding();
  for (let y = 0; y < 12; y++) for (let x = 5; x < 10; x++) for (let z = 5; z < 10; z++)
    if (x === 5 || x === 9 || z === 5 || z === 9) w.put(b, x, y, z, WALL, 0xff0000);
  w.seal();
  return { w, b };
}

test('a small hole does not bring the tower down', () => {
  const { w, b } = pillar();
  const gone = w.explode(5, 4, 7, 1.5);
  assert.ok(gone.length > 0);
  assert.deepEqual(w.collapse(), []);
  assert.equal(b.cells.size, 12 * 16 - gone.length);
});

test('knocking out one side of the base makes the top fall towards that side', () => {
  const { w, b } = pillar();
  w.clearBox(5, 1, 5, 8, 3, 10);
  const falls = w.collapse();
  assert.equal(falls.length, 1);
  assert.ok(falls[0].cells.length > 100);
  assert.ok(falls[0].lean[0] < -.5, `leans to -x, got ${falls[0].lean}`);
  assert.ok([...b.cells].every(i => w.coords(i)[1] <= 1));
  assert.equal(w.total - w.destroyed, b.cells.size);
});

test('a piece cut off from the ground falls', () => {
  const { w } = pillar();
  w.clearBox(0, 6, 0, 20, 7, 20);
  const falls = w.collapse();
  assert.equal(falls.reduce((n, f) => n + f.cells.length, 0), 5 * 16);
});

test('removing the same brick twice counts once', () => {
  const { w } = pillar();
  const i = w.index(5, 0, 5);
  assert.ok(w.remove(i));
  assert.equal(w.remove(i), null);
  assert.equal(w.destroyed, 1);
});

test('raycast hits the near face, from inside or outside the grid', () => {
  const { w } = pillar();
  assert.equal(w.raycast(0, 2.5, 7.5, 1, 0, 0).x, 5);
  assert.equal(w.raycast(-30, 2.5, 7.5, 1, 0, 0).x, 5);
  assert.equal(w.raycast(19, 2.5, 7.5, -1, 0, 0).x, 9);
  assert.equal(w.raycast(7.5, 40, 5.5, 0, -1, 0).y, 11);
  assert.equal(w.raycast(0, 18, 0, 1, 0, 0), null);
});

test('city: buildings stand clear of streets and water, and nothing is loose', () => {
  for (const seed of [1, 2, 3, 42, 999]) {
    const { world, trees } = generateCity(seed);
    assert.ok(world.total > 15000 && world.total < 160000, `bricks: ${world.total}`);
    assert.ok(trees.length > 80);
    for (let i = 0; i < world.type.length; i++) {
      if (world.type[i] === EMPTY) continue;
      const [x, , z] = world.coords(i);
      if (world.buildings[world.owner[i]].kind === 'rail') continue; // the railway runs over streets and river
      assert.ok(!ROADS.some(c => Math.abs(x + .5 - c) < 5 || Math.abs(z + .5 - c) < 5), `brick on a street at ${x},${z}`);
      assert.ok(z + 1 < WATER.z0 || z > WATER.z1, 'brick in the river');
    }
    for (const b of world.buildings) if (b) world.dirty.add(b.id);
    assert.deepEqual(world.collapse(), [], `seed ${seed} stands on its own`);
  }
});

test('cars stay on the streets for a long drive', () => {
  const r = rng(7);
  for (let n = 0; n < 40; n++) {
    const route = newRoute(r);
    for (let step = 0; step < 3000; step++) {
      advance(route, .7, r);
      const p = routePosition(route);
      assert.ok(p.x > 0 && p.x < SIZE && p.z > 0 && p.z < SIZE, `left the city: ${p.x},${p.z}`);
      assert.ok(ROADS.some(c => Math.abs(p.x - c) < 3) || ROADS.some(c => Math.abs(p.z - c) < 3));
    }
  }
});
