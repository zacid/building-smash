// Random mayhem across several cities, watching for errors and for graphics memory that only grows.
import { open } from './browser.mjs';
const { browser, page, errors } = await open(960, 540);
await page.click('#title .big', { force: true });
await page.waitForTimeout(1500);
const rows = [];
for (let city = 0; city < 6; city++) {
  rows.push(await page.evaluate(async () => {
    const g = __game, pick = a => a[Math.floor(Math.random() * a.length)];
    for (let n = 0; n < 45; n++) {
      const s = g.sim, p = s.player;
      for (const id of ['cluster', 'mega', 'laser', 'meteor', 'hole']) p.ammo[id] = 9;
      s.select(pick(['rocket', 'cluster', 'mega', 'laser', 'meteor', 'hole']));
      if (Math.random() < .15) { const v = pick(s.vehicles); if (!p.vehicle) Object.assign(p, { x: v.x, y: 0, z: v.z }); }
      if (Math.random() < .12) g.view.toggle();
      const input = { x: Math.random() * 2 - 1, z: Math.random() * 2 - 1, drive: Math.random() * 2 - .6, steer: Math.random() * 2 - 1,
        jump: Math.random() < .3, down: Math.random() < .15, fire: Math.random() < .8, use: false,
        aim: { x: p.x + Math.random() * 50 - 25, y: Math.random() * 18, z: p.z + Math.random() * 50 - 25 } };
      if (Math.random() < .12) s.update(1 / 30, { use: true });
      if (Math.random() < .07) g.sim.rebuild();
      if (Math.random() < .1) g.view.night = !g.view.night;
      g.advance(1, input);
      await new Promise(r => setTimeout(r, 0));
    }
    g.advance(8, {});
    const info = g.view.renderer.info.memory;
    return { geometries: info.geometries, textures: info.textures, smashed: Math.round(g.sim.smashed * 100), falling: g.sim.chunks.length, x: +g.sim.player.x.toFixed() };
  }));
  console.log('city', city + 1, JSON.stringify(rows.at(-1)));
  await page.evaluate(() => { if (document.pointerLockElement) document.exitPointerLock(); if (__game.view.mode === 'fps') __game.view.toggle(); });
  await page.keyboard.press('n'); // ask
  if (await page.evaluate(() => __game.state !== 'ask')) await page.evaluate(() => document.querySelector('[data-act="resume"]').click()), await page.keyboard.press('n');
  await page.click('#ask .big:not(.no)', { force: true });
  await page.waitForTimeout(800);
}
const grown = rows.at(-1).geometries - rows[1].geometries;
console.log(errors.length ? errors.slice(0, 8) : 'no console errors');
console.log(grown < 60 ? 'ok  ' : 'FAIL', 'graphics memory steady across cities', grown);
await browser.close();
process.exit(errors.length || grown >= 60 ? 1 : 0);
