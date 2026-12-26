import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/game/sim.js';
import { DECK, LOOP, railPoint } from '../src/world/rail.js';

function run(sim, seconds, input = {}) {
  const seen = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    sim.update(1 / 60, input);
    seen.push(...sim.events.splice(0));
  }
  return seen;
}
const has = (ev, type) => ev.some(e => e.type === type);
/** A quiet city: nothing driving about. */
function quiet(seed = 1) {
  const sim = new Sim(seed);
  sim.cars.length = 0;
  return sim;
}

test('there is unbroken track all the way round, and the train stays on it', () => {
  const sim = quiet();
  for (let s = 0; s < LOOP; s += 1) { const p = railPoint(s); assert.ok(sim.world.solid(p.x, DECK + .5, p.z), `gap at ${s}`); }
  const ev = run(sim, 60);
  assert.ok(sim.life.train.cars.every(c => c.state === 'rail'));
  assert.ok(!has(ev, 'derail') && !has(ev, 'collapse') && sim.world.destroyed === 0);
});

test('breaking the track derails the train, and a new one comes later', () => {
  const sim = quiet();
  const p = railPoint(sim.life.train.s + 30);
  sim.explode(p.x, DECK, p.z, 4);
  const ev = run(sim, 8);
  assert.ok(has(ev, 'derail') && has(ev, 'collapse'));
  assert.ok(sim.life.train.cars.every(c => c.state === 'gone'));
  assert.ok(has(run(sim, 12), 'train'));
});

test('animals stay in their pens until the fence is broken, and are never lost', () => {
  const sim = quiet();
  const count = sim.life.animals.length;
  run(sim, 30);
  for (const a of sim.life.animals) if (a.block)
    assert.ok(a.x > a.block.x0 + 2 && a.x < a.block.x0 + 22 && a.z > a.block.z0 + 2 && a.z < a.block.z0 + 22, a.kind);
  const zoo = sim.blocks.find(b => b.animal === 'lion');
  sim.explode(zoo.x0 + 12, 1, zoo.z0 + 12, 12);
  const ev = run(sim, 20);
  assert.ok(has(ev, 'animal'));
  assert.ok(sim.life.animals.filter(a => a.kind === 'lion').every(a => a.free && a.y === 0));
  assert.equal(sim.life.animals.length, count);
});

test('knocking the legs from under the big wheel sends it rolling', () => {
  const sim = quiet();
  const w = sim.life.wheel, x = w.x;
  sim.explode(w.x, 3, w.z, 5);
  const ev = run(sim, 12);
  assert.ok(has(ev, 'wheel'));
  assert.ok(Math.abs(w.x - x) > 30 && w.state === 'down', `${w.x - x} ${w.state}`);
  assert.ok(sim.world.destroyed > 500);
});

test('one petrol pump sets off a very big bang', () => {
  const sim = quiet();
  const pump = sim.life.pumps[0].b, [x, , z] = sim.world.coords(pump.cells0[0]);
  sim.explode(x, 1, z, 1.5);
  const ev = run(sim, 2);
  assert.ok(ev.filter(e => e.type === 'explosion' && e.kind === 'mega').length >= 2, 'the neighbours go too');
});

test('rebuilding brings the train, animals, wheel and pumps back', () => {
  const sim = quiet();
  for (let x = 12; x < 240; x += 11) for (let z = 12; z < 240; z += 11) sim.explode(x, 3, z, 8);
  run(sim, 10);
  sim.rebuild();
  assert.equal(sim.world.destroyed, 0);
  assert.equal(sim.life.wheel.state, 'turning');
  assert.ok(sim.life.train.cars.every(c => c.state === 'rail'));
  assert.ok(sim.life.animals.every(a => !a.free));
  assert.ok(sim.life.pumps.every(p => !p.gone));
  const ev = run(sim, 8);
  assert.ok(!has(ev, 'explosion') && !has(ev, 'collapse'), 'nothing goes off by itself');
});

test('the bicycle can be ridden', () => {
  const sim = quiet();
  const bike = sim.vehicles.find(v => v.kind === 'bike');
  Object.assign(sim.player, { x: bike.x, z: bike.z + 1.5 });
  run(sim, 1 / 60, { use: true });
  assert.equal(sim.player.vehicle, bike);
});
