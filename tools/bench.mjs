// Measures the work each frame costs: node tools/bench.mjs
// The test machine has no graphics card, so compare runs with each other rather than reading frame rates.
import { open } from './browser.mjs';
const { browser, page, errors } = await open(1920, 1080);
await page.click('#title .big', { force: true });
await page.waitForTimeout(1500);
const result = await page.evaluate(async () => {
  const g = __game, view = g.view, gl = view.renderer.getContext(), px = new Uint8Array(4);
  g.view.screen.rows = 540; view.resize();
  cancelAnimationFrame; // the live loop keeps running; its cost is in both runs alike
  const info = view.renderer.info;
  info.autoReset = false;
  const measure = (label, frames, each) => {
    let cpu = 0, worst = 0, draw = 0, calls = 0, tris = 0;
    for (let i = 0; i < frames; i++) {
      const t0 = performance.now();
      each?.(i);
      g.advanceOnly(1 / 60);
      const t1 = performance.now();
      info.reset();
      view.render();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // wait until it is really drawn
      const t2 = performance.now();
      cpu += t1 - t0; worst = Math.max(worst, t1 - t0); draw += t2 - t1;
      calls = Math.max(calls, info.render.calls); tris = Math.max(tris, info.render.triangles);
    }
    return { label, 'cpu ms': +(cpu / frames).toFixed(1), 'worst cpu ms': +worst.toFixed(1), 'draw ms (software)': +(draw / frames).toFixed(0), 'draw calls': calls, triangles: tris };
  };
  const look = (x, z, zoom) => { Object.assign(g.sim.player, { x, z, y: 0 }); view.focus.set(x, 0, z); view.zoom = zoom; };
  const out = [];
  look(25, 57, 38); out.push(measure('playing', 20));
  look(120, 120, 130); out.push(measure('zoomed right out', 10));
  look(100, 60, 60);
  out.push(measure('heavy smashing', 90, i => { if (i % 6 === 0) g.sim.explode(75 + (i * 7) % 90, 3 + i % 20, 20 + (i * 11) % 80, i % 30 === 0 ? 9 : 4, i % 30 === 0 ? 'mega' : 'rocket'); }));
  for (let x = 12; x < 240; x += 9) for (let z = 12; z < 240; z += 9) g.sim.explode(x, 3, z, 7);
  look(120, 120, 130);
  out.push(measure('whole city coming down', 90));
  g.sim.rebuild();
  out.push(measure('building it back', 60));
  for (let i = 0; i < 400; i++) g.advanceOnly(1 / 60); // let the rebuild finish
  view.night = true; view.dusk = 1;
  look(25, 57, 38); out.push(measure('playing at night', 20));
  look(120, 120, 130); out.push(measure('zoomed out at night', 10));
  return out;
});
console.table(result);
if (errors.length) console.log(errors.slice(0, 5));
await browser.close();
