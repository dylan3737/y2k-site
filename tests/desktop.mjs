// Browser checks for the desktop companion's page (desktop/renderer). In a tab
// the page uses its stand-in for the Electron bridge, so this needs no Electron.
// Run with `npm run test:desktop`.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const server = await serve();
const URL_ = `http://127.0.0.1:${server.address().port}/y2k-site/desktop/renderer/index.html`;
// Software WebGL, so the shader effects (Vortex, Burn, Melt) run without a GPU.
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

let context = null;
async function open(storage = {}) {
  if (context) await context.close();
  context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // The first-run guide has been seen, and the garden starts empty (a real new
  // one starts with enough for a sprite), unless a test says otherwise.
  await context.addInitScript((items) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('reaper-companion', JSON.stringify(items));
  }, { guided: true, crypt: { souls: 0 }, ...storage });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) page.errors.push(r.status() + ' ' + r.url()); });
  await page.goto(URL_);
  await page.waitForTimeout(300);
  return page;
}

// Sends a Speak tool call into the page; the outcome lands in window.__toolOut.
const toolCallOn = (page, name, input) => page.evaluate(([n, i]) => {
  window.__toolOut = undefined;
  const id = String(Math.random());
  const off = window.__companion.on('tool-result', (r) => { if (r.id === id) { off(); window.__toolOut = r.outcome; } });
  window.__companion.emit('tool-call', { id, name: n, input: i });
}, [name, input]);

const mode = (page) => page.evaluate(() => window.__reaper.mode);
const soul = (page) => page.evaluate(() => window.__reaper.soul);
const visible = (page, sel) => page.evaluate((s) => {
  const n = document.querySelector(s);
  return !!n && !n.closest('[hidden]') && getComputedStyle(n).display !== 'none';
}, sel);
const bodyCenter = (page) => page.evaluate(() => {
  const r = document.getElementById('body').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});

// Open his ring and cast. During a hunt a ghost can be flying over him, and a
// click there catches it instead (as it should), so try until the ring is open.
async function castFromRing(page, id) {
  for (let i = 0; i < 6 && !(await visible(page, '#ring')); i++) {
    await page.click('#body', { force: true });
    await page.waitForTimeout(260);
  }
  // The screen effects are behind the Effects button.
  if (!(await page.$(`.ring-btn[data-id="${id}"]`)) && (await page.$('.ring-btn[data-id="effects"]'))) {
    await page.click('.ring-btn[data-id="effects"]', { force: true, timeout: 5000 });
    await page.waitForTimeout(150);
  }
  await page.click(`.ring-btn[data-id="${id}"]`, { force: true, timeout: 5000 });
  await page.waitForTimeout(150);
}

try {
  // The first-run guide, walked through as a newcomer would.
  {
    const g = await open({ guided: false, wander: false, muted: true, crypt: undefined });
    const step = () => g.evaluate(() => window.__reaper.guide.step);
    check('the first time, the guide shows instead of a greeting', !!(await g.waitForSelector('.guide', { timeout: 4000 }).catch(() => null)) && (await step()) === 0);
    const b = await g.locator('#body').boundingBox();
    await g.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await g.mouse.down();
    await g.mouse.move(b.x + b.width / 2 - 120, b.y + b.height / 2 - 60, { steps: 8 });
    await g.mouse.up();
    await g.waitForTimeout(600);
    check('guide: dragging him and letting go is step one done', (await step()) === 1, String(await step()));
    await g.evaluate(() => window.__reaper.retarget());
    await g.click('#body', { force: true });
    await g.waitForTimeout(600);
    check('guide: opening his ring is step two', (await step()) === 2, String(await step()));
    await g.click('.ring-btn[data-id="crypt"]', { force: true });
    await g.waitForTimeout(600);
    check('guide: opening the Garden is step three', (await step()) === 3, String(await step()));
    check('a new garden has just enough for a moss sprite', (await g.evaluate(() => window.__reaper.crypt.get().souls)) >= 25);
    await g.click('#card [aria-label^="Raise a moss sprite"]');
    await g.waitForTimeout(600);
    check('guide: raising a first sprite is step four; reaping is explained, with Next', (await step()) === 4 &&
      /reap/.test(await g.textContent('.guide')) && !!(await g.$('.guide .chip:has-text("Next")')), String(await step()));
    await g.click('.guide .chip:has-text("Next")');
    await g.waitForTimeout(300);
    await g.evaluate(() => window.__reaper.dragon.open());
    await g.waitForTimeout(200);
    await g.click('#card .chip:has-text("Take the egg")');
    await g.waitForTimeout(600);
    check('guide: taking the egg leads to the last step, about Speak', (await step()) === 6 && /Speak/.test(await g.textContent('.guide')), String(await step()));
    await g.click('.guide .chip:has-text("Done")');
    await g.waitForTimeout(300);
    check('done, the guide goes, and is remembered', !(await g.$('.guide')) && (await g.evaluate(() => window.__companion.read().guided)) === true);
    await g.reload();
    await g.waitForSelector('#body');
    await g.waitForTimeout(2200);
    check('and does not come back by itself', !(await g.$('.guide')));
    const shown = await g.evaluate(() => window.__reaper.abilities.runTool('show_guide', {}));
    check('Speak can show it again', shown.ok && !!(await g.$('.guide')));
    await g.click('.guide .chip:has-text("Skip the guide")');
    await g.waitForTimeout(200);
    check('and it can be skipped', !(await g.$('.guide')));
    check('no errors in the guide', g.errors.length === 0, g.errors.join('; '));
  }

  let page = await open({ wander: false });
  check('page loads without errors', page.errors.length === 0, page.errors.join('; '));
  check('reaper is drawn', await visible(page, '#body'));
  // How many pixels of his canvas are painted, and how many of them glow like his eyes.
  const drawing = () => page.evaluate(() => {
    const c = document.getElementById('sprite');
    const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let painted = 0, bright = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] > 200) painted++;
      if (px[i + 3] > 200 && px[i] > 240 && px[i + 1] > 190 && px[i + 2] > 90 && px[i + 2] < 215) bright++;
    }
    return { painted, bright, w: c.width, h: c.height };
  });
  const awake = await drawing();
  check('his figure is painted, with his eyes alight', awake.painted > 2000 && awake.bright > 20, JSON.stringify(awake));
  await page.evaluate(() => window.__companion.emit('away', { away: true }));
  await page.waitForTimeout(2600);
  const asleep = await drawing();
  check('asleep, his eyes are shut', (await page.evaluate(() => window.__reaper.look.state.open)) < 0.02 && asleep.bright < awake.bright / 2 && asleep.painted > 2000, JSON.stringify({ awake, asleep }));
  await page.evaluate(() => window.__companion.emit('away', { away: false, minutes: 0 }));
  await page.waitForTimeout(900);
  check('and open when he wakes', (await page.evaluate(() => window.__reaper.look.state.open)) > 0.9);
  check('soul starts full', (await soul(page)) === 100);

  // The ring
  await page.click('#body', { force: true });
  await page.waitForTimeout(300);
  const buttons = await page.$$eval('.ring-btn', (b) => b.map((x) => x.dataset.id));
  const EFFECT_IDS = ['slash', 'shatter', 'glitch', 'vortex', 'burn', 'melt', 'soulrip'];
  check('click opens the ring: ten buttons, the effects behind one', buttons.length === 10 && buttons.includes('effects') && buttons.includes('arts') &&
    !buttons.includes('dragonbreath') && buttons.includes('dragon') && !buttons.some((b) => EFFECT_IDS.includes(b)), buttons.join(','));
  const overlap = await page.$$eval('.ring-btn', (b) => {
    const boxes = b.map((x) => x.getBoundingClientRect());
    return boxes.some((a, i) => boxes.some((c, j) => i < j && a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom));
  });
  check('ring buttons do not overlap', !overlap);
  const onScreen = await page.$$eval('.ring-btn', (b) => b.every((x) => {
    const r = x.getBoundingClientRect();
    return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  }));
  check('every ring button is on screen', onScreen);
  await page.click('.ring-btn[data-id="effects"]');
  await page.waitForTimeout(250);
  const fx = await page.$$eval('.ring-btn', (b) => b.map((x) => x.dataset.id));
  check('Effects opens a ring of the seven effects, and Back', fx.length === 8 && EFFECT_IDS.every((id) => fx.includes(id)) && fx.includes('back'), fx.join(','));
  await page.click('.ring-btn[data-id="back"]');
  await page.waitForTimeout(250);
  check('Back returns to the main ring', (await page.$$('.ring-btn')).length === 10 && !!(await page.$('.ring-btn[data-id="effects"]')));
  await page.keyboard.press('Escape');
  check('Escape closes the ring', !(await visible(page, '#ring')));

  // Hum toggles
  const humming = () => page.evaluate(() => window.__reaper.abilities.byId.hum.active());
  await castFromRing(page, 'hum');
  check('Hum starts the music box', await humming());
  check('Hum costs 5 soul', (await soul(page)) === 95);
  await castFromRing(page, 'hum');
  check('casting Hum again stops it for free', !(await humming()) && (await soul(page)) >= 95);

  // Reaping: drop him on a skeleton, and hunt what bursts out
  page = await open({ wander: false, muted: true, soul: 80,
    crypt: { souls: 0, skeletons: 1, born: [Date.now() - 3.5 * 3600000], total: 0, at: Date.now() } });
  check('a skeleton that dug 3.5 hours holds 4 ghosts', (await page.evaluate(() => window.__reaper.crypt.get().bones[0].ripe)) === 4);
  // His greeting comes a moment after he does: let it pass, so what he says next is about the reaping.
  await page.waitForSelector('#bubble:not([hidden])', { timeout: 4000 }).catch(() => {});
  const bone = await page.locator('.field .digger').boundingBox();
  const from = await bodyCenter(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // His feet are half his height below his middle; land them on the skeleton.
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(from.x + (bone.x + bone.width / 2 - from.x) * i / 12, from.y + (bone.y + bone.height / 2 - 40 - from.y) * i / 12);
    await page.waitForTimeout(20);
  }
  await page.waitForTimeout(150);
  check('the skeleton under him lights up', await page.$eval('.field .digger', (n) => n.classList.contains('is-aimed')));
  await page.mouse.up();
  check('he pulls out his scythe to reap', await page.waitForFunction(() => window.__reaper.look.reaping, null, { timeout: 2000 }).then(() => true, () => false));
  // It bursts when the blade lands.
  await page.waitForSelector('.ghost', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(100);
  check('dropping him on it reaps it: its 4 ghosts burst out, and it is gone for good', (await page.$$('.ghost:not(.is-caught)')).length === 4 &&
    (await page.$$('.field .digger')).length === 0 && (await page.$$('.field .seed')).length === 0 &&
    (await page.evaluate(() => window.__reaper.crypt.get().bones.length)) === 0,
  String((await page.$$('.ghost')).length));
  check('he says so', (await page.textContent('#bubble')).includes('4 ghosts'), await page.textContent('#bubble'));
  const before = await soul(page);
  await page.waitForTimeout(600);
  const at = await page.evaluate(() => {
    const r = Array.from(document.querySelectorAll('.ghost:not(.is-caught)'), (n) => n.getBoundingClientRect())
      .find((b) => b.left > 0 && b.right < innerWidth && b.top > 0 && b.bottom < innerHeight);
    return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (at) await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(100);
  check('clicking a ghost catches it for points', /SCORE [1-9]/.test(await page.textContent('.score')), await page.textContent('.score'));
  check('a caught ghost gives soul back', (await soul(page)) > before);
  // Slash during a hunt catches every ghost still loose, which ends the hunt.
  await castFromRing(page, 'slash');
  check('Slash draws the cut', !!(await page.waitForSelector('.slash-line', { state: 'attached', timeout: 3000 }).catch(() => null)));
  await page.waitForTimeout(1400);
  check('Slash catches every loose ghost, and the hunt ends', (await page.$$('.ghost:not(.is-caught)')).length === 0 &&
    !(await page.evaluate(() => window.__reaper.abilities.hunting)));
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => window.__reaper.crypt.get());
  check('the crypt pays for the catch and keeps the score', after.souls >= 40 && after.score >= 40 && after.skeletons === 0,
    JSON.stringify({ souls: after.souls, score: after.score }));
  const best = await page.evaluate(() => window.__companion.read().best);
  check('best score is saved', best >= 40, String(best));

  // Summon: the Gathering. Every skeleton bursts at once, for one big hunt.
  const ripeFor = (h) => Date.now() - h * 3600000;
  page = await open({ wander: false, muted: true, soul: 100,
    crypt: { souls: 0, skeletons: 3, born: [ripeFor(2.5), ripeFor(2.4), ripeFor(2.3)], total: 0, at: Date.now() } });
  await page.evaluate(() => { Math.random = () => 0.9; });
  await castFromRing(page, 'summon');
  await page.waitForTimeout(400);
  check('Summon gathers every skeleton: 3 ghosts each, and one more for each past the first', (await page.$$('.ghost:not(.is-caught)')).length === 11,
    String((await page.$$('.ghost')).length));
  check('he calls them', (await page.textContent('#bubble')).includes('The garden answers'), await page.textContent('#bubble'));
  check('and they are all gone, no seeds left', (await page.$$('.field .seed')).length === 0 && (await page.$$('.field .digger')).length === 0 &&
    (await page.evaluate(() => window.__reaper.crypt.get().bones.length)) === 0);
  await castFromRing(page, 'slash');
  await page.waitForTimeout(2200);
  const feast = await page.evaluate(() => window.__reaper.crypt.get());
  check('the big hunt pays for every ghost', feast.souls >= 110 && !(await page.evaluate(() => window.__reaper.abilities.hunting)), String(feast.souls));
  await page.waitForTimeout(2000);
  check('no wraith when the dice say not', !(await page.$('.wraith')));

  // Sometimes something else answers the call: a wraith, after the hunt.
  page = await open({ wander: false, muted: true, soul: 100, crypt: { souls: 0, skeletons: 1, total: 0, at: Date.now() } });
  await page.evaluate(() => { Math.random = () => 0.1; });
  await castFromRing(page, 'summon');
  await page.waitForTimeout(300);
  await castFromRing(page, 'slash');
  await page.waitForTimeout(3600);
  check('sometimes a wraith answers too, once the hunt is over', !!(await page.$('.wraith')) && (await page.textContent('.score')).startsWith('WRAITH'),
    await page.textContent('#bubble'));
  const soulsBefore = await page.evaluate(() => window.__reaper.crypt.get().souls);
  for (let i = 0; i < 12; i++) {
    const w = await page.$eval('.wraith', (n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).catch(() => null);
    if (!w) break;
    await page.mouse.click(w.x, w.y);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(500);
  const won = await page.evaluate(() => window.__reaper.crypt.get());
  check('struck 12 times, the first wraith falls: souls, and the next tier is up', /falls/.test(await page.textContent('#bubble')) &&
    won.souls >= soulsBefore + 40 && won.wraiths.beaten === 1, await page.textContent('#bubble'));

  // With no workers, Summon is never for nothing: the soil gives a first one.
  page = await open({ wander: false, muted: true, soul: 100 });
  await castFromRing(page, 'summon');
  await page.waitForTimeout(400);
  check('with no skeletons, Summon raises the first', (await page.evaluate(() => window.__reaper.crypt.get().skeletons)) === 1 &&
    (await page.$$('.field .digger')).length === 1 && (await page.textContent('#bubble')).includes('Grow'), await page.textContent('#bubble'));

  // The sprites live: they work, then wander off; a full one blooms and leaks wisps; they hop when he comes near.
  page = await open({ wander: false, muted: true,
    crypt: { souls: 0, skeletons: 2, born: [ripeFor(7), ripeFor(0.2)], total: 0, at: Date.now() } });
  await page.waitForTimeout(1000);
  const startX = await page.$$eval('.field .digger', (ns) => ns.map((n) => n.getBoundingClientRect().left));
  await page.evaluate(() => { Math.random = () => 0.3; window.__reaper.crypt.stir(); });
  await page.waitForTimeout(1200);
  check('done working, a sprite walks somewhere new, and leaves no dirt behind', (await page.$$('.mound')).length === 0 &&
    (await page.$$('.field .digger.is-walking')).length === 2 &&
    (await page.$$eval('.field .digger', (ns) => ns.map((n) => n.getBoundingClientRect().left))).some((x, i) => Math.abs(x - startX[i]) > 10));
  check('a full one rattles and leaks wisps', (await page.$$('.field .digger.is-ripe')).length === 1 && (await page.$$('.wisp')).length > 0);
  check('each sprite\'s sprout shows how ripe it is: a bloom when full, a seedling when new', await page.evaluate(() => {
    const stages = [...document.querySelectorAll('.field .digger')].map((n) => n.style.getPropertyValue('--stage')).sort();
    const bloom = document.querySelector('.field .digger.is-ripe .sprout');
    return stages.join() === '1,6' && !!bloom && /sprout\.png/.test(getComputedStyle(bloom).backgroundImage);
  }));
  check('a rare ghost is a spirit-light', await page.evaluate(() => {
    const g = document.createElement('div');
    g.className = 'ghost is-golden';
    document.body.appendChild(g);
    const look = getComputedStyle(g, '::before').backgroundImage;
    g.remove();
    return /spiritlight\.png/.test(look);
  }));
  // Picking one up: it dangles, and dropped, it falls back to the ground.
  await page.evaluate(() => window.__reaper.crypt.stir());
  await page.waitForTimeout(100);
  const pick = await page.locator('.field .digger').last().boundingBox();
  await page.mouse.move(pick.x + pick.width / 2, pick.y + 20);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(pick.x + pick.width / 2 + i * 25, pick.y + 20 - i * 30);
    await page.waitForTimeout(20);
  }
  const up = await page.locator('.field .digger').last().boundingBox();
  check('a skeleton can be picked up and carried', !!(await page.$('.field .digger.is-held')) &&
    up.y < pick.y - 150 && up.x > pick.x + 150, JSON.stringify([pick, up]));
  check('and while it is held, the reaper cannot be aimed at it', (await page.evaluate((p) => window.__reaper.crypt.diggerAt(p), { x: up.x + up.width / 2, y: up.y + 20 })) === -1);
  await page.mouse.up();
  await page.waitForTimeout(800);
  const landed = await page.locator('.field .digger').last().boundingBox();
  check('let go, it falls back to the ground where it was dropped, and digs', Math.abs(landed.y + landed.height - 800) < 2 &&
    Math.abs((landed.x + landed.width / 2) - (up.x + up.width / 2)) < 15 && !(await page.$('.digger.is-held')), JSON.stringify([up, landed]));
  // Stirred until it is not walking (a walker is never startled), then he comes
  // near where it is right now.
  await page.evaluate(() => {
    const crypt = window.__reaper.crypt;
    for (let i = 0; i < 4 && document.querySelector('.field .digger').classList.contains('is-walking'); i++) crypt.stir();
    const r = document.querySelector('.field .digger').getBoundingClientRect();
    crypt.near({ x: r.left + r.width / 2, y: r.top }, true);
  });
  check('one hops when he comes near', (await page.$$('.field .digger.is-startled')).length >= 1);

  // Hourglass
  page = await open({ wander: false });
  await castFromRing(page, 'hourglass');
  check('Hourglass opens its card', await visible(page, '#card'));
  await page.click('#card .chip:has-text("25 min")');
  await page.waitForTimeout(1100);
  check('picking a length starts the sand', await visible(page, '#sand'));
  check('the hourglass costs 10 soul', (await soul(page)) === 90);
  const saved = await page.evaluate(() => window.__companion.read().hourglass);
  check('the timer is saved', !!saved && saved.total === 25 * 60000);

  // Raven
  await castFromRing(page, 'raven');
  await page.fill('#card input', 'Feed the cat');
  await page.click('#card .chip >> text="1 min"');
  const sentAt = Date.now();
  await page.click('#card .chip:has-text("Send")');
  const ravens = await page.evaluate(() => window.__companion.read().ravens);
  check('a raven is scheduled and saved', ravens.length === 1 && ravens[0].text === 'Feed the cat');
  check('a raven can be sent for one minute', Math.abs(ravens[0].at - sentAt - 60000) < 2000, String(ravens[0].at - sentAt));
  page = await open({ wander: false, ravens: [{ id: 'r1', at: Date.now() - 1000, text: 'Stretch' }] });
  await page.waitForTimeout(1300);
  check('a due raven flies in with its note', (await page.textContent('.raven-note')).includes('Stretch'));
  await page.click('.raven-note .chip:has-text("Done")');
  check('Done sends the raven away', !(await page.$('.raven-note')));

  // Tools from Speak, through the bridge
  const tool = (name, input) => page.evaluate(([n, i]) => new Promise((resolve) => {
    const id = String(Math.random());
    const off = window.__companion.on('tool-result', (r) => { if (r.id === id) { off(); resolve(r.outcome); } });
    window.__companion.emit('tool-call', { id, name: n, input: i });
  }), [name, input]);
  let out = await tool('send_raven', { text: 'Oven', minutes: 0 });
  check('a tool call with bad input is refused', out.ok === false);
  out = await tool('send_raven', { text: 'Oven', minutes: 20 });
  check('send_raven schedules a reminder', out.ok === true && !!out.result.id);
  out = await tool('list_ravens', {});
  check('list_ravens lists it', out.ok && out.result.some((r) => r.text === 'Oven'));
  out = await tool('cancel_raven', { id: out.result[0].id });
  check('cancel_raven cancels it', out.ok && out.result.cancelled === true);
  out = await tool('set_hourglass', { minutes: 25.5 });
  check('set_hourglass refuses a fraction', out.ok === false);
  out = await tool('set_hourglass', { minutes: 25 });
  check('set_hourglass starts the sand', out.ok && await visible(page, '#sand'));
  out = await tool('cast', { ability: 'hum' });
  check('cast runs an ability', out.ok && await page.evaluate(() => window.__reaper.abilities.byId.hum.active()));
  await page.evaluate(() => window.__reaper.abilities.cast('hum'));
  out = await tool('cast', { ability: 'speak' });
  check('cast refuses abilities outside its list', out.ok === false);
  out = await tool('get_harvest', {});
  check('get_harvest reports the day', out.ok && 'activeMinutes' in out.result && out.result.hourglassMinutesLeft === 25);

  // Speak card: a new user is offered the free mind, not asked for a key
  page = await open({ wander: false });
  await castFromRing(page, 'speak');
  check('Speak opens its card', await visible(page, '#card textarea'));
  await page.waitForTimeout(150);
  check('it offers the free mind\'s download, and asks for no key', await page.isVisible('#card .chip:has-text("Download")') &&
    !(await visible(page, '#card input[type=password]')) && (await page.textContent('#card')).includes('2.3 GB'), await page.textContent('#card'));
  await page.fill('#card textarea', 'hello');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  check('the question shows in the card', (await page.textContent('.line.you')) === 'hello');
  check('the free mind\'s offer has no key button', !(await page.isVisible('#card .chip:has-text("Use a key")')));
  // The download, with its progress.
  const seenProgress = page.evaluate(() => new Promise((resolve) => {
    const widths = [];
    const look = setInterval(() => {
      const fill = document.querySelector('#card .progress span');
      if (fill) widths.push(fill.style.width);
      if (window.__companion.free && window.__companion.free.installed) { clearInterval(look); resolve(widths); }
    }, 10);
  }));
  await page.click('#card .chip:has-text("Download")');
  const widths = await seenProgress;
  await page.waitForTimeout(150);
  check('the download shows its progress', widths.some((w) => w !== '0.0%' && w !== '100.0%'), widths.join(' '));
  check('when it is done he is ready to talk', (await page.textContent('.log')).includes('his mind is here') &&
    !(await page.isVisible('#card .chip:has-text("Download")')));
  // A mind that would not wake offers the other ways.
  await page.evaluate(() => window.__companion.emit('speech', { type: 'error', code: 'free', message: 'My free mind would not wake.' }));
  await page.waitForTimeout(100);
  check('trouble with the free mind is shown', (await page.textContent('.log')).includes('would not wake'));
  // Ollama, for those who run it, from the Speak card.
  await page.evaluate(() => window.__reaper.speak.close());
  await page.evaluate(async () => {
    const { companion } = await import('./bridge.js');
    window.__companion.local = { running: false, models: [], using: null };
    await companion.brain({ kind: 'ollama' });
  });
  await page.evaluate(() => window.__companion.emit('speech', { type: 'error', code: 'local', message: 'Ollama is not running.' }));
  await page.evaluate(() => window.__reaper.speak.open());
  await page.waitForTimeout(150);
  check('trouble with Ollama offers the other ways', await page.isVisible('#card .chip:has-text("Commands only")'));
  await page.click('#card .chip:has-text("Commands only")');
  await page.waitForTimeout(150);
  check('he can go without a mind', (await page.textContent('.log')).includes('no mind borrowed') &&
    (await page.evaluate(() => window.__companion.read().brain)) === 'offline');
  // A streamed answer with a tool call in the middle
  await page.evaluate(() => {
    const e = (d) => window.__companion.emit('speech', d);
    const box = document.querySelector('#card textarea');
    box.value = 'remind me';
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    e({ type: 'delta', text: 'As you ' });
    e({ type: 'delta', text: 'wish.' });
    e({ type: 'tool', name: 'send_raven', input: { text: 'x', minutes: 5 } });
    e({ type: 'delta', text: 'Done.' });
    e({ type: 'done' });
  });
  const lines = await page.$$eval('.log .line:not(.oops)', (l) => l.map((x) => x.className.replace('line ', '') + ':' + x.firstChild.textContent));
  const tail = lines.slice(-4).join(' | ');
  check('his answer streams in, with the spell between his words',
    tail === 'you:remind me | him:As you wish. | cast:✦ sends a raven | him:Done.', tail);

  // The Crypt: deeds bank souls, souls raise skeletons, skeletons dig
  page = await open({ wander: false });
  const banked = () => page.textContent('#card .crypt-souls');
  await page.evaluate(() => window.__reaper.abilities.cast('crypt'));
  check('the Garden opens empty', (await banked()) === '0 souls' && await page.isDisabled('#card .chip.solid'));
  await page.evaluate(async () => {
    const { companion } = await import('./bridge.js');
    companion.stat('caught', 12);
    companion.stat('reaped', 2);
    companion.stat('focus', 1, 25);
  });
  await page.waitForTimeout(100);
  // 12 ghosts, 2 files (10) and 25 minutes, plus two first-time milestones (10 and 15).
  check('ghosts, files and a finished hourglass bank souls', (await banked()) === '72 souls', await banked());
  await page.waitForTimeout(1300);
  check('a milestone is announced', /Milestone: .*First sand/.test(await page.textContent('#bubble')), await page.textContent('#bubble'));
  await page.click('#card .chip.solid');
  await page.waitForTimeout(200);
  check('souls raise a skeleton', (await banked()) === '57 souls' &&
    (await page.textContent('#card')).includes('One worker gathers 1.5 souls an hour'), await page.textContent('#card'));
  check('the moss sprite works on screen', (await page.$$('.field .digger')).length === 1);
  // It wanders, so follow it with the cursor till it fades (or a second passes).
  const isFaded = () => page.$eval('.field .digger', (n) => n.classList.contains('is-faded'));
  let fadedOver = false, bones;
  for (let i = 0; i < 20 && !fadedOver; i++) {
    bones = await page.locator('.field .digger').boundingBox();
    await page.mouse.move(bones.x + bones.width / 2, bones.y + bones.height / 2);
    await page.waitForTimeout(50);
    fadedOver = await isFaded();
  }
  await page.mouse.move(bones.x + bones.width / 2, Math.max(5, bones.y - 160));
  let fadedAway = true;
  for (let i = 0; i < 20 && fadedAway; i++) { await page.waitForTimeout(50); fadedAway = await isFaded(); }
  check('a skeleton fades while the cursor is over it, and comes back after', fadedOver && !fadedAway);
  check('the next one costs more', (await page.textContent('#card .chip.solid')).includes('32'));
  check('the other workers wait for a rank',
    await page.isDisabled('#card .chip[data-kind="snail"]') && await page.isDisabled('#card .chip[data-kind="bee"]') &&
    await page.isDisabled('#card .chip[data-kind="ladybug"]') &&
    (await page.textContent('#card .crypt-kinds')).includes('Opens at Ghost catcher'));

  // Upgrades
  // (Not in a streak with the one above, which would pay a tenth more.)
  await page.evaluate(async () => { window.__companion.endStreak(); (await import('./bridge.js')).companion.stat('focus', 1, 50); });
  await page.click('#card .chip[data-tab="upgrades"]');
  check('the upgrades are listed with prices', (await page.$$('#card .crypt-item')).length === 7 &&
    (await page.textContent('#card .crypt-item')).includes('Green thumbs 0/10') && (await page.textContent('#card .crypt-item .chip')) === '60');
  check('the second tier is listed, locked, and says what opens it', (await page.$$eval('#card .crypt-item', (items) => items.slice(4).map((i) => i.querySelector('.chip').textContent + '|' + i.querySelector('.chip').disabled + '|' + i.textContent.includes('Opens when'))).then((r) => r.join())) === 'Locked|true|true,Locked|true|true,Locked|true|true');
  await page.click('#card .crypt-item .chip');
  await page.waitForTimeout(200);
  // 57 + 50 minutes + 50 (a 50-minute hourglass) - 60 + 20 (the first upgrade).
  check('souls buy an upgrade', (await banked()) === '117 souls' && (await page.textContent('#card .crypt-item')).includes('Green thumbs 1/10') &&
    (await page.evaluate(() => window.__reaper.crypt.get().perHour)) === 1.9, await banked());
  check('what he cannot afford cannot be clicked', await page.isDisabled('#card .crypt-item:nth-child(3) .chip'));
  await page.click('#card .chip[data-tab="milestones"]');
  check('milestones show what is reached and what is ahead', (await page.textContent('#card .crypt-page')).includes('5 of 17 reached') &&
    (await page.$$('#card .crypt-item.is-done')).length === 5 && (await page.$$('#card .crypt-item')).length === 17);

  // Speak's tools for it
  out = await tool('get_crypt', {});
  check('Speak can count the crypt', out.ok && out.result.souls === 117 && out.result.skeletons === 1 && out.result.nextCost === 32 &&
    out.result.milestonesReached === '5 of 17' && out.result.nextMilestones.length === 3 && out.result.upgrades[0].level === 1, JSON.stringify(out));
  out = await tool('buy_upgrade', { upgrade: 'graves' });
  check('Speak can buy an upgrade', out.ok && out.result.level === 1 && out.result.souls === 27, JSON.stringify(out));
  out = await tool('buy_upgrade', { upgrade: 'lure' });
  check('Speak cannot buy one without the souls', !out.ok && /Not enough souls/.test(out.error), JSON.stringify(out));
  out = await tool('buy_upgrade', { upgrade: 'cheat' });
  check('or one that does not exist', !out.ok && /No such upgrade/.test(out.error), JSON.stringify(out));
  out = await tool('raise_worker', {});
  check('Speak cannot raise a skeleton without the souls', !out.ok && /Not enough souls/.test(out.error), JSON.stringify(out));
  // Speak and the dragon.
  out = await tool('dragon', { action: 'status' });
  check('Speak knows when there is no dragon yet', out.ok && /egg to take/.test(out.result.dragon), JSON.stringify(out));
  out = await tool('cast', { ability: 'dragonbreath' });
  check('Dragonbreath needs a dragon', !out.ok && /no dragon/i.test(out.error), JSON.stringify(out));
  out = await tool('dragon', { action: 'adopt' });
  check('Speak can take the egg when asked', out.ok && out.result.stage === 'egg', JSON.stringify(out));
  out = await tool('dragon', { action: 'status' });
  check('and tell how it is', out.ok && out.result.stage === 'egg' && typeof out.result.warmth === 'number' && Array.isArray(out.result.perks), JSON.stringify(out).slice(0, 200));
  out = await tool('dragon', { action: 'feed', souls: 5000 });
  check('a silly feeding is refused', !out.ok);
  out = await tool('dragon', { action: 'train', kind: 'hunt' });
  check('an egg cannot be trained, and Speak says why', !out.ok && /hatched/.test(out.error), JSON.stringify(out));
  // Speak and his Arts and robes.
  out = await tool('arts', { action: 'status' });
  check('Speak can read his Arts and robes', out.ok && out.result.arts.length === 4 && out.result.robes.some((r) => r.id === 'crimson' && r.worn), JSON.stringify(out).slice(0, 200));
  out = await tool('arts', { action: 'learn', art: 'scythe' });
  check('Speak cannot learn an Art without the souls', !out.ok && /Not enough souls/.test(out.error), JSON.stringify(out));
  out = await tool('arts', { action: 'wear', robe: 'void' });
  check('and wearing a robe never buys it', !out.ok && /does not own/.test(out.error), JSON.stringify(out));
  out = await tool('dragon', { action: 'wraith' });
  check('an egg cannot call a wraith', !out.ok && /drake/.test(out.error), JSON.stringify(out));
  await page.evaluate(() => window.__companion.emit('settings', { minions: false }));
  check('skeletons can be kept off the screen', (await page.$$('.field .digger')).length === 0);
  // Shut for two hours with one skeleton and sharper shovels: 3.75 souls, told on the way in.
  await page.evaluate(() => {
    const saved = window.__companion.read();
    saved.crypt.at -= 2 * 3600000;
    localStorage.setItem('reaper-companion', JSON.stringify({ ...saved, greeted: new Date().toDateString() }));
  });
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(1900);
  check('he says what was dug while the app was shut', (await page.textContent('#bubble')).includes('The garden gathered 3 souls'), await page.textContent('#bubble'));
  check('and it is in the crypt, with the upgrades kept', (await page.evaluate(() => window.__reaper.crypt.get().souls)) === 30 &&
    (await page.evaluate(() => window.__reaper.crypt.get().awayCapHours)) === 12);
  // Back from being away
  await page.evaluate(() => {
    window.__companion.emit('away', { away: true });
    window.__companion.emit('away', { away: false, minutes: 90, dug: 9 });
  });
  await page.waitForTimeout(100);
  const back = await page.textContent('#bubble');
  check('coming back reports the dig', back.includes('Gone') && back.includes('The garden gathered 9 souls'), back);

  // The other kinds, at a rank that opens them
  {
    // A sprite; the rest raised from the card.
    page = await open({ wander: false, muted: true, crypt: { souls: 5000, skeletons: 1, born: [Date.now() - 3600000],
      kinds: ['digger'], rank: 4, score: 3000, total: 0, at: Date.now() } });
    await page.evaluate(() => window.__reaper.abilities.cast('crypt'));
    for (const kind of ['snail', 'frog', 'child', 'bee', 'robin', 'ladybug', 'wisp']) {
      await page.click('#card .chip[data-kind="' + kind + '"]');
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(300);
    const look = await page.evaluate(() => {
      const bg = (sel) => { const n = document.querySelector(sel); return n ? getComputedStyle(n).backgroundImage : ''; };
      return { sprite: bg('.field .digger.is-digger'), sprout: bg('.field .digger.is-digger .sprout'), snail: bg('.field .digger.is-snail'),
        snailBloom: bg('.field .digger.is-snail .bloom'), frog: bg('.field .digger.is-frog'), frogBloom: bg('.field .digger.is-frog .bloom'),
        child: bg('.field .digger.is-child'), lantern: bg('.field .digger.is-child .lantern'),
        robin: bg('.field .digger.is-robin'), ladybug: bg('.field .digger.is-ladybug'), bee: bg('.field .bee'), wisp: bg('.field .wisp-worker') };
    });
    check('each worker comes as its own creature', Object.entries({ sprite: 'sprite', sprout: 'sprout', snail: 'snail', snailBloom: 'bloom', frog: 'frog',
      frogBloom: 'bloom', child: 'child', lantern: 'child-lantern', robin: 'robin', ladybug: 'ladybug', bee: 'bee', wisp: 'wisp' }).every(([k, file]) => new RegExp(file + '\\.png').test(look[k])),
    JSON.stringify(look));
    // Ladybugs on windows: asks where the windows are only while one is showing; climbs onto the
    // top edge of one, goes with it when it moves, and drops when it is covered or gone.
    await page.waitForTimeout(4500);
    check('with a ladybug showing, the page asks where the windows are', await page.evaluate(() => window.__companion.windowsWanted === true));
    const ground = await page.$eval('.field .digger.is-ladybug', (n) => n.style.bottom || '0px');
    await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 200, y: 300, w: 600, h: 400 }]));
    check('and it climbs onto the top edge of a window', await page.evaluate(() => window.__reaper.crypt.perchNow()));
    await page.waitForTimeout(50);
    const inner = await page.evaluate(() => innerHeight);
    const perched = await page.$eval('.field .digger.is-ladybug', (n) => ({ bottom: n.style.bottom, left: parseInt(n.style.left, 10) }));
    check('its feet are on that edge, inside the window\'s width', perched.bottom === (inner - 300) + 'px' && perched.left >= 200 && perched.left <= 800 - 24, JSON.stringify({ perched, inner, ground }));
    await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 260, y: 340, w: 600, h: 400 }]));
    await page.waitForTimeout(300);
    check('it goes with the window when that moves', (await page.$eval('.field .digger.is-ladybug', (n) => n.style.bottom)) === (inner - 340) + 'px');
    check('and keeps its place on the window as it is dragged sideways', Math.abs((await page.$eval('.field .digger.is-ladybug', (n) => parseInt(n.style.left, 10))) - (perched.left + 60)) <= 2);
    check('sitting on a window, it has the windows watched closely', await page.evaluate(() => window.__companion.windowsFast === true));
    await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 400, y: 340, w: 600, h: 400 }]));
    await page.waitForTimeout(200);
    check('dragged further, it is carried along (not left behind)', Math.abs((await page.$eval('.field .digger.is-ladybug', (n) => parseInt(n.style.left, 10))) - (perched.left + 200)) <= 2);
    await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 260, y: 340, w: 600, h: 400 }]));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__companion.emit('windows', [{ id: 8, x: 100, y: 200, w: 900, h: 600 }, { id: 7, x: 260, y: 340, w: 600, h: 400 }]));
    await page.waitForTimeout(300);
    check('a window in front that covers its stretch makes it drop', (await page.$eval('.field .digger.is-ladybug', (n) => n.style.bottom)) === '0px');
    await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 260, y: 340, w: 600, h: 400 }]));
    await page.evaluate(() => window.__reaper.crypt.perchNow());
    await page.evaluate(() => window.__companion.emit('windows', []));
    await page.waitForTimeout(300);
    check('and when its window is gone', (await page.$eval('.field .digger.is-ladybug', (n) => n.style.bottom)) === '0px');
    check('the snail works across its own whole sheet', (await page.$eval('.field .digger.is-snail', (n) => getComputedStyle(n).getPropertyValue('--sheet-w').trim())) === '224px');
    // One sprite, a snail at twice, a frog and a lantern child at half as much again; the rest gather nothing.
    check('snails, frogs and lantern children gather more; the helpers nothing', (await page.evaluate(() => window.__reaper.crypt.get().perHour)) === 9,
      String(await page.evaluate(() => window.__reaper.crypt.get().perHour)));
    const g = await page.locator('.field .digger.is-snail').boundingBox();
    check('a snail can be aimed at for reaping', (await page.evaluate((p) => {
      const i = window.__reaper.crypt.diggerAt(p);
      return i >= 0 ? window.__reaper.crypt.get().bones[i].kind : null;
    }, { x: g.x + g.width / 2, y: g.y + 10 })) === 'snail');
    // The bee flies to a worker and pollinates it: a ghost on the spot.
    let pollinated = false;
    for (let i = 0; i < 12 && !pollinated; i++) {
      await page.waitForTimeout(500);
      pollinated = await page.evaluate(() => Object.keys((window.__companion.read().crypt || {}).boosts || {}).length > 0);
    }
    check('a bee pollinates a worker, which grows a ghost', pollinated);
    const rb = await page.locator('.field .digger.is-robin').boundingBox();
    check('a robin cannot', (await page.evaluate((p) => window.__reaper.crypt.diggerAt(p), { x: rb.x + rb.width / 2, y: rb.y + 10 })) === -1);

    await castFromRing(page, 'slash');
    await page.waitForTimeout(1800);
  }

  // The dragon: an egg to take and warm; it hatches, grows, trains, and ascends.
  page = await open({ wander: false, muted: true, crypt: { souls: 2000, skeletons: 0, total: 0, at: Date.now() } });
  await castFromRing(page, 'dragon');
  await page.waitForTimeout(150);
  check('the Dragon card offers an egg', (await page.textContent('#card')).includes('Take the egg'));
  await page.click('#card .chip:has-text("Take the egg")');
  await page.waitForTimeout(300);
  check('taken, the egg sits in the garden', !!(await page.$('.field .dragon.is-egg')) && (await page.textContent('#card')).includes('Warmth'));
  const eggBox = await page.locator('.field .dragon').boundingBox();
  await page.mouse.click(eggBox.x + eggBox.width / 2, eggBox.y + eggBox.height / 2);
  await page.waitForTimeout(300);
  check('clicking it warms it', (await page.evaluate(() => window.__reaper.dragon.get().warmth)) === 3);
  // Warm enough (as if hours had passed): it hatches.
  await page.evaluate(() => {
    const saved = window.__companion.read();
    saved.crypt.dragon.warmth = 99.5;
    saved.crypt.dragon.at = Date.now() - 3600000;
    localStorage.setItem('reaper-companion', JSON.stringify(saved));
  });
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(400);
  await page.evaluate(async () => { const { companion } = await import('./bridge.js'); const o = await companion.crypt({}); window.__reaper.crypt.update(o.crypt); });
  await page.waitForTimeout(400);
  check('warm enough, it hatches', (await page.evaluate(() => window.__reaper.dragon.get().stage)) === 'hatchling' && !!(await page.$('.field .dragon.is-hatchling')),
    await page.evaluate(() => JSON.stringify(window.__reaper.dragon.get())));
  check('the hatchling shows its own picture', /dragon-hatchling-[a-z]+\.webp/.test(await page.$eval('.field .dragon', (n) => n.style.getPropertyValue('--idle'))));
  // Peek-a-boo, a ladybug on its back, and crows that stop on a window: all need the windows.
  await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 200, y: 300, w: 700, h: 400 }]));
  await page.evaluate(() => window.__reaper.dragon.setFinding(false));
  await page.waitForTimeout(100);
  check('it peeks over the top edge of a window', await page.evaluate(() => window.__reaper.dragon.peekNow()));
  await page.waitForTimeout(2300);
  const peeked = await page.$eval('.field .dragon', (n) => ({ top: parseFloat(n.style.top), h: parseFloat(n.style.height), clipped: n.classList.contains('is-peeking') }));
  check('only its head shows above that edge', peeked.clipped && peeked.top < 300 && peeked.top + peeked.h > 300, JSON.stringify(peeked));
  check('the windows are watched closely while it peeks', await page.evaluate(() => window.__companion.windowsFast === true));
  await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 260, y: 340, w: 700, h: 400 }]));
  await page.waitForTimeout(400);
  const moved = await page.$eval('.field .dragon', (n) => parseFloat(n.style.top));
  check('it goes with the window when that is dragged', Math.abs(moved - (peeked.top + 40)) <= 2, String(moved));
  await page.evaluate(() => { const n = document.querySelector('.field .dragon'); n.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 3, clientX: 400, clientY: 330, bubbles: true })); n.dispatchEvent(new PointerEvent('pointerup', { button: 0, pointerId: 3, clientX: 400, clientY: 330, bubbles: true })); });
  await page.waitForTimeout(150);
  check('clicked, it ducks out of sight', await page.$eval('.field .dragon', (n) => n.classList.contains('is-ducking')));
  await page.evaluate(() => window.__companion.emit('windows', []));
  await page.waitForTimeout(1200);
  check('and when the window is gone it comes down again', await page.$eval('.field .dragon', (n) => !n.classList.contains('is-peeking') && !n.classList.contains('is-ducking')));
  await page.evaluate(() => window.__companion.emit('windows', [{ id: 7, x: 200, y: 300, w: 700, h: 400 }]));
  if (await page.$('.field .digger.is-ladybug')) {
    check('a ladybug climbs onto the dragon\'s back', await page.evaluate(() => window.__reaper.crypt.rideNow()));
    await page.waitForTimeout(2200);
    const rider = await page.evaluate(() => {
      const l = document.querySelector('.field .digger.is-ladybug').getBoundingClientRect();
      const d = document.querySelector('.field .dragon').getBoundingClientRect();
      return { l: l.left + l.width / 2, bottom: l.bottom, dl: d.left, dr: d.right, dt: d.top, db: d.bottom };
    });
    check('it sits on the dragon', rider.l >= rider.dl && rider.l <= rider.dr && rider.bottom >= rider.dt && rider.bottom <= rider.db, JSON.stringify(rider));
  }
  await page.evaluate(() => window.__reaper.dragon.open());
  await page.waitForTimeout(150);
  check('the card shows how hungry it is', /Hunger/.test(await page.textContent('#card')));
  await page.click('#card .chip[data-feed="bite"]');
  await page.waitForTimeout(250);
  check('fed a bite, it grows', (await page.evaluate(() => window.__reaper.dragon.get().xp)) > 0 && (await page.evaluate(() => window.__reaper.crypt.get().souls)) < 2000);
  await page.click('#card .chip[data-feed="fill"]');
  await page.waitForTimeout(250);
  check('filled up, it is full till tomorrow, and offers no more', /full till tomorrow/i.test(await page.textContent('#card')) &&
    !(await page.$('#card .chip[data-feed="bite"]')), await page.textContent('#card'));
  check('the card is small: no scrolling to reach training', await page.$eval('#card', (n) => n.scrollHeight <= n.clientHeight + 1 && n.getBoundingClientRect().height < 320),
    await page.$eval('#card', (n) => 'scroll ' + n.scrollHeight + ', client ' + n.clientHeight + ', box ' + Math.round(n.getBoundingClientRect().height)));
  // Whichever three quests a day offers, they fit on the card's one quest line, each name whole
  // (the offer changes by the day, so every three are tried, not only today's).
  const questFit = await page.evaluate(async () => {
    const { QUESTS } = await import('../dragon.js');
    const row = document.querySelector('#card .dragon-row[data-quest]');
    if (!row) return 'no quest row';
    const was = row.innerHTML;
    const chips = () => [...row.querySelectorAll('.chip')];
    const proto = row.querySelector('.chip') || Object.assign(document.createElement('button'), { className: 'chip' });
    while (chips().length < 3) row.appendChild(proto.cloneNode(true));
    const bad = [];
    for (let a = 0; a < QUESTS.length; a++) for (let b = a + 1; b < QUESTS.length; b++) for (let c = b + 1; c < QUESTS.length; c++) {
      const names = [QUESTS[a].name, QUESTS[b].name, QUESTS[c].name];
      chips().slice(0, 3).forEach((chip, i) => { chip.textContent = names[i]; });
      const tops = new Set(chips().slice(0, 3).map((chip) => chip.offsetTop));
      const clipped = chips().slice(0, 3).some((chip) => chip.scrollWidth > chip.clientWidth + 1);
      if (tops.size > 1 || clipped || row.scrollWidth > row.clientWidth + 1) bad.push(names.join(' | '));
    }
    row.innerHTML = was;
    return bad.length ? bad.length + ' do not fit, e.g. ' + bad.slice(0, 3).join('; ') : 'ok';
  });
  check('every three quests fit on one line, each name whole', questFit === 'ok', questFit);
  // Training starts its drill (a flight lesson); left alone, it still learns a little.
  await page.click('#card .chip[data-train="garden"]');
  check('training starts a drill', !!(await page.waitForSelector('.drill-ring', { timeout: 2000 }).catch(() => null)));
  await page.waitForTimeout(11800);
  check('trained, it learns, and tires', (await page.evaluate(() => window.__reaper.dragon.get().train.garden)) === 1 &&
    (await page.evaluate(() => window.__reaper.dragon.get().energy)) === 75);
  // Its favourite food: a snail from the garden.
  await page.evaluate(() => {
    const saved = window.__companion.read();
    Object.assign(saved.crypt, { skeletons: 1, born: [Date.now() - 3600000], kinds: ['snail'], rank: 1 });
    localStorage.setItem('reaper-companion', JSON.stringify(saved));
  });
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__reaper.dragon.open());
  await page.waitForTimeout(150);
  const xpSnail = await page.evaluate(() => window.__reaper.dragon.get().xp);
  check('with a snail in the garden, the card offers its favourite', !!(await page.$('#card .chip[data-feed="snail"]')));
  await page.click('#card .chip[data-feed="snail"]');
  await page.waitForTimeout(300);
  check('it eats the snail, and grows', (await page.evaluate(() => window.__reaper.dragon.get().xp)) > xpSnail &&
    !(await page.$('.field .digger.is-snail')) && !(await page.$('#card .chip[data-feed="snail"]')));

  // Today's quest: three offered, take one, finish it, collect the pay.
  check('the card offers three quests', (await page.locator('#card .chip[data-quest-take]').count()) === 3);
  const questId = await page.locator('#card .chip[data-quest-take]').first().evaluate((n) => n.dataset.questTake);
  await page.click('#card .chip[data-quest-take]');
  await page.waitForTimeout(300);
  check('taking one shows its progress, and nothing to collect yet', (await page.locator('#card [data-quest="taken"]').count()) === 1 &&
    (await page.locator('#card .chip[data-quest-claim]').isDisabled()), questId);
  await page.evaluate(() => {
    const saved = window.__companion.read();
    const q = saved.crypt.dragon.quest;
    q.n = 99;
    localStorage.setItem('reaper-companion', JSON.stringify(saved));
  });
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__reaper.dragon.open());
  await page.waitForTimeout(200);
  const soulsQ = await page.evaluate(() => window.__reaper.crypt.get().souls);
  check('a finished quest can be collected', (await page.locator('#card [data-quest="ready"]').count()) === 1);
  await page.click('#card .chip[data-quest-claim]');
  await page.waitForTimeout(300);
  check('it pays souls, once', (await page.evaluate(() => window.__reaper.crypt.get().souls)) > soulsQ && (await page.locator('#card [data-quest="paid"]').count()) === 1);
  await page.evaluate(() => window.__reaper.dragon.close());

  // Jobs: it stays on the screen; when one is over the garden finishes it.
  const keptDragon = await page.evaluate(() => JSON.stringify(window.__companion.read().crypt.dragon));
  const setDragon = (patch) => page.evaluate((p) => {
    const saved = window.__companion.read();
    Object.assign(saved.crypt.dragon, JSON.parse(p));
    localStorage.setItem('reaper-companion', JSON.stringify(saved));
  }, JSON.stringify(patch));
  const reopen = async () => { await page.reload(); await page.waitForSelector('#body'); await page.waitForTimeout(500); };
  await setDragon({ stage: 2, xp: 150, job: { kind: 'school', id: 'circuits', at: Date.now() - 1000, until: Date.now() + 3 * 3600000 } });
  await reopen();
  check('at flight school, it stays on the screen', await page.evaluate(() => getComputedStyle(document.querySelector('.field .dragon')).display !== 'none'));
  await page.evaluate(() => window.__reaper.dragon.open());
  await page.waitForTimeout(200);
  await page.click('#card .chip[data-tab="work"]');
  check('its card says it is at work, and can call it off', (await page.locator('#card [data-work="job"]').count()) === 1 && (await page.locator('#card .chip[data-job-cancel]').count()) === 1);
  await page.evaluate(() => window.__reaper.dragon.close());
  const xpSchool = await page.evaluate(() => window.__reaper.dragon.get().xp);
  await setDragon({ job: { kind: 'school', id: 'circuits', at: Date.now() - 5 * 3600000, until: Date.now() - 3600000 } });
  await reopen();
  await page.waitForTimeout(800);
  check('when it is due, flight school is over, with growth', (await page.evaluate(() => window.__reaper.dragon.get().xp)) > xpSchool && !(await page.evaluate(() => window.__reaper.dragon.get().job)));
  await page.evaluate(() => window.__reaper.dragon.open());
  await page.waitForTimeout(200);
  await page.click('#card .chip[data-tab="work"]');
  check('a drake is offered spar, three schools and four pieces to forge', (await page.locator('#card .chip[data-spar]').count()) === 1 &&
    (await page.locator('#card .chip[data-school-start]').count()) === 3 && (await page.locator('#card .chip[data-forge]').count()) === 4);
  await page.click('#card .chip[data-spar="start"]');
  await page.waitForTimeout(400);
  check('sparring shows on the card, and the dragon duels a shadow ghost', (await page.locator('#card .chip[data-spar="stop"]').count()) === 1 &&
    (await page.evaluate(() => window.__reaper.dragon.get().sparring)));
  await page.waitForFunction(() => document.querySelector('.field .spar-ghost'), null, { timeout: 8000 }).then(() => check('a shadow ghost drifts in to be breathed on', true), () => check('a shadow ghost drifts in to be breathed on', false));
  await page.click('#card .chip[data-spar="stop"]');
  await page.waitForTimeout(300);
  check('stopped, it is not sparring', !(await page.evaluate(() => window.__reaper.dragon.get().sparring)));
  await page.evaluate(() => window.__reaper.dragon.close());
  await setDragon({ armory: { barding: 1, claws: 0, gorget: 3, mail: 0 } });
  await reopen();
  await setDragon(JSON.parse(keptDragon));
  await reopen();

  // Dragged onto a snail, it eats that one. (A new day: it has not had one.)
  await page.evaluate(() => {
    const saved = window.__companion.read();
    const t = Date.now() - 3600000;
    Object.assign(saved.crypt, { skeletons: 2, born: [t, t + 1], kinds: ['snail', 'snail'], rank: 1 });
    saved.crypt.dragon.today = null;
    localStorage.setItem('reaper-companion', JSON.stringify(saved));
  });
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__reaper.dragon.close());
  const snailBox = await page.locator('.field .digger.is-snail').last().boundingBox();
  const snailId = await page.locator('.field .digger.is-snail').last().evaluate((n) => n.dataset.id || null);
  const dragonBox = await page.locator('.field .dragon').boundingBox();
  const xpDrag = await page.evaluate(() => window.__reaper.dragon.get().xp);
  await page.mouse.move(dragonBox.x + dragonBox.width / 2, dragonBox.y + dragonBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(snailBox.x + snailBox.width / 2, snailBox.y + snailBox.height / 2 - 10, { steps: 12 });
  check('carried over a snail, the snail lights up', await page.locator('.field .digger.is-snail.is-aimed').count() === 1);
  await page.mouse.up();
  await page.waitForTimeout(500);
  const snailsLeft = await page.evaluate(() => window.__reaper.crypt.get().kinds.find((k) => k.id === 'snail').count);
  check('dropped on a snail, it eats it, and grows', snailsLeft === 1 && (await page.evaluate(() => window.__reaper.dragon.get().xp)) > xpDrag,
    JSON.stringify({ snailsLeft, snailId }));
  const bondNow = await page.evaluate(() => window.__reaper.dragon.get().bond);
  const db = await page.locator('.field .dragon').boundingBox();
  await page.mouse.click(db.x + db.width / 2, db.y + db.height / 2);
  await page.waitForTimeout(300);
  check('a click (no drag) still pets it', (await page.evaluate(() => window.__reaper.dragon.get().bond)) >= bondNow);

  // A garden of ten shows all ten (it once drew only the oldest eight, so the
  // newest, frogs, never appeared).
  await page.evaluate(() => {
    const saved = window.__companion.read();
    const t = Date.now() - 3600000;
    const kinds = ['wisp', 'ladybug', 'digger', 'digger', 'snail', 'digger', 'robin', 'bee', 'frog', 'frog'];
    Object.assign(saved.crypt, { skeletons: 10, born: kinds.map((_, i) => t + i), kinds, rank: 3 });
    localStorage.setItem('reaper-companion', JSON.stringify(saved));
  });
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(500);
  check('all ten workers are drawn, the frogs too', (await page.evaluate(() => window.__reaper.crypt.get().bones.length)) === 10 &&
    (await page.$$('.field .is-frog')).length === 2, String(await page.evaluate(() => window.__reaper.crypt.get().bones.length)));
  // Which kinds are on screen: the frogs hidden, they leave, and room is made; shown, back.
  await page.evaluate(() => window.__reaper.crypt.open());
  await page.waitForTimeout(200);
  await page.click('#card .chip[data-eye="frog"]');
  await page.waitForTimeout(300);
  check('a kind can be hidden from the screen, and is remembered', (await page.$$('.field .is-frog')).length === 0 &&
    JSON.stringify(await page.evaluate(() => window.__companion.read().hiddenKinds)) === '["frog"]' &&
    (await page.evaluate(() => window.__reaper.crypt.get().skeletons)) === 10);
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(500);
  check('still hidden after a restart', (await page.$$('.field .is-frog')).length === 0);
  await page.evaluate(() => window.__reaper.crypt.open());
  await page.waitForTimeout(200);
  await page.click('#card .chip[data-eye="frog"]');
  await page.waitForTimeout(300);
  check('and shown again', (await page.$$('.field .is-frog')).length === 2);
  check('ladybugs open at Shade hunter', await page.evaluate(() => window.__reaper.crypt.get().kinds.find((k) => k.id === 'ladybug').open));

  // An elder with a strong bond ascends: scales, and an egg of a new element.
  await page.evaluate(() => {
    const saved = window.__companion.read();
    Object.assign(saved.crypt.dragon, { stage: 4, xp: 5000, bond: 90, branch: 'hunter' });
    localStorage.setItem('reaper-companion', JSON.stringify(saved));
  });
  await page.reload();
  await page.waitForSelector('#body');
  await page.waitForTimeout(400);
  const wasElement = await page.evaluate(() => window.__reaper.dragon.get().element);
  check('an elder is drawn as one', !!(await page.$('.field .dragon.is-elder')));
  await page.evaluate(() => window.__reaper.dragon.open());
  await page.waitForTimeout(150);
  check('ascension and perks are on their own tab', !(await page.$('#card .chip[data-perk]')));
  await page.click('#card .chip[data-tab="ascend"]');
  await page.waitForTimeout(150);
  await page.click('#card .chip:has-text("Ascend ·")');
  await page.waitForTimeout(300);
  const ascended = await page.evaluate(() => window.__reaper.dragon.get());
  check('it ascends: an egg of a new element, a lineage higher, and scales kept', ascended.stage === 'egg' && ascended.element !== wasElement &&
    ascended.lineage === 1 && ascended.scales >= 10, JSON.stringify(ascended));
  await page.click('#card .chip[data-perk="power"]');
  await page.waitForTimeout(250);
  check('scales buy a perk', (await page.evaluate(() => window.__reaper.dragon.get().perks.find((p) => p.id === 'power').level)) === 1);
  // Training you play: target practice, a flight lesson, fetch.
  // (Treasures that turn up by themselves are turned off, so the one below is the first.)
  page = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 0, total: 0, at: Date.now(),
    dragon: { element: 'storm', stage: 2, xp: 150, bond: 50, energy: 100, lineage: 0, scales: 0, at: Date.now(), caredAt: Date.now() } } });
  await page.evaluate(() => window.__reaper.dragon.setFinding(false));
  const xpStart = await page.evaluate(() => window.__reaper.dragon.get().xp);
  const practice = page.evaluate(() => window.__reaper.dragon.drill('hunt'));
  for (let i = 0; i < 30; i++) {
    const orb = await page.$('.drill-orb:not(.is-popped)');
    if (orb) { const b = await orb.boundingBox(); if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
    await page.waitForTimeout(300);
  }
  const shot = await practice;
  const afterHunt = await page.evaluate(() => window.__reaper.dragon.get());
  check('target practice: click the lights, and how well it went is how much it learns', shot.ok && shot.quality >= 0.5 &&
    afterHunt.train.hunt === 1 && afterHunt.xp - xpStart >= 20, JSON.stringify({ q: shot.quality, xp: afterHunt.xp - xpStart }));
  const lesson = page.evaluate(() => window.__reaper.dragon.drill('garden'));
  await page.waitForTimeout(500);
  for (let i = 0; i < 4; i++) {
    const ring = await page.$('.drill-ring:not(.is-passed)');
    if (!ring) break;
    const b = await ring.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.waitForTimeout(500);
  }
  const flown = await lesson;
  check('a flight lesson: it follows the cursor through the rings', flown.ok && flown.quality >= 0.75, JSON.stringify(flown).slice(0, 120));
  const fetching = page.evaluate(() => window.__reaper.dragon.drill('tricks'));
  for (let k = 0; k < 3; k++) {
    await page.waitForTimeout(700);
    const ball = await page.$('.drill-ball');
    if (!ball) break;
    const b = await ball.boundingBox();
    await page.mouse.move(b.x + 12, b.y + 12);
    await page.mouse.down();
    for (let i = 1; i <= 5; i++) { await page.mouse.move(b.x + 12 - i * 60, b.y + 12 - i * 20); await page.waitForTimeout(16); }
    await page.mouse.up();
    await page.waitForTimeout(1600);
  }
  const fetched = await fetching;
  check('fetch: throw the ball and it brings it back; three throws', fetched.ok && fetched.quality > 0.2 &&
    (await page.evaluate(() => window.__reaper.dragon.get().train.tricks)) === 1, JSON.stringify(fetched).slice(0, 120));
  check('three drills tire it', (await page.evaluate(() => window.__reaper.dragon.get().energy)) === 25);
  // The dragon's own ring, behind Dragon on his ring.
  await page.evaluate(() => window.__reaper.retarget());
  for (let i = 0; i < 6 && !(await visible(page, '#ring')); i++) { await page.click('#body', { force: true }); await page.waitForTimeout(260); }
  await page.click('.ring-btn[data-id="dragon"]', { force: true });
  await page.waitForTimeout(300);
  const dragonRing = await page.$$eval('.ring-btn', (b) => b.map((x) => x.dataset.id));
  check('Dragon opens its own ring: card, pet, a bite, the three drills, its breath, and back',
    ['dragon-card', 'dragon-pet', 'dragon-feed', 'dragon-hunt', 'dragon-garden', 'dragon-tricks', 'dragonbreath', 'back'].every((id) => dragonRing.includes(id)), dragonRing.join(','));
  check('its drills are greyed out exactly when it is too tired to train', (await page.$eval('.ring-btn[data-id="dragon-hunt"]', (n) => n.classList.contains('is-locked'))) ===
    !(await page.evaluate(() => window.__reaper.dragon.get().canTrain)));
  const bond0 = await page.evaluate(() => window.__reaper.dragon.get().bond);
  await page.click('.ring-btn[data-id="dragon-pet"]', { force: true });
  await page.waitForTimeout(300);
  check('Pet, from its ring, pets it and closes the ring', (await page.evaluate(() => window.__reaper.dragon.get().bond)) > bond0 && !(await visible(page, '#ring')));
  for (let i = 0; i < 6 && !(await visible(page, '#ring')); i++) { await page.click('#body', { force: true }); await page.waitForTimeout(260); }
  await page.click('.ring-btn[data-id="dragon"]', { force: true });
  await page.waitForTimeout(300);
  await page.click('.ring-btn[data-id="dragon-card"]', { force: true });
  await page.waitForTimeout(300);
  check('Card, from its ring, opens its card', await page.evaluate(() => window.__reaper.dragon.isOpen()));
  await page.evaluate(() => window.__reaper.dragon.close());

  // Dragonbreath: a storm drake breathes lightning across the screen.
  const bolts = page.evaluate(() => new Promise((resolve) => {
    let n = 0;
    const seen = new MutationObserver((list) => {
      for (const m of list) for (const a of m.addedNodes) if (a.classList && a.classList.contains('breath-bolt')) n++;
    });
    seen.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => { seen.disconnect(); resolve(n); }, 900);
  }));
  const breathed = await page.evaluate(() => window.__reaper.abilities.cast('dragonbreath'));
  check('Dragonbreath: a storm dragon breathes lightning across the screen', breathed.ok !== false && (await bolts) >= 3, JSON.stringify(breathed));
  await page.waitForTimeout(500);
  check('and washes it in its element, drawn over it: no picture of the screen is taken', !!(await page.$('.breath-wash.is-storm')) && !(await page.$('.fx-canvas')));

  // Treasure: something shiny drifts by; sent after it, the dragon catches it and starts a hoard.
  await page.waitForTimeout(1500);
  const souls0t = await page.evaluate(() => window.__reaper.crypt.get().souls);
  check('a treasure drifts onto the screen', await page.evaluate(() => window.__reaper.dragon.spawnTreasure()) && !!(await page.$('.treasure')));
  // (It drifts in from the edge, so the click is sent to it directly.)
  await page.$eval('.treasure', (n) => n.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await page.waitForFunction(() => !document.querySelector('.treasure'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForFunction((s0) => window.__reaper.crypt.get().souls > s0, souls0t, { timeout: 3000 }).catch(() => {});
  const hoard = await page.evaluate(() => window.__reaper.dragon.get().hoard);
  check('the dragon catches it and tucks it away: souls, and no pile on the screen', hoard.treasures === 1 && !(await page.$('.hoard')) &&
    (await page.evaluate(() => window.__reaper.crypt.get().souls)) > souls0t, JSON.stringify({ n: hoard.treasures }));
  check('no second treasure straight away', !(await page.evaluate(() => window.__reaper.dragon.get().hoard.findable)));
  // It sleeps on its hoard: a glint under it while it naps; clicked, it wakes and shows off.
  await page.evaluate(() => window.__reaper.dragon.nap());
  await page.waitForTimeout(300);
  check('napping, it lies on a glint of treasure', !!(await page.$('.hoard-glint.is-on')));
  const napBox = await page.locator('.field .dragon').boundingBox();
  await page.mouse.click(napBox.x + napBox.width / 2, napBox.y + napBox.height / 2);
  await page.waitForTimeout(250);
  check('clicked, it wakes and shows off its find', !!(await page.$('.treasure.is-shown')) && /shows you/.test(await page.textContent('#bubble')) &&
    !(await page.$('.hoard-glint.is-on')), await page.textContent('#bubble'));
  await page.evaluate(() => window.__reaper.dragon.open('hoard'));
  await page.waitForTimeout(250);
  check('the hoard opens its tab: the relics, found or not', (await page.$$('#card .dragon-perk')).length === 5 && /treasure/.test(await page.textContent('#card')));
  await page.evaluate(() => window.__reaper.dragon.close());

  // Crows at the garden: one sent after is caught (souls); one let be takes a ghost.
  {
    const t0 = Date.now() - 3 * 3600000;
    const cp = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 2, born: [t0, t0 + 1], kinds: ['digger', 'digger'], at: Date.now(),
      dragon: { element: 'ember', stage: 2, xp: 200, bond: 60, energy: 100, lineage: 0, at: Date.now(), caredAt: Date.now() } } });
    await cp.evaluate(() => window.__reaper.dragon.setFinding(false));
    await cp.waitForTimeout(300);
    // It will not notice by itself (the dice say no), so the click is what sends it.
    await cp.evaluate(() => { window.realRandom = Math.random; Math.random = () => 0.99; });
    check('a crow comes for the ripest sprout', await cp.evaluate(() => window.__reaper.dragon.spawnCrow()) && !!(await cp.$('.crow')));
    await cp.evaluate(() => { Math.random = window.realRandom; });
    const s0 = await cp.evaluate(() => window.__reaper.crypt.get().souls);
    await cp.$eval('.crow', (n) => n.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await cp.waitForFunction(() => !document.querySelector('.crow'), null, { timeout: 12000 }).catch(() => {});
    await cp.waitForFunction((s) => window.__reaper.crypt.get().souls > s, s0, { timeout: 3000 }).catch(() => {});
    check('sent after it, the dragon catches it: souls', (await cp.evaluate(() => window.__reaper.crypt.get().souls)) >= s0 + 16 &&
      (await cp.evaluate(() => window.__reaper.dragon.get().hoard.stopped)) === 1, String(await cp.evaluate(() => window.__reaper.crypt.get().souls)));

    // Let one through: a new day's garden, the dragon looking the other way.
    const cp2 = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 1, born: [t0], kinds: ['digger'], at: Date.now(),
      dragon: { element: 'ember', stage: 2, xp: 200, bond: 60, energy: 100, lineage: 0, at: Date.now(), caredAt: Date.now() } } });
    await cp2.evaluate(() => window.__reaper.dragon.setFinding(false));
    await cp2.waitForTimeout(300);
    const ripeBefore = await cp2.evaluate(() => window.__reaper.crypt.get().bones[0].ripe);
    await cp2.evaluate(() => { window.realRandom = Math.random; Math.random = () => 0.99; });
    await cp2.evaluate(() => window.__reaper.dragon.spawnCrow());
    await cp2.evaluate(() => { Math.random = window.realRandom; });
    await cp2.waitForFunction((r) => window.__reaper.crypt.get().bones[0].ripe < r, ripeBefore, { timeout: 13000 }).catch(() => {});
    check('one that gets there first takes a ghost', (await cp2.evaluate(() => window.__reaper.crypt.get().bones[0].ripe)) === ripeBefore - 1,
      ripeBefore + ' -> ' + (await cp2.evaluate(() => window.__reaper.crypt.get().bones[0].ripe)));
    check('no errors with crows', cp.errors.length === 0 && cp2.errors.length === 0, cp.errors.concat(cp2.errors).join('; '));
  }

  // Its breath burst, aimed from its ring: Ember ripens the sprout it is aimed at.
  {
    const t1 = Date.now() - 3600000;
    const bp = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 2, born: [t1, t1 + 1], kinds: ['digger', 'digger'], at: Date.now(),
      dragon: { element: 'ember', stage: 2, xp: 200, bond: 60, energy: 100, lineage: 0, burstAt: 0, at: Date.now(), caredAt: Date.now() } } });
    await bp.evaluate(() => window.__reaper.dragon.setFinding(false));
    await bp.waitForTimeout(300);
    for (let i = 0; i < 6 && !(await visible(bp, '#ring')); i++) { await bp.click('#body', { force: true }); await bp.waitForTimeout(260); }
    await bp.click('.ring-btn[data-id="dragon"]', { force: true });
    await bp.waitForTimeout(300);
    check('charged, its ring offers a burst', !(await bp.$eval('.ring-btn[data-id="dragon-burst"]', (n) => n.classList.contains('is-locked'))));
    await bp.click('.ring-btn[data-id="dragon-burst"]', { force: true });
    await bp.waitForTimeout(200);
    check('a burst is aimed: a ring follows the cursor', !!(await bp.$('.burst-aim .burst-ring')));
    const bones = await bp.evaluate(() => window.__reaper.crypt.get().bones.map((b) => b.ripe));
    const target = await bp.locator('.field .digger').first().boundingBox();
    const targetId = await bp.evaluate(() => window.__reaper.crypt.get().bones[0].id);
    await bp.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
    await bp.waitForFunction((r) => window.__reaper.crypt.get().bones.some((b, i) => b.ripe > r[i]), bones, { timeout: 4000 }).catch(() => {});
    const after = await bp.evaluate(() => window.__reaper.crypt.get().bones.map((b) => b.ripe));
    check('it breathes where it was aimed, and those sprouts ripen by two', after.some((r, i) => r === Math.min(6, bones[i] + 2)) && !(await bp.$('.burst-aim')),
      JSON.stringify({ bones, after, targetId }));
    check('spent, it builds again', (await bp.evaluate(() => window.__reaper.dragon.get().hoard.burst)) < 100);
    // In a hunt, Storm strikes the ghosts where it is aimed: caught at once.
    const t2 = Date.now() - 4 * 3600000;
    const hp = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 1, born: [t2], kinds: ['digger'], at: Date.now(),
      dragon: { element: 'storm', stage: 2, xp: 200, bond: 60, energy: 100, lineage: 0, burstAt: 0, at: Date.now(), caredAt: Date.now() } } });
    await hp.evaluate(() => window.__reaper.dragon.setFinding(false));
    await hp.waitForTimeout(1800);
    await hp.evaluate(() => window.__reaper.abilities.reapAt(0));
    await hp.waitForFunction(() => document.querySelectorAll('.ghost:not(.is-caught)').length >= 3, null, { timeout: 4000 }).catch(() => {});
    const loose0 = await hp.$$eval('.ghost:not(.is-caught)', (g) => g.length);
    const aimAt = await hp.$eval('.ghost:not(.is-caught)', (g) => { const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const fired = await hp.evaluate(({ x, y }) => window.__reaper.dragon.fireBurst(x, y), aimAt);
    const said = await hp.textContent('#bubble');
    check('in a hunt, a Storm burst strikes the ghosts where it is aimed', fired.ok && fired.inHunt && fired.hit >= 1,
      JSON.stringify({ loose0, fired, said }));
    check('no errors with the burst', bp.errors.length === 0 && hp.errors.length === 0, bp.errors.concat(hp.errors).join('; '));
  }

  // Wraith fights: called by the dragon, by tier, and the dragon's help.
  {
    const strike = async (pg, times) => {
      for (let i = 0; i < times; i++) {
        const w = await pg.$eval('.wraith', (n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).catch(() => null);
        if (!w) return;
        await pg.mouse.click(w.x, w.y);
        await pg.waitForTimeout(30);
      }
    };
    const drake = (extra = {}) => ({ element: 'ember', stage: 3, xp: 1200, bond: 60, energy: 100, lineage: 0, burstAt: 0, at: Date.now(), caredAt: Date.now(), ...extra });
    // A drake calls one from its ring: the first tier answers a Groundskeeper.
    const wp = await open({ wander: false, muted: true, soul: 100, crypt: { souls: 0, skeletons: 0, at: Date.now(), dragon: drake() } });
    await wp.evaluate(() => window.__reaper.dragon.setFinding(false));
    await wp.waitForTimeout(1700);
    for (let i = 0; i < 6 && !(await visible(wp, '#ring')); i++) { await wp.click('#body', { force: true }); await wp.waitForTimeout(260); }
    await wp.click('.ring-btn[data-id="dragon"]', { force: true });
    await wp.waitForTimeout(250);
    await wp.click('.ring-btn[data-id="dragon-wraith"]', { force: true });
    await wp.waitForTimeout(400);
    check('the dragon calls a wraith from its ring; it answers, with a bar of strength', !!(await wp.$('.wraith.is-tier-0')) && !!(await wp.$('.score .wraith-bar')) &&
      /WRAITH/.test(await wp.textContent('.score')));
    // A burst at it: Ember wounds it.
    const bar0 = await wp.$eval('.wraith-bar', (n) => Number(getComputedStyle(n).getPropertyValue('--hp')));
    const fired = await wp.evaluate(() => window.__reaper.abilities.runTool('dragon', { action: 'burst' }));
    const bar1 = await wp.$eval('.wraith-bar', (n) => Number(getComputedStyle(n).getPropertyValue('--hp'))).catch(() => 0);
    check('a burst at a wraith, asked through Speak: Ember wounds it', fired.ok && fired.result.breathedOn === 'the wraith' && bar1 < bar0, JSON.stringify({ fired, bar0, bar1 }));
    await strike(wp, 12);
    await wp.waitForFunction(() => !document.querySelector('.wraith:not(.is-banished)'), null, { timeout: 4000 }).catch(() => {});
    await wp.waitForTimeout(400);
    const after = await wp.evaluate(() => window.__reaper.crypt.get());
    check('beaten the first time: scales and a relic for the dragon', after.wraiths.beaten === 1 && after.dragon.scales >= 1 && after.dragon.hoard.relics.some((r) => r.level > 0) &&
      /falls/.test(await wp.textContent('#bubble')), await wp.textContent('#bubble'));
    check('and it cannot call another straight away', await wp.evaluate(() => window.__reaper.dragon.ringItems().find((i) => i.id === 'dragon-wraith').off));

    // A Grave wraith phases: strikes go through it while it does.
    const gp = await open({ wander: false, muted: true, soul: 100, crypt: { souls: 0, skeletons: 0, rank: 3, at: Date.now(), wraiths: { beaten: 2 }, dragon: drake() } });
    await gp.evaluate(() => window.__reaper.dragon.setFinding(false));
    await gp.waitForTimeout(1700);
    const called = await gp.evaluate(() => window.__reaper.abilities.runTool('dragon', { action: 'wraith' }));
    check('a higher rank meets a higher tier (called through Speak): the Grave wraith', called.ok && called.result.called === 'Grave wraith' && !!(await gp.$('.wraith.is-tier-2')), JSON.stringify(called).slice(0, 120));
    await gp.waitForSelector('.wraith.is-phased', { timeout: 6000 }).catch(() => {});
    const before = await gp.$eval('.wraith-bar', (n) => getComputedStyle(n).getPropertyValue('--hp'));
    await gp.$eval('.wraith', (n) => n.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    check('a Grave wraith phases now and then', !!(await gp.$('.wraith.is-phased')));
    check('and a strike then goes through it, doing no harm', (await gp.$eval('.wraith-bar', (n) => getComputedStyle(n).getPropertyValue('--hp'))) === before);

    // A knight calls shades that heal it; caught, they do not.
    const kp = await open({ wander: false, muted: true, soul: 100, crypt: { souls: 0, skeletons: 0, rank: 4, at: Date.now(), wraiths: { beaten: 3 },
      dragon: drake({ branch: 'trickster' }) } });
    await kp.evaluate(() => window.__reaper.dragon.setFinding(false));
    await kp.waitForTimeout(1700);
    await kp.evaluate(() => window.__reaper.dragon.callWraith());
    await kp.waitForTimeout(900);
    check('a trickster dragon taunts it: five seconds more', /taunts/.test(await kp.textContent('#bubble')), await kp.textContent('#bubble'));
    await kp.waitForSelector('.shade', { timeout: 9000 }).catch(() => {});
    const shade = !!(await kp.$('.shade'));
    if (shade) await kp.$eval('.shade', (n) => n.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await kp.waitForTimeout(400);
    check('the knight calls a shade; caught, it is gone', shade && !(await kp.$('.shade:not(.is-caught)')));
    check('no errors in wraith fights', wp.errors.length === 0 && gp.errors.length === 0 && kp.errors.length === 0, wp.errors.concat(gp.errors, kp.errors).join('; '));
  }

  // Its wings beat while it flies.
  {
    const fp = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 0, at: Date.now(),
      dragon: { element: 'storm', stage: 2, xp: 400, bond: 60, energy: 100, lineage: 0, burstAt: Date.now(), at: Date.now(), caredAt: Date.now() } } });
    await fp.evaluate(() => window.__reaper.dragon.setFinding(false));
    // (It flies in from where it starts; on a slow machine that takes a while.)
    await fp.waitForFunction(() => document.querySelector('.dragon') && !document.querySelector('.dragon.is-flying'), null, { timeout: 15000 }).catch(() => {});
    const sheet = () => fp.$eval('.dragon', (n) => ({ flying: n.classList.contains('is-flying'), bg: getComputedStyle(n).backgroundImage }));
    const sat = await sheet();
    check('settled, the dragon sits', !sat.flying && /dragon-drake-storm\.webp/.test(sat.bg), JSON.stringify(sat));
    await fp.evaluate(() => window.__reaper.dragon.fireBurst(innerWidth - 120, 120));
    const flew = await sheet();
    check('flying across the screen, its wings beat (its flying sheet)', flew.flying && /dragon-drake-storm-fly\.webp/.test(flew.bg), JSON.stringify(flew));
    await fp.waitForFunction(() => !document.querySelector('.dragon.is-flying'), null, { timeout: 6000 }).catch(() => {});
    check('and landed, it sits again', !(await sheet()).flying);
    check('no errors with its wings', fp.errors.length === 0, fp.errors.join('; '));
  }

  // His Arts: souls spent on him, from his ring; and his robes.
  {
    const ap = await open({ wander: false, muted: true, crypt: { souls: 1200, skeletons: 0, at: Date.now() } });
    await ap.waitForTimeout(300);
    for (let i = 0; i < 6 && !(await visible(ap, '#ring')); i++) { await ap.click('#body', { force: true }); await ap.waitForTimeout(260); }
    await ap.click('.ring-btn[data-id="arts"]', { force: true });
    await ap.waitForTimeout(250);
    check('Arts opens his card, with four arts', (await ap.$$('#card [data-art]')).length === 4);
    await ap.click('#card [data-art="hood"]');
    await ap.waitForTimeout(250);
    check('souls teach him an art', (await ap.evaluate(() => window.__reaper.crypt.get().arts.find((a) => a.id === 'hood').level)) === 1 &&
      (await ap.evaluate(() => window.__reaper.crypt.get().souls)) === 1000);
    await ap.evaluate(() => window.__reaper.arts.close());
    for (let i = 0; i < 6 && !(await visible(ap, '#ring')); i++) { await ap.click('#body', { force: true }); await ap.waitForTimeout(260); }
    await ap.click('.ring-btn[data-id="effects"]', { force: true });
    await ap.waitForTimeout(250);
    check('a deep hood: his abilities cost less (Slash 20 -> 18)', (await ap.textContent('.ring-btn[data-id="slash"] small')) === '18 soul', await ap.textContent('.ring-btn[data-id="slash"] small'));
    await ap.keyboard.press('Escape');
    await ap.evaluate(() => window.__reaper.arts.open('robes'));
    await ap.waitForTimeout(200);
    check('every robe is on the card, none scrolled out of sight or wider than its box', (await ap.$$('#card .arts-robe')).length === 10 &&
      (await ap.$eval('#card .arts-page', (n) => n.scrollHeight <= n.clientHeight + 1 && n.closest('#card').scrollHeight <= n.closest('#card').clientHeight + 1)) &&
      (await ap.$$eval('#card .arts-robe', (all) => all.every((n) => n.scrollWidth <= n.clientWidth + 1))));
    await ap.click('#card .arts-robe[data-robe="midnight"]');
    await ap.waitForTimeout(250);
    check('a robe is bought, and he wears it', (await ap.getAttribute('#reaper', 'data-robe')) === 'midnight' &&
      (await ap.evaluate(() => window.__reaper.crypt.get().souls)) === 500);
    await ap.reload();
    await ap.waitForSelector('#body');
    await ap.waitForTimeout(400);
    check('and still wears it after a restart', (await ap.getAttribute('#reaper', 'data-robe')) === 'midnight');
    // And through Speak: an Art learned, a robe changed.
    let said = await ap.evaluate(() => window.__reaper.abilities.runTool('arts', { action: 'learn', art: 'rest' }));
    check('Speak can teach him an Art when asked', said.ok && said.result.learned === 'Quiet rest' && said.result.souls === 400, JSON.stringify(said));
    said = await ap.evaluate(() => window.__reaper.abilities.runTool('arts', { action: 'wear', robe: 'crimson' }));
    await ap.waitForTimeout(200);
    check('and put him back in his own robe', said.ok && (await ap.getAttribute('#reaper', 'data-robe')) === 'crimson', JSON.stringify(said));
    // Leftover souls: blades, the altar, the shrines, heirlooms.
    const lp = await open({ wander: false, muted: true, crypt: { souls: 30000, skeletons: 0, at: Date.now(),
      dragon: { element: 'ember', stage: 3, xp: 1200, bond: 60, energy: 100, lineage: 0, burstAt: 0, at: Date.now(), caredAt: Date.now() } } });
    await lp.evaluate(() => window.__reaper.dragon.setFinding(false));
    await lp.waitForTimeout(400);
    await lp.evaluate(() => window.__reaper.arts.open('blades'));
    await lp.waitForTimeout(200);
    check('his Arts card has Blades, and the wraithbane is locked', (await lp.$$('#card [data-blade]')).length === 6 &&
      (await lp.$eval('#card [data-blade="wraithbane"]', (n) => n.disabled)));
    await lp.click('#card [data-blade="frost"]');
    await lp.waitForTimeout(250);
    check('a blade is bought, and his swing takes its look', (await lp.getAttribute('body', 'data-blade')) === 'frost' &&
      (await lp.evaluate(() => window.__reaper.crypt.get().souls)) === 20000);
    await lp.evaluate(() => window.__reaper.arts.open('altar'));
    await lp.waitForTimeout(200);
    await lp.click('#card [data-offer]');
    await lp.waitForTimeout(250);
    const altar = await lp.evaluate(() => window.__reaper.crypt.get().altar);
    check('an offering at the altar: the next costs more', altar.level === 1 && altar.bonus === 3 && altar.cost > 2000, JSON.stringify(altar));
    check('there is no Quicken shrine', !(await lp.$('#card [data-shrine="quicken"]')));
    let lsaid = await lp.evaluate(() => window.__reaper.abilities.runTool('arts', { action: 'offer' }));
    check('Speak can make an offering when asked', lsaid.ok && lsaid.result.offerings === 2, JSON.stringify(lsaid));
    lsaid = await lp.evaluate(() => window.__reaper.abilities.runTool('dragon', { action: 'heirloom' }));
    check('and buy an heirloom for the dragon\'s line', lsaid.ok && lsaid.result.heirlooms === 1, JSON.stringify(lsaid));
    await lp.evaluate(() => window.__reaper.dragon.open('ascend'));
    await lp.waitForTimeout(200);
    check('the dragon\'s Ascend tab shows its heirlooms', /Heirlooms 1\/5/.test(await lp.textContent('#card')), (await lp.textContent('#card')).slice(0, 200));
    lsaid = await lp.evaluate(() => window.__reaper.abilities.runTool('arts', { action: 'wield', blade: 'gilded' }));
    check('wielding a blade never buys it', !lsaid.ok && /does not own/.test(lsaid.error), JSON.stringify(lsaid));
    check('no errors with leftover souls', lp.errors.length === 0, lp.errors.join('; '));
    check('no errors with his arts', ap.errors.length === 0, ap.errors.join('; '));
  }

  // A hunter flies at ghosts in a hunt and catches them.
  page = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 1, born: [Date.now() - 5 * 3600000], total: 0, at: Date.now(),
    dragon: { element: 'ember', stage: 3, xp: 500, bond: 80, energy: 100, branch: 'hunter', lineage: 0, scales: 0, at: Date.now(), caredAt: Date.now() } } });
  // Caught ghosts leave the page a moment later, so count the catches as they happen.
  await page.evaluate(() => {
    window.__breathed = 0;
    window.__beams = 0;
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('dragon-breath')) window.__beams++; })
      .observe(document.body, { subtree: true, childList: true });
    new MutationObserver((ms) => { for (const m of ms) if (m.target.classList && m.target.classList.contains('is-caught') && m.oldValue && !m.oldValue.includes('is-caught')) window.__breathed++; })
      .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  });
  await page.evaluate(() => window.__reaper.abilities.reapAt(0));
  await page.waitForTimeout(3600);
  check('a hunter dragon flies at ghosts, breathes on them and catches them', (await page.evaluate(() => window.__breathed)) >= 1 && (await page.evaluate(() => window.__beams)) >= 1,
    String(await page.evaluate(() => window.__breathed)));

  // Moths and tomb toads, since gone, come back as moss sprites from an older save.
  page = await open({ wander: false, muted: true, crypt: { souls: 0, skeletons: 2, born: [Date.now() - 3600000, Date.now() - 3600000 + 1],
    kinds: ['moth', 'toad'], rank: 2, total: 0, at: Date.now() } });
  check('a moth and a tomb toad from an older save are moss sprites now', (await page.$$('.field .digger.is-digger')).length === 2 &&
    !(await page.$('.field .moth')) && (await page.evaluate(() => window.__reaper.crypt.get().bones.every((b) => b.kind === 'digger'))));

  // Away and back
  page = await open({ wander: false, soul: 50 });
  await page.evaluate(() => window.__companion.emit('away', { away: true }));
  check('he sleeps while the computer is idle', (await mode(page)) === 'sleep');
  await page.evaluate(() => window.__companion.emit('away', { away: false, minutes: 12 }));
  check('he wakes and says how long you were gone', (await page.textContent('#bubble')).includes('Gone 12 min'));
  check('sleep restores soul', (await soul(page)) > 90);

  // Drag, rest, throw
  page = await open({ wander: false, soul: 40 });
  let c = await bodyCenter(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(c.x - i * 20, c.y - i * 10); await page.waitForTimeout(30); }
  await page.waitForTimeout(250);
  await page.mouse.up();
  check('setting him down gently makes him rest', (await mode(page)) === 'rest');
  await page.waitForTimeout(1000);
  check('resting refills soul', (await soul(page)) > 45);
  c = await bodyCenter(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(c.x + i * 60, c.y + i * 10); await page.waitForTimeout(16); }
  await page.mouse.up();
  check('flinging him throws him', (await mode(page)) === 'fly');
  await page.waitForTimeout(3500);
  const p = await page.evaluate(() => ({ ...window.__reaper.pos }));
  check('a thrown reaper stays on screen', p.x >= 0 && p.y >= 0 && p.x <= 1280 - 64 && p.y <= 800 - 80, JSON.stringify(p));
  check('he settles after a throw', (await mode(page)) !== 'fly');

  // Vanish and come back; come here
  await castFromRing(page, 'vanish');
  await page.waitForTimeout(1000);
  check('Vanish sends him to the corner', (await mode(page)) === 'vanish');
  await page.click('#body', { force: true });
  check('clicking him brings him back', (await mode(page)) === 'wander');
  await page.mouse.move(400, 300);
  await page.evaluate(() => window.__companion.emit('command', 'come'));
  c = await bodyCenter(page);
  check('Come here steps him to the cursor', Math.abs(c.x - 400) < 60, JSON.stringify(c));

  check('no errors along the way', page.errors.length === 0, page.errors.join('; '));

  // Speak's new tools: Look and the clipboard ask first.
  page = await open({ wander: false });
  const toolCall = (name, input) => page.evaluate(([n, i]) => {
    window.__toolOut = undefined;
    const id = String(Math.random());
    const off = window.__companion.on('tool-result', (r) => { if (r.id === id) { off(); window.__toolOut = r.outcome; } });
    window.__companion.emit('tool-call', { id, name: n, input: i });
  }, [name, input]);
  const toolOut = async () => {
    for (let i = 0; i < 40; i++) {
      const out = await page.evaluate(() => window.__toolOut);
      if (out) return out;
      await page.waitForTimeout(50);
    }
    return null;
  };
  await page.evaluate(() => { window.__companion.shot = 'data:image/jpeg;base64,AAAA'; window.__companion.clipboard = 'secret plans'; });
  await toolCall('look_at_screen', {});
  await page.waitForTimeout(150);
  check('Look asks before it looks', await visible(page, '.ask') && (await page.textContent('.ask')).includes('screen'));
  await page.click('.ask .chip:has-text("Not now")');
  let outcome = await toolOut();
  check('declining Look sends nothing', outcome && outcome.ok === false && !outcome.image);
  await toolCall('look_at_screen', {});
  await page.waitForTimeout(150);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('allowing Look sends the picture', outcome && outcome.ok && outcome.image === 'data:image/jpeg;base64,AAAA');
  await toolCall('read_clipboard', {});
  await page.waitForTimeout(150);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('allowing the clipboard reads it', outcome && outcome.ok && outcome.result.text === 'secret plans');
  await toolCall('copy_to_clipboard', { text: 'a draft' });
  outcome = await toolOut();
  check('copy_to_clipboard copies', outcome && outcome.ok && (await page.evaluate(() => window.__companion.clipboard)) === 'a draft');
  // The web reads freely; opening anything or looking through files asks first.
  await toolCall('web_search', { query: 'grim reaper' });
  outcome = await toolOut();
  check('web_search answers without asking', outcome && outcome.ok && outcome.result.results.length === 1 && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('read_webpage', { url: 'https://example.com/' });
  outcome = await toolOut();
  check('read_webpage reads a page', outcome && outcome.ok && outcome.result.text.includes('example.com'));
  await toolCall('open_app', { name: 'Spotify' });
  await page.waitForTimeout(150);
  check('open_app asks first', (await page.textContent('.ask:not(.is-answered)')).includes('Open Spotify?'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('declined, nothing opens', outcome && !outcome.ok && !(await page.evaluate(() => window.__companion.opened || [])).length);
  await toolCall('open_app', { name: 'Spotify' });
  await page.waitForTimeout(150);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('allowed, the app opens', outcome && outcome.ok && (await page.evaluate(() => window.__companion.opened)).includes('app:Spotify'));
  await toolCall('open_url', { url: 'https://example.com/a' });
  await page.waitForTimeout(150);
  check('open_url asks first, naming the site', (await page.textContent('.ask:not(.is-answered)')).includes('example.com/a'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('and opens it', outcome && outcome.ok && (await page.evaluate(() => window.__companion.opened)).includes('https://example.com/a'));
  await toolCall('open_url', { url: 'file:///etc/passwd' });
  outcome = await toolOut();
  check('open_url takes only web addresses', outcome && !outcome.ok);
  await toolCall('find_files', { query: 'resume' });
  await page.waitForTimeout(150);
  check('find_files asks first', (await page.textContent('.ask:not(.is-answered)')).includes('resume'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('and lists what it found', outcome && outcome.ok && outcome.result.files[0].path === '~/Documents/resume.txt');
  await toolCall('open_file', { path: '~/Documents/resume.txt', reveal: true });
  await page.waitForTimeout(150);
  check('open_file asks first', (await page.textContent('.ask:not(.is-answered)')).includes('Show resume.txt in Finder?'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('and shows it', outcome && outcome.ok && (await page.evaluate(() => window.__companion.opened)).includes('show:~/Documents/resume.txt'));

  // His project: choosing a folder is the user's own dialog; the first read of it is asked, once.
  await toolCall('project', { action: 'read', path: 'src/cart.js' });
  outcome = await toolOut();
  check('project: with no folder chosen, a read says so and asks nothing', outcome && !outcome.ok && /choose/.test(outcome.error) && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('project', { action: 'choose' });
  outcome = await toolOut();
  check('project: choosing opens the dialog and names the folder', outcome && outcome.ok && outcome.result.project === 'shop' && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('project', { action: 'read', path: 'src/cart.js' });
  await page.waitForTimeout(150);
  check('project: the first read asks first, naming the project', (await page.textContent('.ask:not(.is-answered)')).includes('“shop”'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('project: declined, nothing is read', outcome && !outcome.ok && !(await page.evaluate(() => window.__companion.projectState.calls.some((c) => c.action === 'read'))));
  await toolCall('project', { action: 'search', query: 'tax' });
  await page.waitForTimeout(150);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('project: allowed, it searches', outcome && outcome.ok && outcome.result.matches[0] === 'src/cart.js:2: // TODO: tax');
  await toolCall('project', { action: 'read', path: 'src/cart.js', from: 1, to: 2 });
  outcome = await toolOut();
  check('project: and after that reads without asking again', outcome && outcome.ok && outcome.result.text.includes('total') && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('project', { action: 'delete', path: 'src/cart.js' });
  outcome = await toolOut();
  check('project: it cannot be written to (there is no such action)', outcome && !outcome.ok);
  await toolCall('project', { action: 'clear' });
  await toolOut();

  // One of their GitHub repositories, by name: its copy on this computer, or a new copy. Each is asked.
  await toolCall('project', { action: 'choose', name: 'still' });
  await page.waitForTimeout(200);
  const useAsk = await page.textContent('.ask:not(.is-answered)');
  check('project by name: a copy on this computer is offered, naming the repository and the folder', useAsk.includes('me/still') && useAsk.includes('~/code/still'), useAsk);
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('project by name: declined, nothing is chosen', outcome && !outcome.ok && !(await page.evaluate(() => (window.__companion.projectState || {}).folder)), JSON.stringify(outcome));
  await toolCall('project', { action: 'choose', name: 'still' });
  await page.waitForTimeout(200);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('project by name: allowed, it is the project now', outcome && outcome.ok && outcome.result.project === 'still' && outcome.result.repo === 'me/still', JSON.stringify(outcome));
  await page.evaluate(() => { window.__companion.repos = { still: ['/Users/me/code/still'], newrepo: [] }; });
  await toolCall('project', { action: 'choose', name: 'newrepo' });
  await page.waitForTimeout(200);
  const cloneAsk = await page.textContent('.ask:not(.is-answered)');
  check('project by name: one not on this computer offers a copy, saying where and that GitHub is not changed', cloneAsk.includes('not on this Mac yet') && cloneAsk.includes('~/ReaperProjects/newrepo') && /nothing on GitHub changes/.test(cloneAsk), cloneAsk);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('project by name: allowed, it is copied and chosen', outcome && outcome.ok && outcome.result.copiedTo === '~/ReaperProjects/newrepo' && outcome.result.project === 'newrepo', JSON.stringify(outcome));
  await toolCall('project', { action: 'choose', name: 'nosuchrepo' });
  outcome = await toolOut();
  check('project by name: a name that is not theirs is said so, and asks nothing', outcome && !outcome.ok && /None of your repositories/.test(outcome.error) && !(await page.$('.ask:not(.is-answered)')), JSON.stringify(outcome));
  await toolCall('project', { action: 'use', folder: '/etc' });
  outcome = await toolOut();
  check('project by name: the model cannot pick a folder itself (use and clone are not its actions)', outcome && !outcome.ok && /action must be/.test(outcome.error), JSON.stringify(outcome));
  await toolCall('project', { action: 'clear' });
  await toolOut();

  // Changing his project: planned, then asked with the pick named; the work is in a Terminal, on a branch.
  await toolCall('project_work', { action: 'start', request: 'remove the old banner' });
  outcome = await toolOut();
  check('project_work: with no project chosen it says so, and asks nothing', outcome && !outcome.ok && /choose/.test(outcome.error) && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('project', { action: 'choose' });
  await toolOut();
  await toolCall('project_work', { action: 'plan', request: 'rename the label on the button' });
  outcome = await toolOut();
  check('project_work: a plan names the Claude model and why, without asking or starting', outcome && outcome.ok && outcome.result.engine === 'claude' && outcome.result.model === 'haiku' && /Claude usage/.test(outcome.result.cost) && !(await page.$('.ask:not(.is-answered)')) &&
    !(await page.evaluate(() => window.__companion.projectWork.calls.some((c) => c.action === 'start'))), JSON.stringify(outcome));
  await toolCall('project_work', { action: 'start', request: 'remove the old banner' });
  await page.waitForTimeout(200);
  const askText = await page.textContent('.ask:not(.is-answered)');
  check('project_work: starting asks first, naming the project, the engine, why, and that nothing is merged', askText.includes('“shop”') && askText.includes('(~/code/shop)') && askText.includes('Claude Haiku 5.5') && /removes code/.test(askText) && /nothing is merged/.test(askText) && /Claude usage/.test(askText), askText);
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('project_work: declined, nothing starts', outcome && !outcome.ok && !(await page.evaluate(() => window.__companion.projectWork.calls.some((c) => c.action === 'start'))));
  await toolCall('project_work', { action: 'start', request: 'rename the label on the button' });
  await page.waitForTimeout(200);
  check('project_work: a small job goes to Claude Haiku, and says it uses Claude', (await page.textContent('.ask:not(.is-answered)')).includes('Claude Haiku 5.5') && (await page.textContent('.ask:not(.is-answered)')).includes('Claude usage'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('project_work: allowed, a Terminal opens on a branch of its own', outcome && outcome.ok && outcome.result.opened === 'Terminal' && /^reaper\//.test(outcome.result.branch), JSON.stringify(outcome));
  await toolCall('project_work', { action: 'status' });
  outcome = await toolOut();
  check('project_work: its status is free to read', outcome && outcome.ok && outcome.result.branch === 'reaper/test-1' && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('project_work', { action: 'cancel' });
  await page.waitForTimeout(150);
  check('project_work: cancelling asks, and says the work is kept', (await page.textContent('.ask:not(.is-answered)')).includes('is kept on its branch'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  await toolOut();
  await toolCall('project_work', { action: 'delete' });
  outcome = await toolOut();
  check('project_work: an unknown action is refused', outcome && !outcome.ok);
  await toolCall('project_work', { action: 'start', ci_pr: 7 });
  await page.waitForTimeout(200);
  const ciAsk = await page.textContent('.ask:not(.is-answered)');
  check('project_work: a CI fix asks, naming the pull request, what failed and the branch it is made from', ciAsk.includes('#7') && ciAsk.includes('checks') && ciAsk.includes('“cart-page”') && ciAsk.includes('“shop”') && /nothing is pushed or merged/.test(ciAsk), ciAsk);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('project_work: allowed, the page sent the pull request, not a request of its own', outcome && outcome.ok && await page.evaluate(() => window.__companion.projectWork.calls.some((c) => c.action === 'start' && c.ci && c.ci.number === 7 && !c.request)), JSON.stringify(outcome));
  // His own Claude Code sessions: asked once, then free.
  await toolCall('claude_sessions', {});
  await page.waitForTimeout(200);
  check('claude_sessions: asks before looking', /Claude Code sessions/.test(await page.textContent('.ask:not(.is-answered)')) && (await page.evaluate(() => (window.__companion.sessionsState || { calls: 0 }).calls)) === 0);
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('claude_sessions: declined, nothing is read', outcome && !outcome.ok && (await page.evaluate(() => (window.__companion.sessionsState || { calls: 0 }).calls)) === 0);
  await toolCall('claude_sessions', {});
  await page.waitForTimeout(200);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('claude_sessions: allowed, it lists them', outcome && outcome.ok && outcome.result.sessions.length === 2 && outcome.result.sessions[0].working === true, JSON.stringify(outcome));
  await toolCall('claude_sessions', {});
  outcome = await toolOut();
  check('claude_sessions: asked once, then free', outcome && outcome.ok && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('project', { action: 'clear' });
  await toolOut();

  // What he watches: reading GitHub is free, so adding a watch asks nothing.
  await toolCall('watch', { action: 'add', what: 'pr', number: 22 });
  outcome = await toolOut();
  check('watch: a pull request is watched without asking', outcome && outcome.ok && outcome.result.watching === 'PR #22' && !(await page.$('.ask:not(.is-answered)')), JSON.stringify(outcome));
  await toolCall('watch', { action: 'list' });
  outcome = await toolOut();
  check('watch: and listed', outcome && outcome.ok && outcome.result.watching.length === 1);
  await toolCall('watch', { action: 'add', what: 'branch' });
  outcome = await toolOut();
  check('watch: a kind he cannot watch is refused', outcome && !outcome.ok);
  await toolCall('watch', { action: 'sell' });
  outcome = await toolOut();
  check('watch: an unknown action is refused', outcome && !outcome.ok);
  await toolCall('overview', {});
  outcome = await toolOut();
  check('overview: one look at everything running', outcome && outcome.ok && outcome.result.repo === 'me/site' && outcome.result.watching.length === 1);
  // When something he watches changes, he says so; a failing one with a bell.
  await page.evaluate(() => window.__companion.emit('overseer', { id: 'w1', text: 'Pull request #22: checks failed (windows).', level: 'attention' }));
  await page.waitForTimeout(200);
  check('watch: a change is said in his bubble', (await page.textContent('#bubble')).includes('checks failed (windows)'));
  await toolCall('watch', { action: 'remove', all: true });
  outcome = await toolOut();
  check('watch: and stopped', outcome && outcome.ok && outcome.result.stopped === 1);

  await toolCall('github_read', { what: 'prs' });
  outcome = await toolOut();
  check('GitHub reads without asking', outcome && outcome.ok && outcome.result.pullRequests[0].number === 7 && !(await page.$('.ask:not(.is-answered)')));
  await toolCall('github_act', { action: 'merge_pr', number: 7 });
  await page.waitForTimeout(150);
  check('changing GitHub asks first, in so many words', (await page.textContent('.ask:not(.is-answered)')).includes('merge_pr #7'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('declined, GitHub is left alone', outcome && !outcome.ok && !(await page.evaluate(() => (window.__companion.github || { done: [] }).done.length)));
  await toolCall('github_act', { action: 'delete_repo' });
  outcome = await toolOut();
  check('and what it cannot do is not even asked', outcome && !outcome.ok && !(await page.$('.ask:not(.is-answered)')));

  await toolCall('work_on_myself', { request: 'make the ghosts slower' });
  await page.waitForTimeout(150);
  check('working on himself asks first, saying with what', (await page.textContent('.ask:not(.is-answered)')).includes('Claude Code') &&
    (await page.textContent('.ask:not(.is-answered)')).includes('make the ghosts slower'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  check('allowed, a Terminal opens, with no model named but the tray\'s', outcome && outcome.ok && (await page.evaluate(() => window.__companion.selfWork[0].model)) === undefined);
  await toolCall('work_on_myself', { request: 'add a bone hound', model: 'opus' });
  await page.waitForTimeout(150);
  check('or with the model named, for a big job', (await page.textContent('.ask:not(.is-answered)')).includes('Claude Code (Opus)'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('declined, nothing opens', outcome && !outcome.ok && (await page.evaluate(() => window.__companion.selfWork.length)) === 1);

  // How the job goes; cancelling it asks first.
  await page.evaluate(() => { window.__companion.job = { request: 'make the ghosts slower', step: 'checking the work', minutes: 7, branch: 'reaper/x' }; });
  await toolCall('my_work', { action: 'status' });
  outcome = await toolOut();
  check('Speak can tell how the job is going', outcome && outcome.ok && outcome.result.step === 'checking the work', JSON.stringify(outcome));
  await toolCall('my_work', { action: 'cancel' });
  await page.waitForTimeout(150);
  check('cancelling the job asks first', (await page.textContent('.ask:not(.is-answered)')).includes('Cancel the job'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('declined, it goes on', outcome && !outcome.ok && !(await page.evaluate(() => (window.__companion.jobCalls || []).includes('cancel'))));
  await toolCall('my_work', { action: 'resume' });
  await page.waitForTimeout(150);
  check('carrying on a stopped job asks first', (await page.textContent('.ask:not(.is-answered)')).includes('Carry on the job'));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  check('declined, it does not resume', outcome && !outcome.ok && !(await page.evaluate(() => (window.__companion.jobCalls || []).includes('resume'))));

  await toolCall('spotify', { action: 'play', query: 'Blue Monday' });
  outcome = await toolOut();
  check('Speak can play a song on Spotify, without asking', outcome && outcome.ok && outcome.result.playing.startsWith('Blue Monday') &&
    (await page.evaluate(() => window.__companion.spotify[0].query)) === 'Blue Monday');
  await toolCall('spotify', { action: 'dance' });
  outcome = await toolOut();
  check('but only what Spotify can do', outcome && !outcome.ok);

  await toolCall('cast', { ability: 'vanish' });
  outcome = await toolOut();
  await page.waitForTimeout(1100);
  check('Speak can cast Vanish', outcome && outcome.ok && (await mode(page)) === 'vanish');

  // A finished reply can be copied.
  await page.evaluate(() => {
    // Vanish (cast above) closed the card; open it again.
    window.__reaper.speak.open();
    const e = (d) => window.__companion.emit('speech', d);
    const box = document.querySelector('#card textarea');
    box.value = 'draft a note';
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    e({ type: 'delta', text: 'Dear living,' });
    e({ type: 'done' });
  });
  await page.click('.line.him .copy', { force: true });
  check('a reply has a copy button that copies it', (await page.evaluate(() => window.__companion.clipboard)) === 'Dear living,');

  // The Hourglass ends with a choice (when no other card is open).
  await page.evaluate(() => window.__reaper.speak.close());
  await page.evaluate(() => window.__reaper.abilities.restore({ hourglass: { ends: Date.now() + 500, total: 25 * 60000 } }));
  await page.waitForTimeout(1600);
  check('a finished Hourglass offers a break', (await page.textContent('#card')).includes('Break 5'));
  await page.click('#card .chip:has-text("Break 5")');
  const glassNow = await page.evaluate(() => window.__companion.read().hourglass);
  check('Break 5 starts a five-minute break', glassNow && glassNow.total === 5 * 60000 && glassNow.rest === true);

  // Low soul, mute, and the day's greeting.
  page = await open({ wander: false, soul: 10, muted: true, ravens: [{ id: 'x', at: Date.now() + 60000, text: 'Soon' }] });
  check('low soul makes him faint', await page.evaluate(() => document.getElementById('reaper').classList.contains('is-faint')));
  await page.waitForTimeout(1500);
  check('the first visit of the day gets a greeting with the ravens', /raven flies today|ravens fly today/.test(await page.textContent('#bubble')) || new Date().getHours() < 5);
  check('the greeting is remembered for the day', (await page.evaluate(() => window.__companion.read().greeted)) === await page.evaluate(() => new Date().toDateString()) || new Date().getHours() < 5);
  await page.evaluate(() => window.__reaper.abilities.cast('hum'));
  check('Hum refuses while muted', (await page.textContent('#bubble')).includes('muted'));
  check('no errors in the new features', page.errors.length === 0, page.errors.join('; '));

  // Fixes from review.
  page = await open({ wander: false, soul: 50, greeted: new Date().toDateString() });
  await toolCallOn(page, 'read_clipboard', {});
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__companion.emit('tool-cancel', { id: 'any' }));
  await page.waitForTimeout(100);
  check('Hush withdraws a waiting permission question', await page.evaluate(() => {
    const q = document.querySelector('.ask');
    return !!q && q.classList.contains('is-answered') && window.__toolOut && window.__toolOut.ok === false;
  }));
  await page.evaluate(() => window.__reaper.speak.close());
  await page.evaluate(() => window.__reaper.speak.open());
  await page.evaluate(() => window.__reaper.abilities.cast('vanish'));
  await page.waitForTimeout(1100);
  check('Vanish closes an open card', (await mode(page)) === 'vanish' && !(await visible(page, '#card')));
  await page.click('#body', { force: true });
  await page.evaluate(() => window.__companion.emit('away', { away: true }));
  await page.click('#body', { force: true });
  await page.waitForTimeout(100);
  await page.evaluate(() => window.__companion.emit('away', { away: false, minutes: 30 }));
  check('waking him with a click still counts the time away', (await page.textContent('#bubble')).includes('Gone 30 min') && (await soul(page)) === 100);
  await page.evaluate(() => window.__reaper.speak.open());
  await page.evaluate(() => window.__reaper.abilities.restore({ hourglass: { ends: Date.now() + 300, total: 25 * 60000 } }));
  await page.waitForTimeout(1400);
  check('a finished Hourglass leaves an open Speak card alone', await visible(page, '#card textarea'));
  check('no errors in the fixes', page.errors.length === 0, page.errors.join('; '));

  // Asked of him in words, the Gathering says what it takes for good, and waits for a yes.
  page = await open({ wander: false, muted: true, soul: 100, greeted: new Date().toDateString(),
    crypt: { souls: 0, skeletons: 4, born: [ripeFor(2.5), ripeFor(2.4), ripeFor(2.3), ripeFor(1)], kinds: ['digger', 'digger', 'snail', 'robin'], rank: 3, score: 5000, total: 0, at: Date.now() } });
  await page.evaluate(() => { Math.random = () => 0.9; });
  await toolCall('cast', { ability: 'summon' });
  await page.waitForTimeout(200);
  check('the Gathering asks first, naming what is gone for good and nothing else',
    (await page.textContent('.ask:not(.is-answered)')).includes('2 moss sprites and 1 snail will burst into ghosts and be gone for good'), await page.textContent('.ask'));
  check('until then nothing is reaped', (await page.evaluate(() => window.__reaper.crypt.get().skeletons)) === 4 && !(await page.$('.ghost')));
  await page.click('.ask:not(.is-answered) .chip:has-text("Not now")');
  outcome = await toolOut();
  await page.waitForTimeout(300);
  check('told not now, every sprite stays, and it costs no soul', outcome && !outcome.ok && /Nothing was reaped/.test(outcome.error) && !(await page.$('.ghost')) &&
    (await page.evaluate(() => window.__reaper.crypt.get().skeletons)) === 4 && (await soul(page)) === 100, JSON.stringify(outcome));
  await toolCall('cast', { ability: 'summon' });
  await page.waitForTimeout(200);
  await page.click('.ask:not(.is-answered) .chip:has-text("Allow")');
  outcome = await toolOut();
  await page.waitForTimeout(400);
  check('allowed, the hunt begins, and the robin is left', outcome && outcome.ok && !!(await page.$('.ghost')) &&
    (await page.evaluate(() => window.__reaper.crypt.get().skeletons)) === 1, JSON.stringify(outcome));
  page = await open({ wander: false, muted: true, soul: 100, greeted: new Date().toDateString() });
  await toolCall('cast', { ability: 'summon' });
  outcome = await toolOut();
  check('with nothing to lose, it does not ask', outcome && outcome.ok && !(await page.$('.ask')), JSON.stringify(outcome));

  // Shatter and Glitch, over a small stand-in picture of the "screen".
  page = await open({ wander: false, greeted: new Date().toDateString() });
  await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 40;
    const g = c.getContext('2d');
    g.fillStyle = '#3a6';
    g.fillRect(0, 0, 64, 40);
    window.__companion.shot = c.toDataURL('image/png');
  });
  await page.mouse.move(400, 300);
  await page.evaluate(() => window.__reaper.abilities.cast('shatter'));
  await page.waitForTimeout(500);
  check('Shatter draws over the screen', (await page.$$('.fx-canvas')).length === 1);
  check('Shatter costs 25 soul', (await soul(page)) === 75);
  await page.evaluate(() => window.__reaper.abilities.cast('glitch'));
  check('one screen effect at a time', (await page.textContent('#bubble')).includes('One ruin at a time'));
  await page.waitForTimeout(2400);
  check('Shatter cleans up after itself', (await page.$$('.fx-canvas')).length === 0);
  check('Shatter says it mended the screen', (await page.textContent('#bubble')).includes('Mended'));
  await page.evaluate(() => window.__reaper.abilities.cast('glitch'));
  await page.waitForTimeout(500);
  check('Glitch draws over the screen', (await page.$$('.fx-canvas')).length === 1);
  await page.waitForTimeout(1500);
  check('Glitch cleans up after itself', (await page.$$('.fx-canvas')).length === 0);
  await toolCallOn(page, 'cast', { ability: 'shatter' });
  await page.waitForTimeout(200);
  check('Speak can cast Shatter', await page.evaluate(() => !!window.__toolOut && window.__toolOut.ok));
  await page.waitForTimeout(2600);
  check('no errors in Shatter and Glitch', page.errors.length === 0, page.errors.join('; '));

  // Vortex, Burn, Melt and Soul Rip, each start to finish.
  page = await open({ wander: false, soul: 100, greeted: new Date().toDateString() });
  await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 40;
    const g = c.getContext('2d');
    g.fillStyle = '#36a';
    g.fillRect(0, 0, 64, 40);
    window.__companion.shot = c.toDataURL('image/png');
  });
  await page.mouse.move(500, 300);
  for (const [id, ms, done] of [['vortex', 2900, 'gives it back'], ['burn', 3300, 'Ashes'], ['melt', 2600, 'Set again'], ['soulrip', 2800, 'Delicious']]) {
    await page.evaluate((i) => window.__reaper.abilities.cast(i), id);
    await page.waitForTimeout(600);
    check(id + ' draws over the screen', (await page.$$('.fx-canvas')).length === 1);
    await page.waitForTimeout(ms);
    check(id + ' cleans up after itself', (await page.$$('.fx-canvas')).length === 0);
    const said = await page.textContent('#bubble');
    check(id + ' finishes on the real screen', said.includes(done), said);
  }
  // 95 spent, plus a little regained while they ran.
  check('the four cost 95 soul in all', (await soul(page)) <= 10, String(await soul(page)));
  check('no errors in the new four', page.errors.length === 0, page.errors.join('; '));
} catch (err) {
  console.error(err);
  failures++;
} finally {
  await browser.close();
  server.close();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll desktop checks passed');
process.exit(failures ? 1 : 0);
