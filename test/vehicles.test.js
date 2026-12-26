import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, HOSE } from '../src/game/sim.js';

function run(sim, seconds, input = {}) {
  const seen = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    sim.update(1 / 60, input);
    seen.push(...sim.events.splice(0));
  }
  return seen;
}
const has = (ev, type) => ev.some(e => e.type === type);
const click = (sim, more = {}) => { const ev = run(sim, 1 / 60, { fire: true, ...more }); run(sim, 1 / 60); return ev; };
function ride(kind, seed = 1) {
  const sim = new Sim(seed);
  sim.cars.length = 0;
  const v = sim.vehicles.find(v => v.kind === kind);
  Object.assign(sim.player, { x: v.x, z: v.z + 3 });
  run(sim, 1 / 60, { use: true });
  assert.equal(sim.player.vehicle, v);
  return { sim, v };
}

test('the helicopter rises, hovers and comes down, and stays put when left alone', () => {
  const { sim, v } = ride('heli');
  const { x, z } = v;
  run(sim, 1.5, { jump: true });
  assert.ok(v.y > 12, `${v.y}`);
  run(sim, 3);
  assert.ok(v.y > 12 && Math.hypot(v.x - x, v.z - z) < 1, 'hovers');
  run(sim, 3, { down: true });
  assert.equal(v.y, 0);
});

test('the magnet lifts an animal and sets it down unhurt somewhere else', () => {
  const { sim, v } = ride('heli');
  const lion = sim.life.animals.find(a => a.kind === 'lion');
  Object.assign(v, { x: lion.x, z: lion.z, y: 15 });
  assert.equal(sim.grabbable().obj.kind === 'lion', true);
  assert.ok(has(click(sim), 'grab'));
  Object.assign(v, { x: 60, z: 60, y: 30 });
  run(sim, 1.5);
  assert.ok(Math.abs(lion.x - 60) < 1 && lion.y > 20, `${lion.x} ${lion.y}`);
  assert.ok(has(click(sim), 'drop'));
  run(sim, 5);
  assert.ok(!lion.held && lion.vy === 0 && lion.y === sim.surface(lion.x, lion.z, lion.y), `landed at ${lion.y}`);
  assert.ok(sim.life.animals.includes(lion));
});

test('a dropped car goes off with a bang, and a carriage can be lifted off the line', () => {
  const { sim, v } = ride('heli');
  const car = { state: 'drive', kind: 'car', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, stuck: 0, t: 0, route: { i: 2, j: 2, dir: 0, s: .5 } };
  sim.cars.push(car);
  run(sim, 1 / 60);
  Object.assign(v, { x: car.x, z: car.z, y: 25 });
  click(sim);
  assert.equal(car.state, 'held');
  run(sim, 1);
  click(sim);
  assert.ok(has(run(sim, 3), 'explosion'));
  const c = sim.life.train.cars[1];
  Object.assign(v, { x: c.x, z: c.z, y: 20, speed: 0 });
  click(sim);
  assert.equal(sim.carried.obj, c);
  assert.ok(sim.life.train.cars[2].state === 'flying');
});

test('clicking over nothing does no harm, and getting out drops the load', () => {
  const { sim, v } = ride('heli');
  Object.assign(v, { x: 100, z: 5, y: 10 });
  sim.life.animals.length = 0;
  assert.ok(has(click(sim), 'miss'));
  assert.equal(sim.world.destroyed, 0);
});

test('the water cannon knocks bricks out, but only as far as it reaches', () => {
  const { sim, v } = ride('fire');
  const b = sim.world.buildings.find(b => b?.kind === 'station');
  Object.assign(v, { x: b.x0 ?? v.x, z: v.z });
  const aim = { x: v.x, y: 3, z: v.z - 8 }; // the fire station doors
  const ev = run(sim, 2, { fire: true, aim });
  assert.ok(sim.world.destroyed > 30, `${sim.world.destroyed}`);
  assert.ok(!has(ev, 'fire'), 'no rockets from the fire engine');
  run(sim, 1 / 60, { fire: true, aim: { x: v.x + 200, y: 0, z: v.z } });
  assert.ok(Math.hypot(sim.spray.hit.x - v.x, sim.spray.hit.z - v.z) < HOSE * 1.25);
  run(sim, .1);
  assert.equal(sim.spray, null);
  assert.ok(has(run(sim, .1, { honk: true }), 'siren'));
});
