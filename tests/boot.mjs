// A quick check that the page starts and runs without errors (about 15 seconds),
// to run before the long page tests (tests/desktop.mjs, about 15 minutes). A
// change that breaks the page's startup, such as removing an element the code
// still draws into, fails here at once. Run with `npm run test:boot`.
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const server = await serve();
const URL_ = `http://127.0.0.1:${server.address().port}/y2k-site/desktop/renderer/index.html`;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

// Where an error happened, for whoever has to fix it: the first frame inside the
// page's own files, as "desktop/renderer/app.js:128", with that line's text.
function where(stack) {
  for (const line of String(stack || '').split('\n')) {
    const m = /\/y2k-site\/(desktop\/[^\s:)]+):(\d+):\d+/.exec(line);
    if (!m) continue;
    let text = '';
    try { text = fs.readFileSync(m[1], 'utf8').split('\n')[Number(m[2]) - 1].trim().slice(0, 120); } catch { /* not found */ }
    return ' [at ' + m[1] + ':' + m[2] + (text ? ': ' + text : '') + ']';
  }
  return '';
}

// A fresh page with the saved state given, and its errors collected.
async function open(storage) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript((items) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    if (items) localStorage.setItem('reaper-companion', JSON.stringify(items));
  }, storage);
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message + where(e.stack)));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) page.errors.push(r.status() + ' ' + r.url()); });
  await page.goto(URL_);
  await page.waitForTimeout(1500);
  return page;
}

try {
  // A first run (the guide shows), and a saved one with the soul part-spent and a timer running.
  const states = {
    'a first run': undefined,
    'a saved one': { guided: true, soul: 40, crypt: { souls: 50 }, hourglass: { ends: Date.now() + 600000, total: 600000 } }
  };
  for (const [name, storage] of Object.entries(states)) {
    const page = await open(storage);
    check(name + ': it starts without errors', page.errors.length === 0, page.errors.join('; '));
    check(name + ': he is on the page', (await page.$('#body')) !== null);
    // A click opens his ring, and a second closes it.
    await page.click('#body', { force: true }).catch(() => {});
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    check(name + ': his ring opens and closes without errors', page.errors.length === 0, page.errors.join('; '));
    // The page carries on for a few seconds (the sand, the soul, the ghosts).
    await page.waitForTimeout(3000);
    check(name + ': it carries on without errors', page.errors.length === 0, page.errors.join('; '));
    await page.context().close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log(failures ? failures + ' check(s) failed' : 'All boot checks passed');
process.exit(failures ? 1 : 0);
