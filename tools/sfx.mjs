// Plays every sound effect and checks that it can be heard: node tools/sfx.mjs
import { open } from './browser.mjs';
const { browser, page, errors } = await open();
await page.click('#title .big', { force: true });
await page.waitForTimeout(2000);
await page.keyboard.press('m'); // music off, so only the effect is measured
await page.waitForTimeout(1500);
for (const name of ['rocket','cluster','mega','laser','meteorcall','meteor','hole','holeopen','boom','bigboom','collapse','rubble','crunch','carhit','tree','jump','land','splash','switch','pickup','star','empty','enter','exit','honk','click','step','stomp','roar','rebuild','rebuilt','toot','derail','wheel','elephant','giraffe','lion','penguin','monkey','boat','bell','siren','grab','drop','miss','firework','motor:heli','motor:fire','motor:monster','motor:racer','motor:jet']) {
  const peak = await page.evaluate(async name => {
    const a = __game.audio; let peak = 0;
    const motor = name.startsWith('motor:') && name.slice(6);
    for (let i = 0; i < 25; i++) {
      if (motor) a.motor(motor, 12); else if (i === 0) { a.last = {}; a.play(name); }
      await new Promise(r => setTimeout(r, 30));
      peak = Math.max(peak, a.level());
    }
    if (motor) a.motor(null);
    await new Promise(r => setTimeout(r, name === 'rebuild' || name === 'holeopen' || name === 'collapse' || name === 'bigboom' ? 3200 : 700));
    return peak;
  }, name);
  console.log(peak > .005 ? 'ok  ' : 'FAIL', name, peak.toFixed(3));
}
console.log('errors:', errors);
await browser.close();
