// Puts screenshots side by side on one sheet, to look through them quickly: node tools/sheet.mjs out.png a.png b.png ...
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [out, ...files] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 100 } });
await page.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:1fr 1fr;gap:4px;font:20px monospace;color:#ff0">` +
  files.map(f => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(f).toString('base64')}"><b style="position:absolute;left:4px;bottom:2px;background:#000">${f.split('/').pop()}</b></div>`).join(''));
await page.screenshot({ path: out, fullPage: true });
await browser.close();
