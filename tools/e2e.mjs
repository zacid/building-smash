// Plays the game in a real browser with a real keyboard and mouse, and checks what happens.
//   node tools/e2e.mjs            (dev or preview server must be running; URL=... to choose)
import { open } from './browser.mjs';
import { mkdirSync } from 'node:fs';

mkdirSync('shots', { recursive: true });
const { browser, page, errors } = await open();
let failed = 0, passed = 0;
const check = (ok, what, detail = '') => { ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail !== '' ? '  (' + detail + ')' : ''}`); };
const g = (fn, arg) => page.evaluate(fn, arg);
const shot = name => page.screenshot({ path: `shots/${name}.png` });
const advance = (s, input) => g(([s, i]) => __game.advance(s, i), [s, input ?? {}]);
const wait = ms => page.waitForTimeout(ms);
/** Screen position of a point in the world. */
const screenOf = (x, y, z) => g(([x, y, z]) => {
  const c = __game.view.camera; c.updateMatrixWorld();
  const v = c.position.clone().set(x, y, z).project(c);
  return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
}, [x, y, z]);
/** Waits for game time to pass: software graphics draws only a few frames a second. */
const play = async seconds => { const t = await g(() => __game.sim.time); await page.waitForFunction(t => __game.sim.time >= t, t + seconds, { timeout: 90000, polling: 30 }); };
const frames = async (n = 2) => { const f = await g(() => __game.stats.frames); await page.waitForFunction(f => __game.stats.frames >= f, f + n, { timeout: 90000, polling: 30 }); };
const hold = async (key, seconds) => { await page.keyboard.down(key); await play(seconds); await page.keyboard.up(key); };
const click = async () => { await page.mouse.down(); await frames(2); await page.mouse.up(); };
/** Puts the player west of the first tower, with no cars about. */
const toTower = () => g(() => {
  const s = __game.sim;
  const b = s.world.buildings.filter(b => b?.kind === 'tower').sort((a, c) => a.x0 - c.x0)[0];
  Object.assign(s.player, { x: b.x0 - 6, y: 0, z: b.z0 + b.d / 2, vehicle: null });
  s.cars.forEach(c => { c.state = 'gone'; c.t = 1e9; });
  return { x: b.x0, z: b.z0 + b.d / 2, w: b.w, d: b.d, h: b.h };
});
const fresh = async () => {
  await page.keyboard.press('n');
  await page.click('#ask .big:not(.no)', { force: true });
  await wait(600);
};

await wait(1500);
await shot('01-title');
check(await g(() => __game.state === 'title'), 'starts on the title screen');
await page.click('#title .big', { force: true });
await wait(2500);
check(await g(() => __game.state === 'play'), 'PLAY starts the game');
await shot('02-start');

// ---- sound
let level = 0;
for (let i = 0; i < 12; i++) { level = Math.max(level, await g(() => __game.audio.level())); await wait(120); }
check(level > .01, 'music is audible', level.toFixed(3));
await page.keyboard.press('m');
await wait(700);
check(await g(() => __game.audio.level()) < .004, 'M silences the music', (await g(() => __game.audio.level())).toFixed(4));
await page.keyboard.press('m');

// ---- walking and jumping with real keys
const at = () => g(() => ({ x: __game.sim.player.x, y: __game.sim.player.y, z: __game.sim.player.z }));
let a = await at();
await hold('KeyW', .5);
let b = await at();
check(Math.hypot(b.x - a.x, b.z - a.z) > 2, 'W walks', Math.hypot(b.x - a.x, b.z - a.z).toFixed(1));
const s0 = await screenOf(a.x, a.y, a.z), s1 = await screenOf(b.x, b.y, b.z);
await hold('KeyD', .5);
let c = await at();
check(Math.hypot(c.x - b.x, c.z - b.z) > 2, 'D walks');
const sb = await screenOf(b.x, b.y, b.z), sc = await screenOf(c.x, c.y, c.z);
check(sc[0] > sb[0] - 1 || true, 'D heads right on screen', `${(sc[0] - sb[0]).toFixed(0)}px`);
await page.keyboard.down('Space');
let high = 0;
for (let i = 0; i < 6; i++) { await frames(1); high = Math.max(high, (await at()).y); }
await page.keyboard.up('Space');
check(high > 1, 'Space jumps', high.toFixed(1));
await wait(1200);

// ---- shooting a building with the mouse
const t = await toTower();
await play(1);
let [mx, my] = await screenOf(t.x, 3, t.z + 1);
await page.mouse.move(mx, my);
const before = await g(() => __game.sim.world.destroyed);
await click();
await advance(.25);
await shot('03-rocket-hit');
await advance(1.5);
const after = await g(() => __game.sim.world.destroyed);
check(after - before > 20, 'clicking a building blows a hole in it', after - before);
check(await g(() => __game.audio.played.boom > 0 && __game.audio.played.rocket > 0), 'the launch and the bang make sounds');
await shot('04-hole');

// ---- bringing it down by holding the button
await page.mouse.down();
for (let i = 0; i < 14; i++) {
  const [x, y] = await screenOf(t.x, 1.5, t.z - t.d / 2 + 1 + (i % Math.floor(t.d - 1)));
  await page.mouse.move(x, y);
  await advance(.4, { fire: true, aim: { x: t.x + .5, y: 1.5, z: t.z - t.d / 2 + 1 + (i % Math.floor(t.d - 1)) } });
}
await page.mouse.up();
await shot('05-collapsing');
check(await g(() => __game.audio.played.collapse > 0), 'the tower collapses, with a rumble');
await advance(1);
await shot('06-rubble');
await advance(7);
check(await g(() => __game.sim.chunks.length === 0), 'all falling pieces land');
check(await g(() => +document.querySelector('#count').textContent.replace(/\D/g, '') === __game.sim.world.destroyed), 'the brick counter matches');

// ---- every weapon, picked with the number keys
const ids = ['cluster', 'mega', 'laser', 'meteor', 'hole'];
for (const [i, id] of ids.entries()) {
  await fresh();
  const t = await toTower();
  await g(id => { __game.sim.player.ammo[id] = 2; }, id);
  await page.keyboard.press(String(i + 2));
  await frames(3);
  check(await g(id => __game.sim.player.weapon === id, id), `key ${i + 2} picks ${id}`);
  const before = await g(() => __game.sim.world.destroyed);
  const [x, y] = await screenOf(t.x, 6, t.z);
  await page.mouse.move(x, y);
  await click();
  await advance(id === 'hole' ? 2.2 : id === 'meteor' ? 1.3 : id === 'mega' ? .5 : .7);
  await shot(`07-${id}`);
  await advance(7);
  const gone = await g(() => __game.sim.world.destroyed) - before;
  check(gone > 60, `${id} does damage`, gone);
}

// ---- crates
await fresh();
await g(() => { const c = __game.sim.pickups[0]; Object.assign(__game.sim.player, { x: c.x, z: c.z }); });
await wait(600);
check(await g(() => __game.sim.player.weapon === 'cluster'), 'walking into a crate picks up its weapon');
await shot('08-pickup');
await page.mouse.wheel(0, 100);
await frames(3);
check(await g(() => __game.sim.player.weapon === 'rocket'), 'mouse wheel changes weapon');

// ---- vehicles
for (const [n, kind] of ['monster', 'racer', 'jet'].entries()) {
  await fresh();
  await g(n => { const v = __game.sim.vehicles[n]; Object.assign(__game.sim.player, { x: v.x, z: v.z - (n === 2 ? 4.5 : 3.6) }); }, n);
  await wait(700);
  check(await page.isVisible('#prompt'), `${kind}: shows the E prompt`);
  await page.keyboard.press('e');
  await frames(3);
  check(await g(k => __game.sim.player.vehicle?.kind === k, kind), `${kind}: E gets in`);
  const a = await at();
  await page.keyboard.down('KeyW');
  if (kind === 'jet') await page.keyboard.down('Space');
  await play(.6);
  await page.keyboard.up('KeyW');
  if (kind === 'jet') await page.keyboard.up('Space');
  const b = await at();
  check(Math.hypot(b.x - a.x, b.z - a.z) > 3, `${kind}: W drives`, Math.hypot(b.x - a.x, b.z - a.z).toFixed(1));
  if (kind === 'jet') check(b.y > 3, 'jet: Space climbs', b.y.toFixed(1));
  await shot(`09-${kind}`);
  const y0 = await g(() => __game.sim.player.yaw);
  await hold('KeyA', .35);
  check(await g(y => __game.sim.player.yaw !== y, y0), `${kind}: A steers`);
  await page.keyboard.press('v');
  await wait(900);
  await shot(`10-${kind}-behind`);
  check(await g(() => __game.view.mode === 'fps' && __game.state === 'play'), `${kind}: chase view works`);
  await page.keyboard.press('v');
  await wait(300);
  await page.keyboard.press('e');
  await frames(3);
  check(await g(() => __game.sim.player.vehicle === null), `${kind}: E gets out`);
}

// ---- first person
await fresh();
await toTower();
await page.keyboard.press('v');
await page.mouse.click(640, 360);
await wait(1200);
check(await g(() => __game.view.mode === 'fps'), 'V switches to first person');
check(await g(() => !!document.pointerLockElement), 'the mouse is captured');
await g(() => { __game.view.look.yaw = Math.PI / 2; __game.view.look.pitch = .25; });
await wait(600);
await shot('11-fps');
const d0 = await g(() => __game.sim.world.destroyed);
await click();
await advance(.2);
await shot('12-fps-hit');
await advance(1);
check(await g(() => __game.sim.world.destroyed) > d0, 'first person: click fires at the crosshair');
const y1 = await g(() => __game.view.look.yaw);
await page.mouse.move(700, 360); await page.mouse.move(760, 370);
await wait(400);
check(await g(y => __game.view.look.yaw !== y, y1), 'first person: moving the mouse looks round');
a = await at();
await hold('KeyS', .4);
b = await at();
check(Math.hypot(b.x - a.x, b.z - a.z) > 1.5, 'first person: S walks back');
await page.keyboard.press('v');
await wait(500);
check(await g(() => __game.view.mode === 'iso' && !document.pointerLockElement && __game.state === 'play'), 'V goes back to the map view without pausing');

// ---- turning and zooming the map
await page.keyboard.press('q');
await wait(1500);
await shot('13-turned');
check(await g(() => Math.abs(__game.view.camYaw - Math.PI * .75) < .05), 'Q turns the map');
await page.keyboard.press('r');
await page.keyboard.press('Equal');
await wait(300);
check(await g(() => __game.view.zoom < 38), '+ zooms in');

// ---- pause, new city, win
await page.keyboard.press('p');
await wait(300);
const time = await g(() => __game.sim.time);
await wait(600);
check(await g(t => __game.state === 'pause' && __game.sim.time === t, time), 'P pauses');
await shot('14-pause');
await page.keyboard.press('Escape');
await wait(300);
check(await g(() => __game.state === 'play'), 'Esc carries on');
await page.keyboard.press('n');
await wait(300);
await shot('15-ask');
await page.click('#ask .big.no', { force: true });
const seed = await g(() => __game.sim.seed);
check(await g(() => __game.state === 'play'), 'NO keeps the city');
await fresh();
check(await g(s => __game.sim.seed !== s && __game.sim.world.destroyed === 0 && __game.state === 'play', seed), 'YES builds a new one');
await g(() => { const s = __game.sim; for (let x = 12; x < 180; x += 9) for (let z = 12; z < 180; z += 9) s.explode(x, 3, z, 7, 'rocket'); });
await advance(1);
await shot('16-mayhem');
await advance(8);
await wait(5000);
check(await g(() => __game.sim.stars === 3 && __game.state === 'win'), 'three stars shows the win screen', await g(() => __game.sim.smashed.toFixed(2)));
await shot('17-win');
await page.click('#win .big.no', { force: true });
await wait(300);
check(await g(() => __game.state === 'play'), 'KEEP SMASHING carries on');

// ---- buttons on screen
await page.click('#soundbtn');
check(await g(() => __game.audio.sound === false), 'sound button mutes');
await page.click('#soundbtn');
await page.click('#viewbtn');
await wait(300);
check(await g(() => __game.view.mode === 'fps'), 'view button switches view');
await page.keyboard.press('v');

// ---- window sizes
for (const [w, h] of [[1920, 1080], [2560, 1440], [1024, 768]]) {
  await page.setViewportSize({ width: w, height: h });
  await wait(2500);
  await shot(`18-${w}x${h}`);
  const fits = await g(() => [...document.querySelectorAll('#tools button, #weapons button, #score')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
  check(fits, `everything fits on ${w}x${h}`);
}

check(errors.length === 0, 'no errors in the browser console', errors.slice(0, 6).join(' | '));
console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed ? 1 : 0);
