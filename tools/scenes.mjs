// Pictures of particular moments, for looking at: node tools/scenes.mjs
import { open } from './browser.mjs';
const { browser, page, errors } = await open();
const g = (f, a) => page.evaluate(f, a);
const frames = async n => { const f = await g(() => __game.stats.frames); await page.waitForFunction(f => __game.stats.frames >= f, f + n, { timeout: 90000, polling: 30 }); };
const shot = async n => { await frames(2); await page.screenshot({ path: `shots/${n}.png` }); };
await page.click('#title .big', { force: true });
await frames(3);
const advance = (s, i) => g(([s, i]) => __game.advance(s, i), [s, i ?? {}]);
const move = (x, z) => g(([x, z]) => { Object.assign(__game.sim.player, { x, z, y: 0 }); __game.view.focus.set(x, 0, z); }, [x, z]);
// whole city from far off
await g(() => { __game.view.zoom = 130; }); await move(90, 90); await advance(.2); await shot('s1-overview');
await g(() => { __game.view.zoom = 34; });
await move(19, 135); await advance(1); await shot('s2-park');
await move(107, 92); await advance(1); await shot('s3-bridge-traffic');
// a tower half way down
await g(() => {
  const s = __game.sim, b = s.world.buildings.filter(b => b?.kind === 'tower').sort((a, c) => c.h - a.h)[0];
  Object.assign(s.player, { x: b.x0 - 6, z: b.z0 - 6, y: 0 }); __game.view.focus.set(b.x0, 0, b.z0); __game.view.zoom = 60;
  for (let x = 0; x <= b.w; x += 2) { s.explode(b.x0 + x, 3, b.z0, 3.4); s.explode(b.x0, 3, b.z0 + Math.min(x, b.d), 3.4); }
});
await advance(.9); await shot('s4-falling'); await advance(.7); await shot('s5-falling'); await advance(5);
// close ups
await g(() => { __game.view.zoom = 18; const s = __game.sim; s.cars.forEach(c => { c.state = 'gone'; c.t = 1e9; }); });
await move(22, 57); await advance(.5); await shot('s6-base-close');
await g(() => { __game.view.toggle(); __game.view.look.yaw = Math.PI * 1.0; __game.view.look.pitch = -.1; });
await advance(.5); await shot('s7-fps-street');
await g(() => { __game.view.look.yaw = -Math.PI * .75; __game.view.look.pitch = .15; });
await advance(.5); await shot('s8-fps-base');
await g(() => { __game.sim.player.yaw = __game.view.look.yaw; });
await advance(.1, { fire: true }); await advance(.5); await shot('s9-fps-boom');
// the dinosaur
await g(() => { __game.view.toggle(); __game.sim.rebuild(); });
await advance(6);
await g(() => { __game.view.zoom = 26; });
await move(20, 56); await advance(.5); await shot('d1-dino-parked');
await g(() => { const s = __game.sim, d = s.vehicles[3]; Object.assign(s.player, { x: d.x, z: d.z + 3 }); });
await advance(.1, { use: true }); await advance(.8, { drive: 1 }); await shot('d2-dino-walking');
await advance(.1, { honk: true }); await advance(.3); await shot('d3-dino-roar');
await g(() => { const s = __game.sim, d = s.vehicles[3], b = s.world.buildings.find(b => b?.kind === 'flats'); Object.assign(d, { x: b.x0 - 5, z: b.z0 + b.d / 2, yaw: Math.PI / 2, speed: 0 }); __game.view.focus.set(d.x, 0, d.z); });
await advance(.1, { jump: true }); await advance(.45); await shot('d4-dino-jump'); await advance(.6); await shot('d5-dino-stomp');
await g(() => __game.view.toggle()); await advance(.5, { drive: 1 }); await shot('d6-dino-behind');
await g(() => __game.view.toggle());
// building it back
await g(() => { const s = __game.sim; s.player.vehicle = null; for (let x = 40; x < 150; x += 9) for (let z = 10; z < 90; z += 9) s.explode(x, 3, z, 7); __game.view.zoom = 80; });
await move(90, 50); await advance(7); await shot('r1-wrecked');
await g(() => __game.sim.rebuild()); await advance(1.6); await shot('r2-rebuilding'); await advance(1.2); await shot('r3-rebuilding'); await advance(3); await shot('r4-rebuilt');
console.log(errors);
await browser.close();
