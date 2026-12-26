// Opens the game in a headless Chrome for testing (software graphics: slow, but the picture is true).
import { chromium } from 'playwright-core';
export const URL = process.env.URL || 'http://localhost:5300/';
export async function open(width = 1280, height = 720) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  await page.goto(URL);
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 }).catch(e => { console.log(errors); throw e; });
  return { browser, page, errors };
}
