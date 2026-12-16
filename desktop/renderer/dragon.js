// The reaper's dragon on the page: the egg in the garden, the dragon that
// follows him about, and its card (growing, training, ascension). The rules
// are in ../dragon.js and live in the garden's state; this draws what the
// garden is told, and asks it to act.
import { el, chip } from './dom.js';
import { edges } from './perch.js';

// On-screen size of each stage (its pixel art at twice the size).
// (Frames of 40x38, 46x46, 64x56 and 78x66 art pixels, from hatchling to elder.)
const SIZE = {
  egg: [40, 48], hatchling: [80, 76], drake: [92, 92], wyvern: [128, 112], elder: [156, 132], ancient: [156, 132]
};
const NAMES = { ember: 'Ember', frost: 'Frost', shadow: 'Shadow', storm: 'Storm' };
const BRANCH = { hunter: 'Hunter: breathes on ghosts in hunts', guardian: 'Guardian: the garden grows faster', trickster: 'Trickster: its play is worth souls' };
const TRAIN = [['hunt', 'Hunt'], ['garden', 'Garden'], ['tricks', 'Tricks']];
const rand = (a, b) => a + Math.random() * (b - a);

export function createDragon(ctx) {
  const { companion, card, say, field, sound } = ctx;
  const owner = {};
  let now = null;           // the garden's view of the dragon, or null
  let node = null;
  let shown = '';           // what the node is drawn as: '<stage>-<element>'
  let x = innerWidth * 0.72;
  let y = innerHeight - 60;
  let mode = 'follow';
  let until = 0;

  // --- What the garden says it is ---------------------------------------------
  async function act(what) {
    const out = await companion.crypt({ dragon: what });
    if (out.crypt) ctx.crypt.update(out.crypt, { gained: out.gained });
    return out;
  }

  // A job (flight school, a forging) ends by itself: when it is time (or already
  // past, on a new start), ask the garden, which finishes it.
  let homeTimer = 0;
  let homing = false;
  function watchJob() {
    clearTimeout(homeTimer);
    if (!now || !now.job) return;
    const wait = now.job.until - Date.now();
    if (wait <= 0) {
      if (!homing) { homing = true; act({}).finally(() => { homing = false; }); }
      return;
    }
    homeTimer = setTimeout(watchJob, Math.min(wait + 500, 2 ** 31 - 1));
  }
  function welcome() {
    const r = now && now.report;
    if (!r) return;
    sound.bell();
    say(r.kind === 'forge'
      ? 'The ' + r.name.toLowerCase() + ' is done: level ' + r.level + '.\n' + r.tale
      : 'Flight school is over.\n' + r.tale + '\n+' + r.grew + ' growth, +' + r.bond + ' bond.', 7000);
    act({ job: { seen: true } });
  }
  function update(view) {
    const before = now;
    now = view || null;
    draw();
    wantWindows();
    watchJob();
    welcome();
    syncWork();
    if (card.isOpen(owner)) paint();
    if (!before || !now) return;
    if (before.stage === 'egg' && now.stage !== 'egg') {
      sound.bell();
      say('The egg hatched.\nA ' + NAMES[now.element].toLowerCase() + ' hatchling.', 5000);
    } else if (before.stage !== now.stage && now.stage !== 'egg') {
      sound.bell();
      say('Your dragon grew: ' + now.stage + '.' + (now.stage === 'wyvern' && now.branch ? '\n' + BRANCH[now.branch].split(':')[0] + '.' : ''), 5000);
    }
  }

  // --- On screen -----------------------------------------------------------------
  // Flying: its wings beat while it travels any distance (not a hop).
  let flyingUntil = 0;
  let landing = 0;
  function fly(seconds) {
    if (!node || now.stage === 'egg') return;
    flyingUntil = Math.max(flyingUntil, performance.now() + seconds * 1000);
    node.classList.add('is-flying');
    clearTimeout(landing);
    landing = setTimeout(() => { if (node && mode !== 'held') node.classList.remove('is-flying'); }, flyingUntil - performance.now() + 120);
  }

  function place(seconds = 0) {
    const [w, h] = SIZE[now.stage];
    const fromX = x, fromY = y;
    x = Math.max(4, Math.min(innerWidth - w - 4, x));
    y = Math.max(4, Math.min(innerHeight - h, y));
    const from = node ? { x: parseFloat(node.style.left) || fromX, y: parseFloat(node.style.top) || fromY } : { x, y };
    if (seconds >= 0.3 && Math.hypot(x - from.x, y - from.y) > 40) fly(seconds);
    node.style.transitionDuration = seconds.toFixed(2) + 's';
    node.style.left = Math.round(x) + 'px';
    node.style.top = Math.round(y) + 'px';
    node.classList.toggle('is-peeking', mode === 'peek' && peekReady);
    if (mode !== 'peek') node.classList.remove('is-ducking');
    syncGlint(seconds);
  }

  function draw() {
    syncGlint();
    if (!now) {
      if (node) { node.remove(); node = null; shown = ''; }
      return;
    }
    const look = now.stage + '-' + now.element;
    if (!node) {
      node = el('div', 'dragon hit');
      // A click pets it; pressed and dragged, it is carried. Dropped on a
      // snail, it eats it.
      node.addEventListener('pointerdown', grab);
      node.addEventListener('pointermove', carry);
      node.addEventListener('pointerup', drop);
      node.addEventListener('pointercancel', drop);
      node.addEventListener('dblclick', (e) => { e.stopPropagation(); open(); });
      field.appendChild(node);
    }
    if (look !== shown) {
      shown = look;
      const [w, h] = SIZE[now.stage];
      node.style.width = w + 'px';
      node.style.height = h + 'px';
      // Its sitting sheet, and (hatched) its flying one.
      const art = '../assets/dragon-' + now.stage.replace('ancient', 'elder') + '-' + now.element;
      node.style.setProperty('--idle', "url('" + art + ".png')");
      node.style.setProperty('--fly', now.stage === 'egg' ? "url('" + art + ".png')" : "url('" + art + "-fly.png')");
      node.style.backgroundSize = (w * 4) + 'px ' + h + 'px';
      node.style.setProperty('--sheet-w', (w * 4) + 'px');
      node.className = 'dragon hit is-' + now.stage + ' is-' + now.element + (now.aura ? ' has-aura-' + now.aura : '');
      if (now.stage === 'egg') {
        // The egg rests in the garden.
        x = innerWidth * 0.72;
        y = innerHeight - h;
      }
      place(0);
    }
    node.classList.toggle('is-cracking', now.stage === 'egg' && now.warmth >= 70);
    hangArmory();
    node.title = now.stage === 'egg'
      ? 'A ' + NAMES[now.element].toLowerCase() + ' egg, ' + now.warmth + '% warm. Click it to warm it; double-click for its card.'
      : 'Your ' + NAMES[now.element].toLowerCase() + ' ' + now.stage + '. Click to pet; double-click for its card.';
  }

  // What it has forged, hung on a little rack at the corner of the screen (bronze, then silver, then gold as it is made better).
  const PIECES = ['barding', 'claws', 'gorget', 'mail'];
  let rack = null;
  function hangArmory() {
    const worn = now && now.armory ? PIECES.map((id, i) => ({ i, lvl: (now.armory.find((p) => p.id === id) || { level: 0 }).level })).filter((p) => p.lvl > 0) : [];
    if (!worn.length) { if (rack) { rack.remove(); rack = null; } return; }
    if (!rack) { rack = el('div', 'armory-rack'); field.appendChild(rack); }
    rack.replaceChildren(...worn.map((p) => {
      const item = el('span', 'armory-piece');
      item.style.backgroundPosition = -(p.i * 3 + p.lvl - 1) * 32 + 'px 0';
      item.title = now.armory[p.i].name + ' ' + now.armory[p.i].level + '/' + now.armory[p.i].max + ': ' + now.armory[p.i].now;
      return item;
    }));
  }

  // --- Carrying it -----------------------------------------------------------------
  let held = null; // { id, offX, offY, startX, startY, moved }
  function grab(e) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const r = node.getBoundingClientRect();
    held = { id: e.pointerId, offX: e.clientX - r.left, offY: e.clientY - r.top, startX: e.clientX, startY: e.clientY, moved: false };
    try { node.setPointerCapture(e.pointerId); } catch {}
  }
  function carry(e) {
    if (!held || e.pointerId !== held.id) return;
    if (!held.moved && Math.hypot(e.clientX - held.startX, e.clientY - held.startY) < 6) return;
    // Eggs are rubbed, not carried.
    if (now.stage === 'egg') return;
    held.moved = true;
    mode = 'held';
    node.classList.add('is-held', 'is-flying');
    node.classList.remove('is-napping');
    x = e.clientX - held.offX;
    y = e.clientY - held.offY;
    place(0);
    ctx.crypt.snailUnder(node.getBoundingClientRect());
  }
  async function drop(e) {
    if (!held || e.pointerId !== held.id) return;
    const was = held;
    held = null;
    try { node.releasePointerCapture(e.pointerId); } catch {}
    if (!was.moved) {
      // Asleep on its hoard: it wakes, and shows off its best find.
      if (mode === 'nap' && now.hoard && now.hoard.treasures) {
        mode = 'stare';
        until = performance.now() + 5000;
        node.classList.remove('is-napping');
        syncGlint(0.3);
        showOff();
      }
      if (mode === 'peek' && peekReady) duck();
      return petted(e);
    }
    node.classList.remove('is-held');
    if (performance.now() > flyingUntil) node.classList.remove('is-flying');
    const snail = ctx.crypt.snailUnder(node.getBoundingClientRect());
    ctx.crypt.snailUnder(null);
    // Down to the ground, then back to following him a while later.
    const [, h] = SIZE[now.stage];
    y = innerHeight - h;
    place(0.35);
    mode = 'stare';
    until = performance.now() + 6000;
    if (snail < 0) return;
    const out = await act({ snail });
    if (!out.ok) return say(out.error, 3000);
    sound.chime();
    say(['Crunch.', 'Its favourite. It will not stop purring.', 'Gone in one bite.'][Math.floor(Math.random() * 3)], 3000);
  }

  // --- Treasure, and its hoard ----------------------------------------------------
  // Now and then something shiny drifts across the screen; the dragon chases
  // it, catches it and carries it to its hoard in the corner. Clicking the
  // treasure sends it at once. The rules say how often (findAt, left).
  let shiny = null; // { node, kind, x, y, sent }
  // Its hoard is not on the screen: it sleeps on it. While it naps, a glint
  // of treasure shows under it (more as the hoard grows).
  let glint = null;
  const hoardSize = (n) => (n >= 40 ? 3 : n >= 10 ? 2 : n >= 1 ? 1 : 0);
  function syncGlint(seconds = 0) {
    const n = now && now.hoard ? now.hoard.treasures : 0;
    const on = !!node && mode === 'nap' && hoardSize(n) > 0;
    if (!on) { if (glint) glint.classList.remove('is-on'); return; }
    if (!glint) { glint = el('div', 'hoard-glint'); field.appendChild(glint); }
    const [w, h] = SIZE[now.stage];
    glint.className = 'hoard-glint is-on is-' + hoardSize(n);
    glint.style.transitionDuration = seconds.toFixed(2) + 's, 0.6s';
    glint.style.left = Math.round(x + w / 2) + 'px';
    glint.style.top = Math.round(y + h + 3) + 'px';
  }

  // Woken on its hoard, it shows off its best find: tossed up, a sparkle, a word.
  function showOff() {
    if (!now || !node) return;
    const best = now.hoard.best;
    const r = node.getBoundingClientRect();
    const kind = best ? 'gem' : 'coin';
    const toss = el('div', 'treasure is-' + kind + ' is-shown');
    toss.style.left = Math.round(r.left + r.width / 2 - 12) + 'px';
    toss.style.top = Math.round(r.top + r.height * 0.4) + 'px';
    field.appendChild(toss);
    setTimeout(() => { const t = toss.getBoundingClientRect(); ctx.puff(t.left + t.width / 2, t.top + t.height / 2); toss.remove(); }, 1300);
    sound.chime();
    const n = now.hoard.treasures;
    say(best ? 'It shows you its ' + best.name.toLowerCase() + (best.level > 1 ? ' (level ' + best.level + ')' : '') + '.\n' + n + ' treasures in its hoard.'
      : 'It shows you a coin. Its pride.\n' + n + ' treasure' + (n === 1 ? '' : 's') + ' in its hoard.', 4500);
  }

  function canFind() {
    const h = now && now.hoard;
    return !!h && now.stage !== 'egg' && h.left > 0 && Date.now() >= h.findAt && !shiny && !document.hidden &&
      !['drill', 'held', 'treasure'].includes(mode);
  }

  function spawnTreasure() {
    const kind = Math.random() < 0.2 ? 'gem' : Math.random() < 0.5 ? 'star' : 'coin';
    const fromLeft = Math.random() < 0.5;
    const node = el('div', 'treasure hit is-' + kind);
    const t = { node, kind, x: fromLeft ? -30 : innerWidth + 6, y: rand(innerHeight * 0.12, innerHeight * 0.45), sent: false };
    node.style.left = t.x + 'px';
    node.style.top = t.y + 'px';
    node.title = 'Something shiny. Click it to send the dragon.';
    node.addEventListener('pointerdown', (e) => { e.stopPropagation(); chase(); });
    field.appendChild(node);
    shiny = t;
    // It drifts across, bobbing; gone if nobody catches it.
    const end = fromLeft ? innerWidth + 30 : -40;
    requestAnimationFrame(() => {
      node.style.transition = 'left 16s linear';
      node.style.left = end + 'px';
    });
    t.gone = setTimeout(() => { if (shiny === t && !t.sent) { node.remove(); shiny = null; } }, 16200);
    // The dragon notices, after a moment.
    setTimeout(() => chase(), rand(1500, 3500));
  }

  async function chase() {
    const t = shiny;
    if (!t || t.sent || !now || ['drill', 'held'].includes(mode)) return;
    t.sent = true;
    mode = 'treasure';
    node.classList.remove('is-napping');
    const [w, h] = SIZE[now.stage];
    // Swoop after it until it is caught.
    for (let i = 0; i < 60; i++) {
      const r = t.node.getBoundingClientRect();
      const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
      node.classList.toggle('is-right', tx > x + w / 2);
      x = tx - w / 2; y = ty - h / 2;
      place(0.22);
      await new Promise((ok) => setTimeout(ok, 220));
      const d = node.getBoundingClientRect();
      if (Math.hypot(d.left + d.width / 2 - tx, d.top + d.height / 2 - ty) < Math.max(30, w / 2)) break;
    }
    // Caught: it tucks it away (to sleep on later), with a sparkle.
    clearTimeout(t.gone);
    t.node.style.transition = 'none';
    t.node.classList.add('is-caught');
    const d0 = node.getBoundingClientRect();
    t.node.style.left = Math.round(d0.left + d0.width / 2 - 12) + 'px';
    t.node.style.top = Math.round(d0.top + d0.height * 0.5) + 'px';
    await new Promise((ok) => setTimeout(ok, 450));
    ctx.puff(d0.left + d0.width / 2, d0.top + d0.height / 2);
    t.node.remove();
    shiny = null;
    const out = await act({ treasure: true });
    mode = 'stare';
    until = performance.now() + 5000;
    if (!out.ok) return;
    sound.chime();
    if (out.gained) ctx.pop('+' + out.gained, 'is-souls');
    if (out.relic) say('A relic: ' + out.relic.name + (out.relic.level > 1 ? ', level ' + out.relic.level : '') + '.\nIt goes on the hoard.', 5000);
  }

  // --- A wraith, called ----------------------------------------------------------------
  async function callWraith() {
    if (ctx.abilities.hunting) { say('Not in the middle of a hunt.', 2500); return { ok: false, error: 'Not in the middle of a hunt.' }; }
    // (A garden action, not one of the dragon's: the rules raise the wraith.)
    const out = await companion.crypt({ wraithCall: true });
    if (out.crypt) ctx.crypt.update(out.crypt);
    if (!out.ok) { say(out.error, 3000); return out; }
    ctx.abilities.startWraith(out.wraith);
    say('It calls, and a ' + out.wraith.name.toLowerCase() + ' answers.\nStrike it ' + out.wraith.hp + ' times.', 3500);
    return out;
  }

  // --- Its breath burst, aimed -------------------------------------------------------
  const BURST_R = 130;
  let aiming = null;
  function aimBurst() {
    if (aiming || !now) return;
    const layer = el('div', 'burst-aim hit');
    const ring = el('div', 'burst-ring is-' + now.element);
    ring.style.width = ring.style.height = BURST_R * 2 + 'px';
    layer.appendChild(ring);
    layer.appendChild(el('div', 'burst-tip', 'Click where it should breathe. Esc to stop.'));
    const follow = (e) => { ring.style.left = e.clientX - BURST_R + 'px'; ring.style.top = e.clientY - BURST_R + 'px'; };
    const c = ctx.cursor && ctx.cursor.x > -999 ? ctx.cursor : { x: innerWidth / 2, y: innerHeight / 2 };
    follow({ clientX: c.x, clientY: c.y });
    const stop = () => { layer.remove(); removeEventListener('keydown', key, true); aiming = null; };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); stop(); } };
    layer.addEventListener('pointermove', follow);
    layer.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      stop();
      if (e.button === 0) fireBurst(e.clientX, e.clientY);
    });
    addEventListener('keydown', key, true);
    document.body.appendChild(layer);
    aiming = { stop };
  }

  async function fireBurst(tx, ty) {
    if (!now) return;
    const [w, h] = SIZE[now.stage];
    const prev = mode;
    mode = 'treasure';
    node.classList.remove('is-napping');
    node.classList.toggle('is-right', tx > x + w / 2);
    x = tx - w / 2 + (tx > innerWidth / 2 ? -90 : 90);
    y = Math.max(4, ty - h - 70);
    place(0.6);
    await new Promise((ok) => setTimeout(ok, 650));
    for (let i = 0; i < 4; i++) setTimeout(() => breathe(tx + rand(-40, 40), ty + rand(-30, 30)), i * 110);
    const onWraith = !!(ctx.abilities && ctx.abilities.wraithing);
    const inHunt = !onWraith && ctx.abilities && ctx.abilities.hunting && ['frost', 'storm'].includes(now.element);
    const out = await act({ burst: onWraith ? { wraith: true } : inHunt ? { hunt: true } : { at: ctx.crypt.sproutsNear(tx, ty, BURST_R) } });
    mode = prev === 'held' ? 'follow' : 'stare';
    until = performance.now() + 4000;
    if (!out.ok) { say(out.error, 3000); return { ok: false, error: out.error }; }
    sound.chime();
    if (onWraith) {
      const said = ctx.abilities.burstWraith(now.element);
      if (said) say(said, 2500);
      return { ok: true, onWraith: true, said };
    }
    if (inHunt) {
      const n = now.element === 'frost' ? ctx.abilities.freezeNear(tx, ty, BURST_R, 6000) : ctx.abilities.strikeNear(tx, ty, BURST_R);
      out.hit = n;
      say(now.element === 'frost' ? (n ? 'Frozen: ' + n + '. Catch them.' : 'Frost, on nothing.') : (n ? 'Lightning: ' + n + ' caught.' : 'Thunder, and no ghosts.'), 3000);
    } else {
      say(out.ripened ? out.ripened + ' sprout' + (out.ripened === 1 ? '' : 's') + ' ripen.' : 'Its breath warms bare ground.', 3000);
    }
    // What it did (for Speak, and tests): ok, and `hit` ghosts in a hunt or `ripened` sprouts.
    return { ok: true, inHunt, hit: out.hit, ripened: out.ripened };
  }

  let finding = true;
  setInterval(() => { if (finding && canFind() && Math.random() < 0.35) spawnTreasure(); }, 20000);

  // --- Crows at the garden --------------------------------------------------------
  // Now and then a shadow crow swoops at the ripest sprout. As often as the
  // dragon is watchful it goes after it by itself; a click on the crow sends
  // it. Caught, the crow pays souls; if it gets there first, it takes a ghost.
  let crowNow = null; // { node, id, done, sent }
  const FLIGHT_MS = 9000;
  function canCrow() {
    const h = now && now.hoard;
    return !!h && now.stage !== 'egg' && h.crowsLeft > 0 && Date.now() >= h.crowAt && !crowNow && !document.hidden &&
      !['drill', 'held'].includes(mode);
  }
  function spawnCrow() {
    const target = ctx.crypt.ripest && ctx.crypt.ripest();
    if (!target) return false;
    const fromLeft = target.box.left > innerWidth / 2;
    const node = el('div', 'crow hit' + (fromLeft ? '' : ' is-left'));
    node.title = 'A shadow crow, after a sprout. Click it to send the dragon.';
    node.style.left = (fromLeft ? -40 : innerWidth + 10) + 'px';
    node.style.top = Math.round(rand(20, innerHeight * 0.3)) + 'px';
    field.appendChild(node);
    const goal = { left: Math.round(target.box.left + target.box.width / 2 - 18), top: Math.round(target.box.top - 22) };
    const c = { node, id: target.id, done: false, sent: false, goal, perch: null };
    crowNow = c;
    node.addEventListener('pointerdown', (e) => { e.stopPropagation(); guard(); });
    // Patrol: now and then it stops first on the top edge of a window, to look about.
    const stop = !still && Math.random() < 0.5 ? crowPerchSpot() : null;
    let delay = rand(1200, 2600);
    if (stop) {
      c.perch = { id: stop.id, wx: stop.wx, x: stop.x, y: stop.y };
      requestAnimationFrame(() => crowFly(c, CROW_LEG_MS, stop.x, stop.y - 28));
      c.hold = setTimeout(() => crowTakeOff(c), CROW_LEG_MS + CROW_HOLD_MS);
      delay = CROW_LEG_MS + rand(600, 1800);
    } else {
      requestAnimationFrame(() => crowFly(c, FLIGHT_MS, goal.left, goal.top));
      c.arrive = setTimeout(() => landed(c), FLIGHT_MS);
    }
    if (Math.random() < (now.hoard.watch || 0)) setTimeout(() => guard(), delay);
    return true;
  }
  const CROW_LEG_MS = 4500;
  const CROW_HOLD_MS = 3500;
  function crowFly(c, ms, left, top) {
    c.node.style.transition = 'left ' + ms + 'ms ease-in-out, top ' + ms + 'ms ease-in-out';
    c.node.style.left = Math.round(left) + 'px';
    c.node.style.top = Math.round(top) + 'px';
  }
  // A stretch of a window's top edge to sit on, or null.
  function crowPerchSpot() {
    const list = ctx.windows.list();
    const open = edges(list).filter((e) => e.x1 - e.x0 >= 70);
    if (!open.length) return null;
    const e = open[Math.floor(Math.random() * open.length)];
    const win = list.find((o) => o.id === e.id);
    return { id: e.id, wx: win ? win.x : 0, x: rand(e.x0, e.x1 - 36), y: e.y };
  }
  // Done looking about: on to the sprout.
  function crowTakeOff(c) {
    if (c.done || !c.perch) return;
    clearTimeout(c.hold);
    c.perch = null;
    crowFly(c, FLIGHT_MS - CROW_LEG_MS + 1500, c.goal.left, c.goal.top);
    c.arrive = setTimeout(() => landed(c), FLIGHT_MS - CROW_LEG_MS + 1500);
  }
  // The window it sits on is dragged about: it goes along, or leaves if it is gone.
  ctx.windows.onChange((list) => {
    const c = crowNow;
    if (!c || !c.perch || c.done) return;
    const win = list.find((o) => o.id === c.perch.id);
    const edge = edges(list).find((e) => e.id === c.perch.id);
    if (!win || !edge) return crowTakeOff(c);
    c.perch.x = Math.max(edge.x0, Math.min(edge.x1 - 36, c.perch.x + (win.x - c.perch.wx)));
    c.perch.wx = win.x;
    c.perch.y = edge.y;
    crowFly(c, 300, c.perch.x, edge.y - 28);
  });
  // It got there first: it pecks, takes a ghost and is gone.
  async function landed(c) {
    if (c.done) return;
    c.done = true;
    const at = ctx.crypt.whereIs(c.id);
    c.node.classList.add('is-pecking');
    if (at) {
      const out = await act({ crow: { at: at.index } });
      if (out.ok) say('A crow took a ghost.', 2500);
    }
    setTimeout(() => {
      c.node.style.transition = 'left 1.2s ease-out, top 1.2s ease-out';
      c.node.style.top = '-60px';
      setTimeout(() => { c.node.remove(); if (crowNow === c) crowNow = null; }, 1300);
    }, 700);
  }
  // The dragon goes after the crow.
  async function guard() {
    const c = crowNow;
    if (!c || c.sent || c.done || !now || ['drill', 'held'].includes(mode)) return;
    c.sent = true;
    mode = 'treasure';
    node.classList.remove('is-napping');
    const [w, h] = SIZE[now.stage];
    for (let i = 0; i < 45 && !c.done; i++) {
      const r = c.node.getBoundingClientRect();
      const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
      node.classList.toggle('is-right', tx > x + w / 2);
      x = tx - w / 2; y = ty - h / 2;
      place(0.18);
      await new Promise((ok) => setTimeout(ok, 180));
      const d = node.getBoundingClientRect();
      if (Math.hypot(d.left + d.width / 2 - tx, d.top + d.height / 2 - ty) < Math.max(34, w / 2)) break;
    }
    mode = 'stare';
    until = performance.now() + 4000;
    if (c.done) return;
    c.done = true;
    clearTimeout(c.arrive);
    clearTimeout(c.hold);
    const r = c.node.getBoundingClientRect();
    ctx.puff(r.left + r.width / 2, r.top + r.height / 2);
    c.node.remove();
    if (crowNow === c) crowNow = null;
    const out = await act({ crow: { stopped: true } });
    if (out.ok && out.gained) ctx.pop('+' + out.gained, 'is-souls');
  }
  setInterval(() => { if (finding && canCrow() && Math.random() < 0.25) spawnCrow(); }, 30000);

  async function petted(e) {
    const out = await act({ pet: true });
    const r = node.getBoundingClientRect();
    for (let k = 0; k < (out.ok ? 3 : 1); k++) {
      const p = el('div', 'dragon-heart', now && now.stage === 'egg' ? '✦' : '♥');
      p.style.left = Math.round((e ? e.clientX : r.left + r.width / 2) + rand(-10, 10)) + 'px';
      p.style.top = Math.round(r.top + rand(0, 10)) + 'px';
      field.appendChild(p);
      setTimeout(() => p.remove(), 1600);
    }
    if (out.ok && out.gained) ctx.pop('+' + out.gained, 'is-souls');
  }

  // Where it goes: after the reaper, a little behind him; now and then off to
  // nap by the garden or to perch at the top of the screen.
  function wander() {
    if (!now || now.stage === 'egg' || document.hidden || mode === 'drill' || mode === 'held' || mode === 'treasure') return;
    const t = performance.now();
    const [w, h] = SIZE[now.stage];
    if (now.job || now.sparring) return workWander(t, w, h);
    if (['laps', 'forge', 'spar'].includes(mode)) { endWork(); until = 0; }
    if (t < until && mode !== 'follow') return;
    const roll = Math.random();
    // Now and then it goes and stares, hungrily, at a snail.
    const snail = ctx.crypt.workerBox && ctx.crypt.workerBox('snail');
    if (mode === 'follow' && t >= until && snail && roll < 0.12) {
      mode = 'stare';
      until = t + rand(8000, 15000);
      x = snail.left + (snail.left > innerWidth / 2 ? -w - 6 : snail.width + 6);
      y = innerHeight - h;
      node.classList.toggle('is-right', x < snail.left);
      place(2);
      return;
    }
    if (mode === 'follow' && t >= until && roll >= 0.25 && roll < 0.33 && peekAtWindow(t)) return;
    if (mode === 'follow' && t >= until && roll < 0.25) {
      mode = roll < 0.15 ? 'nap' : 'perch';
      until = t + rand(20000, 50000);
      x = mode === 'nap' ? rand(40, innerWidth - w - 40) : rand(40, innerWidth - w - 40);
      y = mode === 'nap' ? innerHeight - h : 0;
      node.classList.toggle('is-napping', mode === 'nap');
      place(2.5);
      return;
    }
    if (mode !== 'follow') {
      const wasPeek = mode === 'peek';
      if (wasPeek) { peek = null; peekReady = false; }
      mode = 'follow';
      if (wasPeek) wantWindows();
      until = t + rand(15000, 40000);
      node.classList.remove('is-napping');
    }
    const c = ctx.center();
    const side = c.x > innerWidth / 2 ? -1 : 1;
    const tx = c.x + side * (60 + w / 2) - w / 2;
    const ty = c.y - h / 2 + 20;
    const dist = Math.hypot(tx - x, ty - y);
    if (dist > 30) {
      node.classList.toggle('is-right', tx > x);
      x = tx;
      y = ty;
      place(Math.min(2.2, dist / 300 + 0.9));
    }
  }
  setInterval(wander, 900);

  // --- At work -------------------------------------------------------------------------
  // It stays on the screen for every job: flight school (laps round the edge),
  // the forge (an anvil by the garden, hammer and sparks) and sparring (shadow
  // ghosts to breathe on, until it is tired or told to stop).
  let work = null; // { what: 'laps' | 'forge' | 'spar', stop: number, ghost: node, anvil: node }
  let sparTick = 0;
  function endWork() {
    if (work) {
      if (work.ghost) work.ghost.remove();
      if (work.anvil) work.anvil.remove();
    }
    work = null;
    if (node) node.classList.remove('is-hammering');
    clearInterval(sparTick);
  }
  function syncWork() {
    const want = !now ? null : now.job ? (now.job.kind === 'school' ? 'laps' : 'forge') : now.sparring ? 'spar' : null;
    if (!want && work) { endWork(); mode = 'follow'; until = 0; }
    if (want && (!work || work.what !== want)) {
      endWork();
      work = { what: want, stop: 0 };
      mode = want;
      until = 0;
      if (want === 'spar') sparTick = setInterval(() => { act({ spar: { tick: true } }).then((o) => { if (o && o.stopped) say(o.stopped, 4000); }); }, 30000);
    }
  }
  function workWander(t, w, h) {
    if (!work || mode === 'held' || mode === 'drill' || mode === 'treasure') return;
    if (t < until) return;
    if (work.what === 'laps') {
      // Round the screen's edge, one corner after another.
      const pts = [[40, 30], [innerWidth - w - 40, 30], [innerWidth - w - 40, innerHeight - h - 10], [40, innerHeight - h - 10]];
      const to = pts[work.stop++ % 4];
      node.classList.toggle('is-right', to[0] > x);
      x = to[0];
      y = to[1];
      until = t + 2400;
      place(2.2);
    } else if (work.what === 'forge') {
      if (!work.anvil) {
        work.anvil = el('div', 'anvil');
        field.appendChild(work.anvil);
      }
      const c = ctx.center();
      const ax = Math.max(60, Math.min(innerWidth - 80, c.x + (c.x > innerWidth / 2 ? -150 : 150)));
      work.anvil.style.left = ax + 'px';
      work.anvil.style.top = innerHeight - 30 + 'px';
      x = ax - w + 24;
      y = innerHeight - h;
      node.classList.add('is-right');
      place(1.2);
      // A swing of the hammer: sparks off the anvil.
      node.classList.add('is-hammering');
      setTimeout(() => node && node.classList.remove('is-hammering'), 350);
      for (let i = 0; i < 5; i++) {
        const sp = el('div', 'dragon-spark is-ember');
        sp.style.left = ax + rand(-14, 14) + 'px';
        sp.style.top = innerHeight - 36 + 'px';
        sp.style.setProperty('--dx', Math.round(rand(-30, 30)) + 'px');
        field.appendChild(sp);
        setTimeout(() => sp.remove(), 800);
      }
      until = t + 1500;
    } else {
      // Sparring: a shadow ghost drifts in, it breathes on it, the ghost goes.
      if (!work.ghost) {
        const g = el('div', 'spar-ghost');
        g.style.left = rand(80, innerWidth - 120) + 'px';
        g.style.top = rand(40, innerHeight * 0.45) + 'px';
        field.appendChild(g);
        work.ghost = g;
        const gx = parseFloat(g.style.left), gy = parseFloat(g.style.top);
        node.classList.toggle('is-right', gx > x);
        x = Math.max(4, Math.min(innerWidth - w - 4, gx + (gx > innerWidth / 2 ? w * 0.8 : -w * 0.8)));
        y = Math.max(4, Math.min(innerHeight - h, gy));
        place(1.3);
        until = t + 1800;
      } else {
        const g = work.ghost;
        breathe(parseFloat(g.style.left) + 14, parseFloat(g.style.top) + 14);
        g.classList.add('is-hit');
        setTimeout(() => g.remove(), 500);
        work.ghost = null;
        until = t + 900;
      }
    }
  }

  // --- Peek-a-boo --------------------------------------------------------------------
  // Now and then it flies to the top edge of one of your windows and peeks over
  // it, only its head showing. Click it and it ducks out of sight, then pops up
  // again. It goes with the window as it is dragged about.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let peekReady = false;
  let peek = null; // { id, wx, off }
  function wantWindows() {
    const on = !!now && now.stage !== 'egg' && !still;
    ctx.windows.want('dragon', on, on && mode === 'peek');
  }
  function peekAtWindow(t) {
    if (still || !now || now.stage === 'egg') return false;
    const [w, h] = SIZE[now.stage];
    const open = edges(ctx.windows.list()).filter((e) => e.x1 - e.x0 >= w + 20);
    if (!open.length) return false;
    const e = open[Math.floor(Math.random() * open.length)];
    const win = ctx.windows.list().find((o) => o.id === e.id);
    mode = 'peek';
    peekReady = false;
    until = t + rand(9000, 15000);
    peek = { id: e.id, wx: win ? win.x : 0 };
    x = rand(e.x0, e.x1 - w);
    y = e.y - h * 0.55;
    node.classList.remove('is-napping');
    node.classList.toggle('is-right', x > innerWidth / 2);
    place(1.8);
    wantWindows();
    setTimeout(() => { if (mode === 'peek' && peek) { peekReady = true; node.classList.add('is-peeking'); } }, 1900);
    return true;
  }
  function duck() {
    node.classList.add('is-ducking');
    sound.chime();
    setTimeout(() => {
      if (mode !== 'peek') return;
      node.classList.remove('is-ducking');
      say('Boo!', 1500);
      until = Math.min(until, performance.now() + 3500);
    }, 1500);
  }
  ctx.windows.onChange((list) => {
    if (mode !== 'peek' || !peek || !now) return;
    const win = list.find((o) => o.id === peek.id);
    const edge = edges(list).find((e) => e.id === peek.id);
    if (!win || !edge) { until = 0; return; }
    const [w, h] = SIZE[now.stage];
    x = Math.max(edge.x0, Math.min(edge.x1 - w, x + (win.x - peek.wx)));
    peek.wx = win.x;
    y = edge.y - h * 0.55;
    place(0.3);
  });

  // --- In a hunt -------------------------------------------------------------------
  // A hunter breathes on a ghost: a burst of its element from its mouth to it.
  // Each element breathes its own way: Ember a stream of fire and embers,
  // Frost a spray of ice shards, Shadow rolling smoke, Storm a lightning bolt.
  function breathe(tx, ty) {
    if (!node) return;
    const r = node.getBoundingClientRect();
    // Its art faces left; turned (is-right), its mouth is on the right.
    const fx = node.classList.contains('is-right') ? r.right - 10 : r.left + 10;
    const fy = r.top + r.height * 0.3;
    const len = Math.hypot(tx - fx, ty - fy);
    const along = (t) => ({ x: fx + (tx - fx) * t, y: fy + (ty - fy) * t });
    const bit = (cls, t, life, style = {}) => {
      const p = along(t);
      const b = el('div', cls);
      b.style.left = Math.round(p.x) + 'px';
      b.style.top = Math.round(p.y) + 'px';
      Object.assign(b.style, style);
      field.appendChild(b);
      setTimeout(() => b.remove(), life);
    };
    if (now.element === 'storm') {
      // A jagged bolt, drawn as a line that jumps about the straight path.
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'breath-bolt');
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const p = along(i / 8);
        const n = i === 0 || i === 8 ? 0 : rand(-14, 14);
        const nx = -(ty - fy) / (len || 1), ny = (tx - fx) / (len || 1);
        pts.push((p.x + nx * n).toFixed(1) + ',' + (p.y + ny * n).toFixed(1));
      }
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      line.setAttribute('points', pts.join(' '));
      svg.appendChild(line);
      field.appendChild(svg);
      setTimeout(() => svg.remove(), 380);
      return;
    }
    const beam = el('div', 'dragon-breath is-' + now.element);
    beam.style.left = fx + 'px';
    beam.style.top = fy + 'px';
    beam.style.width = len + 'px';
    beam.style.rotate = Math.atan2(ty - fy, tx - fx) + 'rad';
    field.appendChild(beam);
    setTimeout(() => beam.remove(), 450);
    if (now.element === 'ember') for (let i = 0; i < 9; i++) bit('breath-ember', rand(0.2, 1), 900, { '--dx': Math.round(rand(-14, 14)) + 'px' });
    if (now.element === 'frost') for (let i = 0; i < 7; i++) bit('breath-shard', rand(0.25, 1), 700, { rotate: Math.round(rand(0, 360)) + 'deg' });
    if (now.element === 'shadow') for (let i = 0; i < 6; i++) bit('breath-smoke', rand(0.2, 1), 1000);
  }

  // Dragonbreath (a ring ability): it breathes right across the screen.
  function breathAcross() {
    if (!node) return;
    const r = node.getBoundingClientRect();
    const right = r.left < innerWidth / 2;
    node.classList.toggle('is-right', right);
    for (let i = 0; i < 4; i++) setTimeout(() => breathe(right ? innerWidth - 20 : 20, r.top + r.height * 0.3 + (i - 1.5) * 50), i * 120);
  }
  // A dive at a wraith (the Lore perk): it swoops through it.
  function dive(tx, ty) {
    if (!node) return Promise.resolve();
    const from = { x, y };
    x = tx - SIZE[now.stage][0] / 2;
    y = ty - SIZE[now.stage][1] / 2;
    place(0.35);
    return new Promise((resolve) => setTimeout(() => { x = from.x; y = from.y; place(0.6); resolve(); }, 380));
  }

  // Fireworks (the Lore perk, for a finished hourglass): bursts of its element above it.
  function fireworks() {
    if (!node) return;
    const r = node.getBoundingClientRect();
    for (let k = 0; k < 4; k++) {
      setTimeout(() => {
        const cx = r.left + r.width / 2 + rand(-120, 120);
        const cy = Math.max(40, r.top - rand(60, 180));
        for (let i = 0; i < 12; i++) {
          const spark = el('div', 'dragon-spark is-' + now.element);
          spark.style.left = cx + 'px';
          spark.style.top = cy + 'px';
          const a = (i / 12) * Math.PI * 2;
          spark.style.setProperty('--dx', Math.round(Math.cos(a) * rand(30, 60)) + 'px');
          spark.style.setProperty('--dy', Math.round(Math.sin(a) * rand(30, 60)) + 'px');
          field.appendChild(spark);
          setTimeout(() => spark.remove(), 1100);
        }
      }, k * 350);
    }
  }

  // --- Training you play ------------------------------------------------------------
  // Each kind of training is a little game; how well it went is the quality the
  // rules weigh it by (a better drill, more growth).
  let drilling = false;
  let heldBall = null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const spot = (pad = 80) => ({ x: rand(pad, innerWidth - pad), y: rand(pad, innerHeight - pad - 80) });

  // Hunt: lights appear about the screen; click one and it breathes on it.
  async function targetPractice() {
    const n = 6;
    let hit = 0;
    say('Target practice.\nClick the lights.', 3000);
    for (let i = 0; i < n; i++) {
      const p = spot();
      const orb = el('div', 'drill-orb hit');
      orb.style.left = Math.round(p.x - 14) + 'px';
      orb.style.top = Math.round(p.y - 14) + 'px';
      orb.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (orb.classList.contains('is-popped')) return;
        hit += 1;
        breathe(p.x, p.y);
        orb.classList.add('is-popped');
        setTimeout(() => orb.remove(), 400);
      });
      field.appendChild(orb);
      setTimeout(() => orb.isConnected && !orb.classList.contains('is-popped') && orb.remove(), 3200);
      await wait(900);
    }
    await wait(3000);
    return hit / n;
  }

  // Garden: it follows your cursor for a while; fly it through the rings.
  async function flightLesson() {
    const rings = Array.from({ length: 4 }, () => {
      const p = spot(110);
      const ring = el('div', 'drill-ring');
      ring.style.left = Math.round(p.x - 30) + 'px';
      ring.style.top = Math.round(p.y - 30) + 'px';
      field.appendChild(ring);
      return { ...p, ring, passed: false };
    });
    say('Flight lesson.\nLead it through the rings with your cursor.', 3500);
    const [w, h] = SIZE[now.stage];
    const end = performance.now() + 11000;
    while (performance.now() < end && rings.some((r) => !r.passed)) {
      const c = ctx.cursor;
      if (c && c.x > -999) {
        node.classList.toggle('is-right', c.x > x + w / 2);
        x = c.x - w / 2;
        y = c.y - h / 2;
        place(0.12);
      }
      for (const r of rings) {
        if (!r.passed && Math.hypot(x + w / 2 - r.x, y + h / 2 - r.y) < 40) {
          r.passed = true;
          r.ring.classList.add('is-passed');
        }
      }
      await wait(60);
    }
    rings.forEach((r) => setTimeout(() => r.ring.remove(), 300));
    return rings.filter((r) => r.passed).length / rings.length;
  }

  // Tricks: fetch. Throw the ball (drag it and let go); it brings it back.
  async function fetchGame() {
    const throws = 3;
    let distance = 0;
    say('Fetch.\nThrow the ball: drag it, and let go.', 3500);
    for (let k = 0; k < throws; k++) {
      const [w, h] = SIZE[now.stage];
      const ball = el('div', 'drill-ball hit');
      let bx = Math.min(innerWidth - 40, x + w + 10);
      let by = Math.max(10, y + h / 2);
      const put = () => { ball.style.left = Math.round(bx) + 'px'; ball.style.top = Math.round(by) + 'px'; };
      put();
      field.appendChild(ball);
      // Wait for a throw: a drag and a let-go, or give up after a while.
      const thrown = await new Promise((resolve) => {
        const trail = [];
        const give = setTimeout(() => resolve(null), 9000);
        ball.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          heldBall = ball;
          try { ball.setPointerCapture(e.pointerId); } catch {}
        });
        ball.addEventListener('pointermove', (e) => {
          if (heldBall !== ball) return;
          bx = e.clientX - 12; by = e.clientY - 12; put();
          trail.push({ x: e.clientX, y: e.clientY, t: performance.now() });
          if (trail.length > 6) trail.shift();
        });
        ball.addEventListener('pointerup', () => {
          if (heldBall !== ball) return;
          heldBall = null;
          clearTimeout(give);
          const a = trail[0] || { x: bx, y: by, t: 0 }, b = trail[trail.length - 1] || a;
          const dt = Math.max(16, b.t - a.t);
          resolve({ vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt });
        });
      });
      if (!thrown) { ball.remove(); continue; }
      // It flies, slowing, bouncing off the edges.
      const from = { x: bx, y: by };
      let { vx, vy } = thrown;
      for (let i = 0; i < 40 && Math.hypot(vx, vy) > 0.05; i++) {
        bx += vx * 16; by += vy * 16;
        if (bx < 0 || bx > innerWidth - 24) vx = -vx;
        if (by < 0 || by > innerHeight - 24) vy = -vy;
        bx = Math.max(0, Math.min(innerWidth - 24, bx)); by = Math.max(0, Math.min(innerHeight - 24, by));
        vx *= 0.9; vy *= 0.9;
        put();
        await wait(16);
      }
      distance += Math.hypot(bx - from.x, by - from.y);
      // After it! It catches it and brings it back.
      node.classList.toggle('is-right', bx > x);
      x = bx - w / 2; y = by - h / 2;
      place(0.5);
      await wait(550);
      ball.remove();
      await wait(250);
    }
    return Math.min(1, distance / 1500);
  }

  const DRILLS = { hunt: targetPractice, garden: flightLesson, tricks: fetchGame };
  async function drill(kind) {
    if (drilling || !now || now.stage === 'egg') return { ok: false, error: 'Not now.' };
    if (!now.canTrain) { say('It is tired. Let it rest a while.', 3000); return { ok: false, error: 'tired' }; }
    drilling = true;
    card.close(owner);
    mode = 'drill';
    node.classList.remove('is-napping');
    let quality = 0;
    try {
      quality = await DRILLS[kind]();
    } finally {
      drilling = false;
      heldBall = null;
      mode = 'follow';
    }
    const out = await act({ train: kind, quality });
    if (out.ok) {
      sound.chime();
      const words = quality >= 0.9 ? 'Flawless.' : quality >= 0.5 ? 'Good.' : quality > 0 ? 'It will learn.' : 'It watched you, mostly.';
      say(words + '\n+' + out.gained + ' growth.', 3500);
    } else {
      say(out.error, 3000);
    }
    return out;
  }

  // --- Its card ---------------------------------------------------------------------
  // Two tabs: Care (how it is, feeding, training) and Ascend (ascension and
  // the perks scales buy). The longer words are in tooltips, to keep it small.
  const box = el('div', 'dragon-card');
  const head = el('h2', null, 'DRAGON');
  const close = el('button', 'card-x', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', () => card.close(owner));
  head.appendChild(close);
  let tab = 'care';
  const tabs = el('div', 'row crypt-tabs');
  const tabChips = [['care', 'Care'], ['work', 'Work'], ['hoard', 'Hoard'], ['ascend', 'Ascend']].map(([id, label]) => {
    const c = chip(label, () => { tab = id; paint(); });
    c.dataset.tab = id;
    tabs.appendChild(c);
    return c;
  });
  const page = el('div', 'dragon-page');
  box.append(head, tabs, page);

  const meter = (label, value, max, kind, tip) => {
    const row = el('div', 'dragon-meter');
    const bar = el('div', 'dragon-bar ' + (kind || ''));
    const fill = el('span');
    fill.style.width = Math.max(0, Math.min(100, value / max * 100)).toFixed(1) + '%';
    bar.appendChild(fill);
    row.append(el('b', null, label), bar);
    if (tip) row.title = tip;
    return row;
  };
  const tipped = (c, tip) => { c.title = tip; return c; };

  function carePage(d) {
    if (d.stage === 'egg') {
      page.append(meter('Warmth', d.warmth, 100, 'is-warm'),
        el('p', 'muted', 'It warms slowly on its own. Click it in the garden to warm it; every finished hourglass warms it more.'));
      return;
    }
    const ap = d.appetite;
    const meters = el('div', 'dragon-meters');
    meters.append(
      meter(d.nextAt ? 'Growth' : 'Grown', d.nextAt ? d.xp : 1, d.nextAt || 1, 'is-xp', d.nextAt ? d.xp + ' of ' + d.nextAt + ' to grow' : 'Fully grown'),
      meter('Bond', d.bond, 100, 'is-bond', 'Bond ' + d.bond + ': care makes it grow faster; it fades if left alone for days'),
      meter('Energy', d.energy, 100, 'is-energy', 'Energy ' + d.energy + ': a drill takes 25, and it comes back with time'),
      meter(ap.left ? 'Hunger' : 'Full', ap.left, ap.of, 'is-hunger', ap.left ? 'It can eat ' + ap.left + ' more growth today (ghosts from hunts fill half)' : 'Full till tomorrow'));
    page.appendChild(meters);
    if (!d.branch) page.appendChild(el('p', 'muted dragon-hint', 'What you train it in most picks its path when it becomes a wyvern.'));

    const feed = el('div', 'row dragon-row');
    feed.appendChild(el('span', 'muted', 'Feed'));
    if (ap.left) {
      const bite = Math.min(10, ap.left);
      const ate = (o) => (o.ok ? say(o.full ? 'It is full.' : 'Nom.', 2000) : say(o.error, 3000));
      const b = tipped(chip('Bite · ' + bite * ap.souls, () => act({ feed: bite * ap.souls }).then(ate)), 'A bite: ' + bite * ap.souls + ' souls');
      b.dataset.feed = 'bite';
      feed.appendChild(b);
      if (ap.left > bite) {
        const f = tipped(chip('Fill · ' + ap.left * ap.souls, () => act({ feed: ap.left * ap.souls }).then(ate)), 'Fill it up: ' + ap.left * ap.souls + ' souls');
        f.dataset.feed = 'fill';
        feed.appendChild(f);
      }
    } else {
      feed.appendChild(el('span', 'muted', 'full till tomorrow'));
    }
    // Its favourite food: a snail from the garden, once a day.
    const snails = ((ctx.crypt.get().kinds || []).find((k) => k.id === 'snail') || { count: 0 }).count;
    if (snails) {
      const treat = tipped(chip(d.snailToday ? 'Snail ♥' : 'Had its snail', async () => {
        const o = await act({ snail: true });
        if (!o.ok) return say(o.error, 3000);
        sound.chime();
        say(['Crunch.', 'Its favourite. It will not stop purring.', 'Gone in one bite.'][Math.floor(Math.random() * 3)], 3000);
      }, d.snailToday ? 'solid' : undefined), d.snailToday
        ? 'Its favourite food, once a day: one of your ' + snails + ' snails. Worth more than a day of meals.'
        : 'It has had its snail today. Tomorrow.');
      treat.dataset.feed = 'snail';
      treat.disabled = !d.snailToday;
      feed.appendChild(treat);
    }
    const train = el('div', 'row dragon-row');
    train.append(el('span', 'muted', 'Train'), ...TRAIN.map(([k, label]) => {
      const c = tipped(chip(label + ' · ' + d.train[k], () => drill(k)), { hunt: 'Target practice: click the lights', garden: 'A flight lesson: lead it through the rings', tricks: 'Fetch: throw the ball' }[k]);
      c.dataset.train = k;
      c.disabled = !d.canTrain;
      return c;
    }));
    page.append(feed, train, questRow(d));
  }

  // Work: spar (no timer), flight school (an hour, four, eight) or a job it is at.
  function workRow(d) {
    const row = el('div', 'row dragon-row');
    row.dataset.work = d.job ? 'job' : d.sparring ? 'spar' : 'ready';
    row.appendChild(el('span', 'muted', 'Work'));
    if (d.job) {
      const left = Math.max(1, Math.ceil((d.job.until - Date.now()) / 60000));
      row.appendChild(el('span', 'muted', d.job.name + ': ' + (left >= 60 ? Math.round(left / 6) / 10 + 'h' : left + ' min') + ' left'));
      const stop = tipped(chip('Call off', () => act({ job: { cancel: true } }).then((o) => say(o.ok ? 'It stops, with nothing to show.' : o.error, 3000))), 'Nothing comes of it (a forging\'s souls are lost)');
      stop.dataset.jobCancel = '1';
      row.appendChild(stop);
      return row;
    }
    const spar = tipped(chip(d.sparring ? 'Stop' : 'Spar', () => act({ spar: d.sparring ? { stop: true } : { start: true } }).then((o) => { if (!o.ok) say(o.error, 3000); })),
      d.sparring ? 'Call it off the shadows' : 'It fights shadow ghosts until it is tired or you stop it: ' + d.sparLeft + ' growth left to learn today');
    spar.dataset.spar = d.sparring ? 'stop' : 'start';
    row.appendChild(spar);
    for (const t of d.schools) {
      const c = tipped(chip(t.name + ' · ' + t.hours + 'h', () => act({ job: { school: t.id } }).then((o) => say(o.ok ? 'Flight school. It flies the screen for ' + t.hours + ' hour' + (t.hours === 1 ? '' : 's') + '.' : o.error, 3000))),
        'Flight school, ' + t.hours + ' hour' + (t.hours === 1 ? '' : 's') + ': about ' + t.grows + ' growth and ' + t.bond + ' bond');
      c.dataset.schoolStart = t.id;
      row.appendChild(c);
    }
    return row;
  }

  // The armory: a drake or older forges its pieces, level by level, for souls and hours.
  function armoryRow(d) {
    const row = el('div', 'row dragon-row');
    row.dataset.armory = '1';
    row.appendChild(el('span', 'muted', 'Forge'));
    for (const x of d.armory) {
      const label = x.name + ' ' + x.level + '/' + x.max;
      const c = tipped(chip(label, () => act({ job: { forge: x.id } }).then((o) => say(o.ok ? 'To the forge: ' + x.name.toLowerCase() + '. ' + o.hours + ' hours.' : o.error, 3000)), x.level ? 'solid' : undefined),
        x.blurb + ' Now: ' + x.now + (x.next ? '. Next level: ' + x.next.souls + ' souls, ' + x.next.hours + ' hours.' : '. As good as it gets.'));
      c.dataset.forge = x.id;
      c.disabled = !x.next || !!d.job;
      row.appendChild(c);
    }
    return row;
  }

  // Today's quest: three offered, pick one; when it is done, collect the pay. (One line, to keep the card small.)
  function questRow(d) {
    const qd = d.quest;
    const row = el('div', 'row dragon-row');
    row.dataset.quest = qd.taken ? (qd.taken.paid ? 'paid' : qd.taken.ready ? 'ready' : 'taken') : 'offered';
    const pay = (x) => x.souls + ' souls' + (x.scales ? ' + ' + x.scales + ' scale' : '');
    row.appendChild(el('span', 'muted', 'Quest'));
    if (!qd.taken) {
      for (const x of qd.offered) {
        const c = tipped(chip(x.name, () => act({ quest: { take: x.id } }).then((o) => (o.ok ? say('Quest: ' + x.ask.toLowerCase() + '.', 3000) : say(o.error, 3000)))),
          x.ask + ' · pays ' + pay(x));
        c.dataset.questTake = x.id;
        row.appendChild(c);
      }
      return row;
    }
    const t = qd.taken;
    if (t.paid) {
      row.appendChild(el('span', 'muted', t.name + ': done. A new quest tomorrow.'));
      return row;
    }
    const go = tipped(chip(t.ready ? 'Collect · ' + pay(t) : t.name + ' ' + t.have + '/' + t.n, () => act({ quest: { claim: true } }).then((o) => {
      if (!o.ok) return say(o.error, 3000);
      sound.chime();
      say('Quest done.' + (o.scales ? '\n+' + o.scales + ' dragon scale.' : ''), 3000);
    }), t.ready ? 'solid' : undefined), t.ask + ' · pays ' + pay(t));
    go.dataset.questClaim = '1';
    go.disabled = !t.ready;
    row.appendChild(go);
    return row;
  }

  function workPage(d) {
    page.appendChild(workRow(d));
    if (d.armory.length) page.appendChild(armoryRow(d));
    else page.appendChild(el('p', 'muted', 'A drake or older can work the forge.'));
  }

  function hoardPage(d) {
    const h = d.hoard;
    page.appendChild(el('p', 'muted', h.treasures
      ? h.treasures + ' treasure' + (h.treasures === 1 ? '' : 's') + ' in its hoard. ' + (h.left ? 'It watches for more.' : 'It has found all it will today.')
      : 'Now and then something shiny drifts across your screen. It will catch it and start a hoard. (Click one to send it.)'));
    for (const r of h.relics) {
      const item = el('div', 'crypt-item dragon-perk' + (r.level ? '' : ' is-locked'));
      const text = el('div');
      text.append(el('b', null, (r.level ? r.name : '???') + ' ' + r.level + '/' + r.max), el('span', 'muted', r.level ? r.blurb : 'Not found yet.'));
      item.appendChild(text);
      page.appendChild(item);
    }
  }

  function ascendPage(d) {
    const asc = el('div', 'dragon-ascend');
    if (d.ascend.scales) {
      const go = tipped(chip('Ascend · +' + d.ascend.scales + ' scales', async () => {
        const out = await act({ ascend: true });
        if (out.ok) { sound.bell(); say('It ascends.\nA new egg: ' + NAMES[out.element].toLowerCase() + '. Lineage ' + (out.lineage + 1) + '.', 6000); }
      }, 'solid'), 'It returns as an egg of a new element, a lineage higher, and leaves Dragon Scales, which you keep');
      asc.append(el('p', 'muted', 'Ready to ascend.'), go);
    } else {
      asc.appendChild(el('p', 'muted', d.stage === 'egg' ? 'An elder, grown and loved, can ascend.' : d.ascend.why));
    }
    page.append(asc, el('p', 'dragon-scales', 'Dragon Scales: ' + d.scales));
    // Heirlooms: bought with the garden's souls, kept through every ascension.
    const hl = d.heirloom;
    const heir = el('div', 'crypt-item dragon-perk');
    heir.title = 'Its line keeps them through every ascension.';
    const ht = el('div');
    ht.append(el('b', null, 'Heirlooms ' + hl.level + '/' + hl.max),
      el('span', 'muted', 'Souls for its line: it grows ' + 3 * hl.level + '% faster, and an ascended egg keeps ' + hl.level + '/' + hl.max + ' of its relics.'));
    const souls = (ctx.crypt.get() || {}).souls || 0;
    const hb = chip(hl.cost === null ? 'Done' : hl.cost + ' souls', () => act({ heirloom: true }).then((o) => (o.ok ? sound.chime() : say(o.error, 3000))), 'solid');
    hb.dataset.heirloom = '1';
    hb.disabled = hl.cost === null || souls < hl.cost;
    heir.append(ht, hb);
    page.appendChild(heir);
    for (const p of d.perks) {
      const item = el('div', 'crypt-item dragon-perk');
      item.title = p.blurb;
      const text = el('div');
      text.append(el('b', null, p.name + ' ' + p.level + '/' + p.max), el('span', 'muted', p.now));
      const get = chip(p.cost === null ? 'Done' : String(p.cost), () => act({ perk: p.id }).then((o) => (o.ok ? sound.chime() : say(o.error, 3000))), 'solid');
      get.dataset.perk = p.id;
      get.disabled = p.cost === null || d.scales < p.cost;
      item.append(text, get);
      page.appendChild(item);
    }
  }

  function paint() {
    page.replaceChildren();
    tabs.hidden = !now;
    if (!now) {
      const row = el('div', 'row end');
      row.appendChild(chip('Take the egg', async () => {
        const out = await act({ adopt: true });
        if (out.ok) { sound.bell(); say('An egg. ' + NAMES[out.adopted] + ', by the look of it.', 4000); }
      }, 'solid'));
      page.append(el('p', 'muted', 'An egg has turned up in the garden, warm to the touch. Take it, keep it warm, and it will hatch: a dragon, to raise and train.'), row);
      card.refit();
      return;
    }
    const d = now;
    tabChips.forEach((c) => c.classList.toggle('is-on', c.dataset.tab === tab));
    const path = d.branch ? ' · ' + d.branch : '';
    page.appendChild(el('p', 'dragon-title', NAMES[d.element] + ' ' + d.stage + path + (d.lineage ? ' · line ' + (d.lineage + 1) : '')));
    if (d.branch && tab === 'care') page.lastChild.title = BRANCH[d.branch];
    if (tab === 'ascend') ascendPage(d);
    else if (tab === 'hoard') hoardPage(d);
    else if (tab === 'work') workPage(d);
    else carePage(d);
    card.refit();
  }

  // Its own ring (opened from Dragon on his ring): what you do with it most,
  // one click each. `note` is the small line under a name; `off` greys it
  // out, with why in its tooltip.
  function ringItems() {
    const d = now;
    if (!d) return [];
    const item = (id, name, blurb, run, note = '', off = false) => ({ id: 'dragon-' + id, name, blurb, run, note, off, school: 'spirit' });
    const items = [item('card', 'Card', 'Its card: how it is, feeding, training, ascension and perks.', () => open('care'), 'all of it')];
    if (d.stage === 'egg') {
      items.push(item('pet', 'Warm it', 'Rub the egg to warm it (a little a day).', () => petted(), d.warmth + '% warm'));
      return items;
    }
    items.push(item('pet', 'Pet', 'A scratch: bond, and a little growth.', () => petted(), 'bond ' + d.bond));
    const ap = d.appetite;
    const bite = Math.min(10, ap.left);
    items.push(item('feed', 'Bite', ap.left ? 'A bite: ' + bite * ap.souls + ' souls.' : 'It is full till tomorrow.',
      () => act({ feed: bite * ap.souls }).then((o) => say(o.ok ? (o.full ? 'It is full.' : 'Nom.') : o.error, 2500)),
      ap.left ? bite * ap.souls + ' souls' : 'full', !ap.left));
    const snails = ((ctx.crypt.get().kinds || []).find((k) => k.id === 'snail') || { count: 0 }).count;
    if (snails && d.snailToday) {
      items.push(item('snail', 'Snail ♥', 'Its favourite, once a day: one of your snails.', () => act({ snail: true }).then((o) => {
        if (!o.ok) return say(o.error, 3000);
        sound.chime();
        say('Crunch. Its favourite.', 2500);
      }), snails + ' in the garden'));
    }
    const tired = d.canTrain ? '' : 'Too tired: energy comes back with time.';
    items.push(item('hunt', 'Hunt', tired || 'Target practice: click the lights.', () => drill('hunt'), 'drill · ' + d.train.hunt, !d.canTrain));
    items.push(item('garden', 'Flight', tired || 'A flight lesson: lead it through the rings.', () => drill('garden'), 'drill · ' + d.train.garden, !d.canTrain));
    items.push(item('tricks', 'Fetch', tired || 'Fetch: throw the ball.', () => drill('tricks'), 'drill · ' + d.train.tricks, !d.canTrain));
    // Its breath burst: charged, it is aimed; until then, how full.
    if (d.stageIndex >= 2) {
      const pct = d.hoard.burst;
      const what = { ember: 'Fire: sprouts where you aim it ripen, two ghosts each.', frost: 'Frost: in a hunt it freezes the ghosts where you aim it; on the garden, sprouts ripen.',
        shadow: 'Shadow: every sprout on the screen ripens a ghost.', storm: 'Storm: in a hunt lightning catches the ghosts where you aim it; on the garden, sprouts ripen.' }[d.element];
      items.push(item('burst', 'Burst', pct >= 100 ? 'Aim its breath. ' + what : 'Its breath is building (' + pct + '%). ' + what,
        () => aimBurst(), pct >= 100 ? 'ready' : pct + '%', pct < 100));
    }
    // It can call a wraith (a drake or older, every few hours; it tires it).
    if (d.stageIndex >= 2) {
      const g = ctx.crypt.get() || {};
      const w = g.wraiths || {};
      const wait = w.callAt ? Math.ceil((w.callAt - Date.now()) / 60000) : 0;
      const tired = d.energy < 40;
      const next = w.next ? w.next.name : 'Wraith';
      items.push(item('wraith', 'Wraith', wait > 0 ? 'It called one not long ago: again in ' + wait + ' minutes.' : tired ? 'Too tired to call one: energy comes back with time.'
        : 'Call a wraith to fight: the ' + next.toLowerCase() + ' answers.', () => callWraith(), wait > 0 ? wait + ' min' : next.toLowerCase(), wait > 0 || tired));
    }
    if (d.ascend.scales) items.push(item('ascend', 'Ascend', 'Ready to ascend: +' + d.ascend.scales + ' scales.', () => open('ascend'), '+' + d.ascend.scales + ' scales'));
    return items;
  }

  function open(which) {
    if (['care', 'hoard', 'ascend'].includes(which)) tab = which;
    paint();
    card.open(box, 'spirit', owner);
  }

  return {
    update,
    open,
    close() { card.close(owner); },
    isOpen: () => card.isOpen(owner),
    get: () => now,
    breathe,
    breathAcross,
    dive,
    fireworks,
    drill,
    ringItems,
    // Treasure: drift one across now (tests), and send the dragon after it.
    spawnTreasure: () => { if (!shiny) spawnTreasure(); return !!shiny; },
    // Whether treasures turn up by themselves (tests turn it off, to drift their own).
    setFinding(on) { finding = !!on; },
    // Lie down for a nap where it is (tests; it naps by itself now and then).
    nap() {
      if (!now || !node || now.stage === 'egg') return false;
      mode = 'nap';
      until = performance.now() + 30000;
      y = innerHeight - SIZE[now.stage][1];
      node.classList.add('is-napping');
      place(0);
      return true;
    },
    spawnCrow,
    // Peek over the top of a window at once (tests; it does so by itself now and then).
    peekNow() {
      if (!now || !node || ['drill', 'held', 'treasure'].includes(mode)) return false;
      mode = 'follow';
      return peekAtWindow(performance.now());
    },
    aimBurst,
    fireBurst,
    callWraith,
    guard,
    chase,
    // The fetch ball is in the hand: the window keeps the mouse till it is let go.
    holding: () => !!heldBall || !!held,
    // How many ghosts a hunter breathes on in a hunt; the Lore perk's level.
    breaths: () => (now ? now.breaths : 0),
    lore: () => (now ? (now.perks.find((p) => p.id === 'tricks') || { level: 0 }).level : 0),
    // In a hunt it flies up to a ghost and breathes on it (`hit` runs as it lands),
    // and stays where it is, for the next one. False when it is busy and cannot.
    async snatch(tx, ty, hit) {
      if (!now || !node || now.stage === 'egg' || ['held', 'drill', 'treasure'].includes(mode)) return false;
      mode = 'treasure';
      node.classList.remove('is-napping');
      const [w, h] = SIZE[now.stage];
      const toRight = tx > x + w / 2;
      node.classList.toggle('is-right', toRight);
      x = tx - w / 2 + (toRight ? -80 : 80);
      y = ty - h * 0.3;
      place(0.4);
      await wait(450);
      breathe(tx, ty);
      await wait(280);
      hit();
      await wait(150);
      mode = 'stare';
      until = performance.now() + 3000;
      return true;
    },
    // How many ghosts it goes after in a hunt: every one still loose, once it has hatched.
    huntCatches: () => (now && now.stage !== 'egg' ? Infinity : 0),
    // A ladybug on its back tickles: a sneeze of its element, sparks from its nose.
    sneeze() {
      if (!node || !now) return;
      const r = node.getBoundingClientRect();
      const fx = node.classList.contains('is-right') ? r.right - 10 : r.left + 10;
      const fy = r.top + r.height * 0.3;
      const dir = node.classList.contains('is-right') ? 1 : -1;
      for (let i = 0; i < 9; i++) {
        const spark = el('div', 'dragon-spark is-' + now.element);
        spark.style.left = Math.round(fx) + 'px';
        spark.style.top = Math.round(fy) + 'px';
        spark.style.setProperty('--dx', Math.round(dir * rand(20, 70)) + 'px');
        spark.style.setProperty('--dy', Math.round(rand(-30, 20)) + 'px');
        field.appendChild(spark);
        setTimeout(() => spark.remove(), 1100);
      }
      node.classList.remove('is-startled');
      say('Achoo!', 1500);
    },
    // It can carry a ladybug: hatched, at home and not in the hand.
    rideable: () => !!now && !!node && now.stage !== 'egg' && mode !== 'held',
    // Where it is, for a breath or a dive to start from.
    box: () => (node ? node.getBoundingClientRect() : null),
    // Where the egg sits (for its tender), or null if it has hatched.
    eggBox: () => (node && now && now.stage === 'egg' ? node.getBoundingClientRect() : null)
  };
}
