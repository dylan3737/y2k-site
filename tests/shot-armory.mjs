// A picture of a dragon wearing all its armory, and an egg beside its tender, for looking at (not a check).
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
const out = process.argv[2] || 'armory.png';
const server = await serve();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 900, height: 500 }, deviceScaleFactor: 4 });
const T = Date.now();
await ctx.addInitScript((items) => { localStorage.setItem('reaper-companion', JSON.stringify(items)); }, {
  guided: true,
  crypt: { souls: 500, skeletons: 2, kinds: ['digger', 'tender'], born: [T - 3600000, T - 3600000 + 1], rank: 2, at: T,
    dragon: { element: process.argv[3] || 'ember', stage: Number(process.argv[4] || 3), xp: 1500, bond: 60, armory: { barding: 1, claws: 2, gorget: 3, mail: 2 }, at: T, caredAt: T } }
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/y2k-site/desktop/renderer/index.html`);
await page.waitForTimeout(1500);
await page.screenshot({ path: out, clip: JSON.parse(process.env.CLIP || '{"x":0,"y":200,"width":900,"height":300}') });
await browser.close();
server.close();
