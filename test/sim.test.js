import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, VEHICLES } from '../src/game/sim.js';
import { SIZE } from '../src/world/city.js';
import { WEAPONS } from '../src/game/weapons.js';

const DT = 1 / 60;
function run(sim, seconds, input = {}) {
  const seen = [];
  for (let t = 0; t < seconds; t += DT) {
    sim.update(DT, typeof input === 'function' ? input(t) : input);
    seen.push(...sim.events.splice(0));
  }
  return seen;
}
const types = ev => new Set(ev.map(e => e.type));

/** The nearest tall building and a point low on its wall. */
function tower(sim) {
  const b = sim.world.buildings.filter(b => b?.kind === 'tower').sort((a, c) => a.x0 - c.x0)[0];
  return { b, aim: { x: b.x0, y: 2, z: b.z0 + b.d / 2 } };
}
function standBefore(sim, b) {
  Object.assign(sim.player, { x: b.x0 - 8, z: b.z0 + b.d / 2, y: 0 });
  sim.cars.length = 0;
}

test('walking moves the player and walls stop them', () => {
  const sim = new Sim(1);
  const x = sim.player.x;
  run(sim, 1, { x: 1, z: 0 });
  assert.ok(sim.player.x > x + 9);
  const { b } = tower(sim);
  standBefore(sim, b);
  run(sim, 3, { x: 1, z: 0 });
  assert.ok(sim.player.x < b.x0, `stopped at the wall: ${sim.player.x} < ${b.x0}`);
});

test('jumping goes up and comes down again', () => {
  const sim = new Sim(1);
  run(sim, .25, { jump: true });
  assert.ok(sim.player.y > 2);
  run(sim, 2);
  assert.equal(sim.player.y, 0);
});

test('the player cannot leave the map', () => {
  const sim = new Sim(1);
  run(sim, 40, { x: -1, z: -1 });
  assert.ok(sim.player.x >= -8 && sim.player.z >= -8);
});

test('a rocket flies to the wall, blows a hole and counts it', () => {
  const sim = new Sim(1);
  const { b, aim } = tower(sim);
  standBefore(sim, b);
  const before = sim.world.destroyed;
  const ev = run(sim, 1, t => ({ fire: t < DT, aim }));
  assert.ok(types(ev).has('explosion'));
  assert.ok(sim.world.destroyed > before + 10);
});

test('rockets all round the base bring a tower down, and the pieces all land', () => {
  const sim = new Sim(1);
  const { b } = tower(sim);
  const start = b.cells.size;
  for (let x = 0; x <= b.w; x += 3) { sim.explode(b.x0 + x, 2, b.z0, 3.4); sim.explode(b.x0 + x, 2, b.z0 + b.d, 3.4); }
  const ev = run(sim, 9);
  assert.ok(types(ev).has('collapse'));
  assert.equal(sim.chunks.length, 0, 'nothing is left hanging in the air');
  assert.ok(b.cells.size < start * .35, `left standing: ${b.cells.size}/${start}`);
});

test('every weapon does damage and uses up its ammo', () => {
  for (const w of WEAPONS) {
    const sim = new Sim(1);
    const { b, aim } = tower(sim);
    standBefore(sim, b);
    sim.player.ammo[w.id] = w.ammo === Infinity ? Infinity : 1;
    sim.select(w.id);
    const before = sim.world.destroyed;
    run(sim, 8, t => ({ fire: t < DT, aim }));
    assert.ok(sim.world.destroyed > before + 30, `${w.id}: ${sim.world.destroyed - before}`);
    if (w.ammo !== Infinity) { assert.equal(sim.player.weapon, 'rocket'); assert.equal(sim.player.ammo[w.id], undefined); }
    for (const list of [sim.shots, sim.bombs, sim.holes, sim.beams, sim.showers]) assert.equal(list.length, 0, w.id);
  }
});

test('walking over a crate gives its weapon', () => {
  const sim = new Sim(1);
  const crate = sim.pickups[0];
  Object.assign(sim.player, { x: crate.x, z: crate.z });
  const ev = run(sim, .1);
  assert.ok(types(ev).has('pickup'));
  assert.equal(sim.player.weapon, crate.id);
  assert.ok(sim.player.ammo[crate.id] > 0);
  run(sim, 11);
  assert.ok(crate.alive, 'comes back elsewhere');
});

test('each vehicle can be entered, driven and left', () => {
  for (const kind of Object.keys(VEHICLES)) {
    const sim = new Sim(1);
    const v = sim.vehicles.find(v => v.kind === kind);
    Object.assign(sim.player, { x: v.x, z: v.z + VEHICLES[kind].r + 1 });
    run(sim, DT, { use: true });
    assert.equal(sim.player.vehicle, v, kind);
    const { x, z } = v;
    run(sim, 1, { drive: 1 });
    const far = Math.hypot(v.x - x, v.z - z);
    assert.ok(far > 5, `${kind} moved ${far}`);
    run(sim, DT, { use: true });
    assert.equal(sim.player.vehicle, null);
    run(sim, 8);
    assert.equal(sim.player.y, 0);
    assert.equal(v.y, 0);
  }
});

test('the jet takes off, flies and can be steered', () => {
  const sim = new Sim(1);
  const jet = sim.vehicles[2];
  Object.assign(sim.player, { x: jet.x, z: jet.z + 4 });
  run(sim, DT, { use: true });
  run(sim, 1.5, { jump: true });
  assert.ok(jet.y > 12);
  const yaw = jet.yaw;
  run(sim, .5, { steer: 1 });
  assert.notEqual(jet.yaw, yaw);
  run(sim, 4, { down: true });
  assert.equal(jet.y, 0);
});

test('a jet left above a tower settles on its roof', () => {
  const sim = new Sim(1);
  const { b } = tower(sim);
  const jet = sim.vehicles[2];
  Object.assign(jet, { x: b.x0 + .5, z: b.z0 + .5, y: b.h + 8 });
  run(sim, 6);
  assert.ok(jet.y > b.h - 1 && jet.y < b.h + 3, `rests at ${jet.y}, roof ${b.h}`);
});

test('a monster truck drives through a building', () => {
  const sim = new Sim(1);
  const { b } = tower(sim);
  const v = sim.vehicles[0];
  sim.cars.length = 0;
  Object.assign(v, { x: b.x0 - 10, z: b.z0 + b.d / 2, yaw: Math.PI / 2 });
  sim.player.vehicle = v;
  const before = sim.world.destroyed;
  run(sim, 2, { drive: 1 });
  assert.ok(sim.world.destroyed > before + 100);
  assert.ok(v.x > b.x0 + 2);
});

test('blasted cars fly, explode and come back', () => {
  const sim = new Sim(1);
  const c = sim.cars[1];
  sim.explode(c.x + .5, 1, c.z, 3);
  assert.equal(c.state, 'flying');
  const ev = run(sim, 6);
  assert.ok(ev.some(e => e.type === 'explosion' && e.kind === 'car'));
  run(sim, 8);
  assert.equal(c.state, 'drive');
});

test('stars come as the city is smashed', () => {
  const sim = new Sim(1);
  for (let x = 0; x < SIZE; x += 9) for (let z = 0; z < SIZE; z += 9) sim.explode(x, 3, z, 7);
  const ev = run(sim, 9);
  assert.equal(ev.filter(e => e.type === 'star').length, 3);
});

test('ten minutes of random mayhem never breaks anything', () => {
  for (const seed of [1, 5]) {
    const sim = new Sim(seed);
    let input = {}, hold = 0, n = 0;
    const r = () => ((n = (n * 16807 + 12345) % 2147483647) / 2147483647);
    for (let t = 0; t < 300; t += 1 / 30) {
      if ((hold -= 1 / 30) <= 0) {
        hold = .3 + r() * 2;
        input = { x: r() * 2 - 1, z: r() * 2 - 1, drive: r() * 2 - .7, steer: r() * 2 - 1, jump: r() < .2, down: r() < .2, fire: r() < .6,
          aim: { x: sim.player.x + r() * 40 - 20, y: r() * 20, z: sim.player.z + r() * 40 - 20 } };
        if (r() < .15) input.use = true;
        if (r() < .1) for (const w of WEAPONS) if (w.id !== 'rocket') sim.player.ammo[w.id] = 5;
        if (r() < .2) sim.cycle(1);
        if (r() < .05) { const v = sim.vehicles[Math.floor(r() * sim.vehicles.length)]; if (!sim.player.vehicle) Object.assign(sim.player, { x: v.x, y: 0, z: v.z }); }
      }
      sim.update(1 / 30, input);
      input.use = false;
      sim.events.length = 0;
      const p = sim.player;
      assert.ok([p.x, p.y, p.z].every(Number.isFinite), 'player position');
      assert.ok(p.x >= -9 && p.x <= SIZE + 9 && p.z >= -9 && p.z <= SIZE + 9 && p.y >= 0 && p.y < 90, `player at ${p.x},${p.y},${p.z}`);
      assert.ok(sim.chunks.length < 200);
      for (const c of sim.cars) assert.ok(Number.isFinite(c.x + c.y + c.z));
    }
    assert.ok(sim.world.destroyed <= sim.world.total);
    let left = 0;
    for (const b of sim.world.buildings) if (b) left += b.cells.size;
    assert.equal(left + sim.world.destroyed, sim.world.total, 'every brick is accounted for');
  }
});

test('rebuilding puts every brick, tree and star back', () => {
  const sim = new Sim(3);
  const before = sim.world.type.slice();
  const walls = sim.world.buildings.slice(1).map(b => [...b.wall]);
  for (let x = 12; x < 180; x += 9) for (let z = 12; z < 180; z += 9) sim.explode(x, 3, z, 7);
  run(sim, 8);
  assert.ok(sim.stars > 0 && sim.world.destroyed > 5000);
  sim.rebuild();
  const [e] = sim.events.filter(e => e.type === 'rebuild');
  assert.ok(e.bricks.length > 5000);
  assert.equal(sim.world.destroyed, 0);
  assert.equal(sim.stars, 0);
  assert.deepEqual(sim.world.type, before);
  sim.world.buildings.slice(1).forEach((b, i) => { assert.equal(b.cells.size, b.cells0.length); assert.deepEqual([...b.wall], walls[i]); });
  assert.ok(sim.trees.every(t => t.alive));
  // No shooting while it is flying back, and nothing falls down afterwards.
  sim.events.length = 0;
  const ev = run(sim, 2, { fire: true, aim: { x: 60, y: 2, z: 30 } });
  assert.ok(!types(ev).has('fire') && !types(ev).has('collapse'));
  assert.ok(types(run(sim, 3)).has('rebuilt'));
  assert.ok(types(run(sim, .5, { fire: true, aim: { x: 60, y: 2, z: 30 } })).has('fire'));
});

test('rebuilding never leaves the player inside a wall', () => {
  const sim = new Sim(1);
  const { b } = tower(sim);
  for (const i of [...b.cells]) sim.world.remove(i);
  Object.assign(sim.player, { x: b.x0 + .5, y: 0, z: b.z0 + .5 });
  sim.rebuild();
  assert.ok(!sim.world.solid(sim.player.x, sim.player.y + 1, sim.player.z));
  assert.equal(sim.player.x, sim.base.x0 + 12);
});

function ride(sim) {
  const d = sim.vehicles.find(v => v.kind === 'dino');
  Object.assign(sim.player, { x: d.x, z: d.z + 3 });
  run(sim, DT, { use: true });
  assert.equal(sim.player.vehicle, d);
  sim.cars.length = 0;
  return d;
}

test('the dinosaur walks through a tower and brings it down', () => {
  const sim = new Sim(1);
  const d = ride(sim);
  // a slim one: the very wide towers take a second go
  const b = sim.world.buildings.find(b => b?.kind === 'tower' && b.w < 10);
  Object.assign(d, { x: b.x0 - 8, z: b.z0 + b.d / 2, yaw: Math.PI / 2 });
  const ev = run(sim, 2.5, { drive: 1 });
  assert.ok(sim.world.destroyed > 200, `${sim.world.destroyed}`);
  assert.ok(types(ev).has('step') && types(ev).has('collapse'));
  assert.ok(d.x > b.x0, 'walls do not stop it');
});

test('the dinosaur stomps and roars', () => {
  const sim = new Sim(1);
  const d = ride(sim);
  const { b } = tower(sim);
  Object.assign(d, { x: b.x0 - 4, z: b.z0 + b.d / 2 });
  let top = 0;
  const ev = run(sim, DT, { jump: true });
  for (let i = 0; i < 90; i++) { ev.push(...run(sim, DT)); top = Math.max(top, d.y); }
  assert.ok(top > 3 && d.y === 0, `${top}`);
  assert.ok(ev.some(e => e.type === 'explosion' && e.kind === 'stomp'));
  assert.ok(sim.world.destroyed > 30, `${sim.world.destroyed}`);
  assert.ok(types(run(sim, .2, { honk: true })).has('roar'));
});
