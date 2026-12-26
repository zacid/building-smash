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
console.log(errors);
await browser.close();
