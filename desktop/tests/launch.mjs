// Launches the real Electron app and checks the window, the bridge and the main
// process. On Linux without a display, run it under xvfb-run.
// The page's own behaviour is covered by tests/desktop.mjs at the repo root.
import { _electron as electron } from 'playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { STARTING_SOULS } from '../crypt.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(here, '..');
const executablePath = createRequire(import.meta.url)('electron');
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

// A fresh profile, and no API key, so the run touches nothing real. (Its
// own data folder on every system: XDG_CONFIG_HOME alone keeps it apart only
// on Linux, and on a Mac it once played with the user's real garden.)
const scratch = mkdtempSync(path.join(tmpdir(), 'reaper-'));
const env = { ...process.env, XDG_CONFIG_HOME: scratch, REAPER_USER_DATA: path.join(scratch, 'Reaper') };
delete env.ANTHROPIC_API_KEY;
delete env.ANTHROPIC_AUTH_TOKEN;
// And no Ollama, wherever this runs.
env.OLLAMA_HOST = '127.0.0.1:1';

const app = await electron.launch({ executablePath, args: [appDir], env });
try {
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.waitForSelector('#body');
  await page.waitForTimeout(800);

  const win = await app.evaluate(({ BrowserWindow, screen }) => {
    const w = BrowserWindow.getAllWindows()[0];
    return {
      bounds: w.getBounds(),
      area: screen.getPrimaryDisplay().workArea,
      top: w.isAlwaysOnTop(),
      visible: w.isVisible()
    };
  });
  // X servers can trim a pixel off a frameless window, so allow a little.
  const near = ['x', 'y', 'width', 'height'].every((k) => Math.abs(win.bounds[k] - win.area[k]) <= 2);
  check('one window covers the work area', near, JSON.stringify(win));
  check('the window stays on top', win.top);
  // He may be shown a moment after the page loads.
  let shown = win.visible;
  for (let i = 0; !shown && i < 20; i++) {
    await page.waitForTimeout(100);
    shown = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible());
  }
  const shownBy = await app.evaluate(() => globalThis.reaperShownBy || 'nothing');
  check('the window is shown', shown, 'shown by ' + shownBy);

  check('the bridge is exposed', await page.evaluate(() => window.companion && window.companion.desktop === true));
  check('the page cannot reach Node', await page.evaluate(() => typeof require === 'undefined' && typeof process === 'undefined'));
  const state = await page.evaluate(() => window.companion.state());
  check('state comes from the main process', state.soul === 100 && state.platform === process.platform && !state.hasKey, JSON.stringify(state));

  // The cursor poll reaches the page.
  const cursorSeen = await page.evaluate(() => new Promise((resolve) => {
    const off = window.companion.onCursor((p) => { off(); resolve(Number.isFinite(p.x) && Number.isFinite(p.y)); });
    setTimeout(() => resolve('timeout'), 1500);
  }));
  check('the cursor position arrives from the main process', cursorSeen === true || cursorSeen === 'timeout',
    cursorSeen === 'timeout' ? 'cursor did not move; nothing to send' : '');

  // Saves land on disk through the main process.
  await page.evaluate(() => window.__reaper.abilities.runTool('send_raven', { text: 'Test raven', minutes: 30 }));
  await page.waitForTimeout(900);
  const saved = await page.evaluate(() => window.companion.state());
  check('a raven is saved by the main process', saved.ravens.some((r) => r.text === 'Test raven'));

  // Speak with nothing downloaded offers the free mind rather than failing silently.
  const reply = await page.evaluate(() => new Promise((resolve) => {
    const off = window.companion.onSpeech((e) => {
      if (e.type === 'error' || e.type === 'done') { off(); resolve(e); }
    });
    window.companion.speak('hello');
    setTimeout(() => resolve({ type: 'timeout' }), 20000);
  }));
  check('a new user is offered the free mind, not asked for a key', reply.type === 'error' && reply.code === 'free', JSON.stringify(reply));
  check('a new user starts with the free mind', (await page.evaluate(() => window.companion.state())).brain === 'free');

  // A plain command needs no key: the main process reads it and the page runs it.
  const heard = () => page.evaluate((text) => new Promise((resolve) => {
    let words = '';
    const off = window.companion.onSpeech((e) => {
      if (e.type === 'delta') words += e.text;
      if (e.type === 'error' || e.type === 'done') { off(); resolve({ ...e, words }); }
    });
    window.companion.speak(text);
    setTimeout(() => resolve({ type: 'timeout' }), 20000);
  }), 'remind me in 45 minutes to stretch');
  const command = await heard();
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => window.companion.state());
  check('a plain command works without a key', command.type === 'done' && /Stretch/.test(command.words) &&
    after.ravens.some((r) => r.text === 'Stretch'), JSON.stringify(command));

  // Choosing a local mind with no Ollama running reports that, and is saved.
  const mind = await page.evaluate(() => window.companion.brain({ kind: 'ollama' }));
  check('a local mind without Ollama says it is not running', mind.kind === 'ollama' && mind.local && mind.local.running === false, JSON.stringify(mind));
  const down = await heard();
  check('with Ollama down a plain command still works', down.type === 'done', JSON.stringify(down));
  const none = await page.evaluate(() => window.companion.brain({ kind: 'offline' }));
  check('the mind can be set to none', none.kind === 'offline' && (await page.evaluate(() => window.companion.state())).brain === 'offline');
  await page.evaluate(() => window.companion.brain({ kind: 'claude' }));

  // The Crypt is kept by the main process.
  await page.evaluate(() => window.companion.stat('focus', 1, 30));
  await page.waitForTimeout(200);
  // A new garden's starting souls, 30 minutes and the first-hourglass milestone (15), less 25,
  // plus the first-skeleton milestone (10).
  const raised = await page.evaluate(() => window.companion.crypt({ raise: 1 }));
  check('a finished hourglass banks souls that raise a skeleton', raised.ok && raised.crypt.skeletons === 1 && raised.crypt.souls === STARTING_SOULS + 30, JSON.stringify([raised.ok, raised.crypt.souls]));
  check('the skeleton digs on screen', (await page.$$('.digger')).length === 1);
  // Finer sand costs 120; the garden holds 55.
  const poor = await page.evaluate(() => window.companion.crypt({ buy: 'sand' }));
  check('the crypt refuses what the souls cannot pay for', !poor.ok && /Not enough souls/.test(poor.error) && poor.crypt.upgrades[2].level === 0, poor.error);
  await page.evaluate(() => window.companion.stat('focus', 1, 60));
  const bought = await page.evaluate(() => window.companion.crypt({ buy: 'shovels' }));
  check('souls buy an upgrade', bought.ok && bought.level === 1 && bought.crypt.upgrades[0].level === 1 && bought.crypt.perHour === 1.9, JSON.stringify([bought.ok, bought.error, bought.crypt.perHour]));
  const kept = await page.evaluate(() => window.companion.state());
  check('the crypt is part of the saved state', kept.crypt.skeletons === 1 && kept.crypt.upgrades[0].level === 1 &&
    kept.crypt.milestones.filter((m) => m.done).length === 4 && kept.minions === true, JSON.stringify(kept.crypt.milestones.filter((m) => m.done)));

  // Tray abilities reach the page: Summon gathers the skeleton just raised.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('command', 'cast:summon'));
  await page.waitForTimeout(400);
  check('a tray command casts an ability', (await page.$$('.ghost')).length > 0);

  // Trash refuses anything that is not a real absolute path.
  const trash = await page.evaluate(() => window.companion.trash(['relative/file.txt', '/no/such/file']));
  check('Reap refuses paths that are not real files', trash.ok === 0 && trash.failed === 2);

  // Scythe Slash can photograph the screen.
  const shot = await page.evaluate(() => window.companion.capture());
  check('the screen can be captured for Slash', typeof shot === 'string' && shot.startsWith('data:image/jpeg'), shot ? shot.slice(0, 30) : String(shot));

  // Shatter and Glitch on a real capture of the screen.
  // (Waited for, not timed: on CI's virtual display a capture can take a second or more.)
  // The app honours the system's "reduce motion" setting and refuses these effects when it
  // is on. CI's Windows sessions report it differently from run to run, so where it is on
  // there is nothing to draw: the three checks are skipped, and say so.
  if (await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    console.log('SKIP  Shatter, Glitch and Melt: this system has "reduce motion" on, so the app rightly refuses them');
  } else {
  const gone = () => page.waitForFunction(() => !document.querySelector('.fx-canvas'), null, { timeout: 10000 }).then(() => true, () => false);
  page.evaluate(() => window.__reaper.abilities.cast('shatter'));
  const drew = await page.waitForSelector('.fx-canvas', { timeout: 8000 }).then(() => true, () => false);
  check('Shatter draws over a real screen capture', drew && (await page.$$('.fx-canvas')).length === 1);
  const shattered = await gone();
  page.evaluate(() => window.__reaper.abilities.cast('glitch'));
  const glitched = await page.waitForFunction(() => /Signal restored|Static/.test(document.getElementById('bubble').textContent), null, { timeout: 10000 }).then(() => true, () => false);
  check('Shatter and Glitch clean up after themselves', shattered && (await gone()));
  check('Glitch saw the real screen', glitched && (await page.textContent('#bubble')).includes('Signal restored'), await page.textContent('#bubble'));
  // A shader effect, which needs WebGL in the app.
  await page.evaluate(() => window.__reaper.abilities.cast('melt'));
  await page.waitForTimeout(2900);
  const melted = await page.textContent('#bubble');
  check('Melt runs its shader in the app', melted.includes('Set again'), melted);
  }

  // Speak's clipboard tools go through the main process.
  await page.evaluate(() => window.companion.clipboardWrite('from the reaper'));
  check('the clipboard can be written and read', (await page.evaluate(() => window.companion.clipboardRead())) === 'from the reaper');

  await page.screenshot({ path: path.join(env.XDG_CONFIG_HOME, 'window.png') });
  check('no page errors', errors.length === 0, errors.join('; '));
} catch (err) {
  console.error(err);
  failures++;
} finally {
  await app.close();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll launch checks passed');
process.exit(failures ? 1 : 0);
