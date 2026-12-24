// Its favourite food is snails.
//
// The reaper's dragon: its rules, with no I/O, like crypt.js (it lives in the
// garden's saved state, as `c.dragon`, so the two can lean on each other).
//
// An egg, of one of four elements, hatches when it is warm enough: warmth
// comes slowly on its own, from being rubbed, and from finished hourglasses.
// The dragon grows by experience (souls fed to it, training, petting, the
// hunts it helps with) through five stages, and an Ancient form for a lineage
// that has ascended twice. Bond, from care, speeds growth and fades if it is
// left alone for days. Energy, which comes back with time, pays for training.
//
// Training is of three kinds; whichever it had most decides, when it becomes
// a wyvern, what it grows into: a Hunter breathes on ghosts in hunts, a
// Guardian makes the garden's sprouts grow faster, a Trickster earns souls
// when it plays.
//
// Quests: each day it is offered three small jobs (pet it, train it, catch
// treasure...); the user takes one, and when the day's work is done it pays
// souls, and for a hard one a Dragon Scale. One quest a day, taken or not.
//
// Jobs: it stays on the screen while it works. Flight school (an hour, four or
// eight) trains its wings: growth and bond. A forging (a few hours, and souls)
// adds a level to a piece of its armory, which helps it for good. Both finish
// by themselves, the app open or shut. Sparring has no timer: it fights shadow
// ghosts until it is tired or told to stop, and learns a little each minute.
//
// Prestige: an elder with a strong bond can ascend. It leaves Dragon Scales,
// which are kept for good, and returns as an egg of a new element, one
// lineage higher (it grows faster, and further). Scales buy perks in four
// lines: power, garden, looks and tricks.

export const ELEMENTS = ['ember', 'frost', 'shadow', 'storm'];
export const STAGES = ['egg', 'hatchling', 'drake', 'wyvern', 'elder', 'ancient'];
// Experience to reach each stage (from hatchling on).
export const XP_AT = [0, 0, 150, 1000, 3600, 8000];
// An elder can ascend once it has matured this far (its scales have hardened),
// and further each lineage: half as far again for each.
export const ASCEND_XP = 5000;
export const ascendAt = (d) => Math.round(ASCEND_XP * (1 + 0.5 * ((d && d.lineage) || 0)));
export const BRANCHES = { hunt: 'hunter', garden: 'guardian', tricks: 'trickster' };
const HOUR = 3600000;
const DAY = 24 * HOUR;
export const WARM_PER_HOUR = 4;      // an egg warms this much an hour on its own
export const PET_GAP_MS = 8000;      // petting counts once in this long
export const ENERGY_PER_HOUR = 12;
export const TRAIN_COST = 25;
export const BOND_DECAY_PER_DAY = 6;
export const ASCEND_BOND = 60;
// Its appetite: how much growth souls can give it in a day, at each stage,
// and how many souls make one point of growth (a bigger dragon eats more).
// Without a limit, a full garden could buy a whole dragon in an afternoon.
export const APPETITE = [0, 40, 70, 100, 140, 180];
export const MEAL_SOULS = [0, 2, 5, 12, 25, 40];
// Petting teaches it a little, but only this much a day.
export const PET_XP_A_DAY = 20;
// A snail is a treat: one a day.
export const SNAILS_A_DAY = 1;
// Rubbing an egg warms it, but only this much a day: time and hourglasses do the rest.
export const PET_WARMTH_A_DAY = 20;

// Perks bought with Dragon Scales: one price per level; what a level gives.
export const PERKS = [
  { id: 'power', name: 'Old blood', blurb: 'Grows faster, and a hunter breathes on more ghosts.', costs: [3, 6, 12, 20, 32], effect: (l) => '+' + l * 15 + '% growth, +' + l + ' breath' },
  { id: 'garden', name: 'Warm roots', blurb: 'The whole garden gathers more and grows faster.', costs: [4, 8, 14, 24, 36], effect: (l) => '+' + l * 10 + '% souls and growth' },
  { id: 'looks', name: 'Gleam', blurb: 'A brighter glow and an aura, deeper each level.', costs: [2, 5, 10], effect: (l) => ['no aura', 'a soft aura', 'a bright aura', 'a blazing aura'][l] },
  { id: 'tricks', name: 'Lore', blurb: 'Tricks only an ascended line learns: dive at a wraith, light up finished hourglasses, fetch ghosts back.', costs: [5, 10, 18], effect: (l) => ['none', 'dive at wraiths', '+ hourglass fireworks', '+ fetches escaping ghosts'][l] }
];
const PERK_BY_ID = new Map(PERKS.map((p) => [p.id, p]));

// Treasure: now and then something shiny drifts across the screen, and the
// dragon catches it and carries it to its hoard. Each pays souls; now and
// then it is a relic, which levels up a lasting boost. One at most every
// TREASURE_GAP_MS, TREASURES_A_DAY a day.
export const TREASURE_GAP_MS = 4 * 60000;
export const TREASURES_A_DAY = 15;
export const TREASURE_SOULS = 15;   // a treasure's souls, times its stage
export const RELIC_CHANCE = 0.2;
export const RELICS = [
  { id: 'star', name: 'Star shard', blurb: 'Hunts pay 5% more souls a level.', max: 5 },
  { id: 'coin', name: 'Old coin', blurb: 'The garden gathers 5% more a level.', max: 5 },
  { id: 'pearl', name: 'Moon pearl', blurb: 'The dragon grows 5% faster a level.', max: 5 },
  { id: 'lantern', name: 'Ghost lantern', blurb: 'Spirit-lights are 2% more likely a level.', max: 5 },
  { id: 'sand', name: 'Sand of ages', blurb: 'Finished hourglasses pay 5% more a level.', max: 5 }
];
const relicLevel = (d, id) => (d && d.hoard && d.hoard.relics[id]) || 0;

// Crows: now and then a shadow crow swoops at the garden's ripest sprout. The
// dragon intercepts it (by itself, or sent with a click); one that gets
// through steals a ghost. One at most every CROW_GAP_MS, CROWS_A_DAY a day.
export const CROW_GAP_MS = 6 * 60000;
export const CROWS_A_DAY = 12;
export const CROW_SOULS = 8;  // a crow stopped, times the dragon's stage

// Its breath burst: a charge that fills over BURST_MS (a drake or older),
// spent where the user aims it. On the garden it ripens sprouts (Ember the
// most, near where it is aimed; Shadow a little, every one on screen); in a
// hunt, Frost freezes the ghosts near it and Storm strikes them.
export const BURST_MS = 90 * 60000;
export const BURST_GHOSTS = { ember: 2, frost: 1, shadow: 1, storm: 1 };
export const BURST_IN_HUNTS = ['frost', 'storm'];

// Daily quests: what is asked, how much (`n`), the event it counts, and its
// pay: souls (times its stage) and Dragon Scales (hard ones only). The three
// offered on a day sit on one line of its card, so a name is one short word:
// tests/desktop.mjs checks that every three of them fit.
export const QUESTS = [
  { id: 'pet', name: 'Fuss', ask: 'Pet it 6 times', event: 'pet', n: 6, souls: 20, scales: 0 },
  { id: 'meal', name: 'Dinner', ask: 'Feed it 2 meals', event: 'feed', n: 2, souls: 20, scales: 0 },
  { id: 'snail', name: 'Treat', ask: "Give it its snail", event: 'snail', n: 1, souls: 25, scales: 0 },
  { id: 'drill', name: 'Drills', ask: 'Train it twice', event: 'train', n: 2, souls: 30, scales: 0 },
  { id: 'hour', name: 'Company', ask: 'Finish an hourglass with it', event: 'focus', n: 1, souls: 30, scales: 0 },
  { id: 'ghosts', name: 'Hunt', ask: 'Catch 25 ghosts in hunts', event: 'hunt', n: 25, souls: 40, scales: 1 },
  { id: 'loot', name: 'Magpie', ask: 'It finds 3 treasures', event: 'treasure', n: 3, souls: 40, scales: 1 },
  { id: 'job', name: 'Work', ask: 'Put it to work: school, forge or a spar', event: 'job', n: 1, souls: 30, scales: 0 },
  { id: 'crows', name: 'Crows', ask: 'It stops 2 crows', event: 'crow', n: 2, souls: 40, scales: 1 }
];
// Flight school: how long, and what each hour brings (growth and bond).
export const SCHOOLS = [
  { id: 'laps', name: 'Laps', hours: 1 },
  { id: 'circuits', name: 'Circuits', hours: 4 },
  { id: 'marathon', name: 'Marathon', hours: 8 }
];
const SCHOOL_BY_ID = new Map(SCHOOLS.map((t) => [t.id, t]));
export const SCHOOL_XP = 6;       // an hour's growth
export const SCHOOL_BOND = 1.5;   // an hour's bond
const SCHOOL_TALES = {
  ember: ['It looped the screen until its tail smoked.', 'It flew so fast it left embers.'],
  frost: ['It carved frosty lines through the sky.', 'It came down with ice on its wings.'],
  shadow: ['It flew in figures only it could see.', 'It was hard to spot against the dark.'],
  storm: ['It flew through its own thunder.', 'It came down crackling.']
};
// The armory it forges, a piece at a time: levels, what each gives, and what a
// level costs (souls, and hours at the anvil).
export const PIECES = [
  { id: 'barding', name: 'Barding', blurb: 'Training and sparring cost it less energy.', per: 0.1, effect: (l) => '-' + 10 * l + '% energy' },
  { id: 'claws', name: 'Claw caps', blurb: 'Sparring teaches it more.', per: 0.2, effect: (l) => '+' + 20 * l + '% sparring growth' },
  { id: 'gorget', name: 'Gorget', blurb: 'Its energy comes back faster.', per: 0.1, effect: (l) => '+' + 10 * l + '% energy back' },
  { id: 'mail', name: 'Hoard mail', blurb: 'Treasure and crows pay more souls.', per: 0.15, effect: (l) => '+' + 15 * l + '% souls' }
];
const PIECE_BY_ID = new Map(PIECES.map((x) => [x.id, x]));
export const FORGE = [{ hours: 2, souls: 150 }, { hours: 4, souls: 400 }, { hours: 8, souls: 900 }];
export const PIECE_MAX = FORGE.length;
// Sparring: energy it spends a minute, growth it learns a minute, the most it
// learns in a day, and the energy under which it is too tired to go on.
export const SPAR_ENERGY_PER_MIN = 4;
export const SPAR_XP_PER_MIN = 1.5;
export const SPAR_XP_A_DAY = 60;
export const SPAR_MIN_ENERGY = 8;
const QUEST_BY_ID = new Map(QUESTS.map((q) => [q.id, q]));
export const QUEST_OFFERS = 3;
// The three offered on a day: the same for everyone that day, a different
// three tomorrow (a plain walk through the list from a day-seeded start).
export function offeredOn(day) {
  const start = ((day * 2654435761) >>> 0) % QUESTS.length;
  const step = [1, 3, 5][day % 3];
  const out = [];
  for (let i = 0; out.length < QUEST_OFFERS; i++) out.push(QUESTS[(start + i * step) % QUESTS.length].id);
  return out;
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const num = (n, d = 0) => (Number.isFinite(n) ? n : d);
const pick = (rand) => ELEMENTS[Math.floor(rand() * ELEMENTS.length) % ELEMENTS.length];

export function freshDragon(now = Date.now(), rand = Math.random, lineage = 0) {
  return {
    element: pick(rand), stage: 0, warmth: 0, xp: 0, bond: 20, energy: 100,
    train: { hunt: 0, garden: 0, tricks: 0 }, branch: null,
    lineage, scales: 0, perks: { power: 0, garden: 0, looks: 0, tricks: 0 }, heirloom: 0,
    petAt: 0, caredAt: now, at: now,
    // A job it is at ({ kind: 'school' | 'forge', id, at, until }), what it came home with, not yet seen,
    // whether it is sparring (when it last learned), and its armory's levels.
    job: null, report: null, spar: null, armory: { barding: 0, claws: 0, gorget: 0, mail: 0 },
    // Its hoard: treasures caught, ever; relics by level; when it last found one.
    hoard: { treasures: 0, relics: {}, foundAt: 0, lastRelic: null },
    // Crows: when the last came, and how many it has stopped, ever.
    guard: { crowAt: 0, stopped: 0 },
    // When its breath burst was last spent (it charges from then).
    burstAt: now,
    // What it has had today (a UTC day): growth from meals, snails, warmth from rubbing.
    today: { day: Math.floor(now / DAY), ate: 0, snails: 0, warmth: 0, petted: 0, treasures: 0, crows: 0, sparred: 0 },
    // Today's quest: which was taken (null if none yet), how far along, and whether it was paid.
    quest: { day: Math.floor(now / DAY), taken: null, n: 0, paid: false, done: 0 }
  };
}

// A saved dragon, made sane.
export function cleanDragon(raw, now = Date.now()) {
  const d = raw && typeof raw === 'object' ? raw : null;
  if (!d) return null;
  const out = freshDragon(now, () => 0, Math.floor(clamp(num(d.lineage), 0, 99)));
  out.element = ELEMENTS.includes(d.element) ? d.element : 'shadow';
  out.stage = Math.floor(clamp(num(d.stage), 0, STAGES.length - 1));
  out.warmth = clamp(num(d.warmth), 0, 100);
  out.xp = clamp(num(d.xp), 0, 1e9);
  out.bond = clamp(num(d.bond, 20), 0, 100);
  out.energy = clamp(num(d.energy, 100), 0, 100);
  for (const k of Object.keys(out.train)) out.train[k] = Math.floor(clamp(num(d.train && d.train[k]), 0, 1e6));
  out.branch = Object.values(BRANCHES).includes(d.branch) ? d.branch : null;
  out.scales = Math.floor(clamp(num(d.scales), 0, 1e9));
  out.heirloom = Math.floor(clamp(num(d.heirloom), 0, HEIRLOOM_COSTS.length));
  for (const p of PERKS) out.perks[p.id] = Math.floor(clamp(num(d.perks && d.perks[p.id]), 0, p.costs.length));
  const h = d.hoard && typeof d.hoard === 'object' ? d.hoard : {};
  out.hoard = {
    treasures: Math.floor(clamp(num(h.treasures), 0, 1e7)),
    relics: Object.fromEntries(RELICS.map((r) => [r.id, Math.floor(clamp(num(h.relics && h.relics[r.id]), 0, r.max))]).filter(([, l]) => l > 0)),
    foundAt: clamp(num(h.foundAt), 0, now),
    lastRelic: RELICS.some((r) => r.id === h.lastRelic) ? h.lastRelic : null
  };
  const g = d.guard && typeof d.guard === 'object' ? d.guard : {};
  out.guard = { crowAt: clamp(num(g.crowAt), 0, now), stopped: Math.floor(clamp(num(g.stopped), 0, 1e7)) };
  out.burstAt = clamp(num(d.burstAt, now), 0, now);
  out.petAt = clamp(num(d.petAt), 0, now);
  out.caredAt = clamp(num(d.caredAt, now), 0, now);
  out.at = clamp(num(d.at, now), 0, now);
  const t = d.today && typeof d.today === 'object' ? d.today : {};
  if (num(t.day, -1) === Math.floor(now / DAY)) {
    out.today = { day: t.day, ate: clamp(num(t.ate), 0, 1e6), snails: Math.floor(clamp(num(t.snails), 0, 99)), warmth: clamp(num(t.warmth), 0, 100), petted: clamp(num(t.petted), 0, 1e6), treasures: Math.floor(clamp(num(t.treasures), 0, 99)), crows: Math.floor(clamp(num(t.crows), 0, 99)), sparred: clamp(num(t.sparred), 0, 1e4) };
  }
  // (An expedition from an older save is dropped: the dragon is home.)
  const jb = d.job && typeof d.job === 'object' ? d.job : null;
  if (jb && out.stage >= 1 && ((jb.kind === 'school' && SCHOOL_BY_ID.has(jb.id)) || (jb.kind === 'forge' && PIECE_BY_ID.has(jb.id) && out.stage >= 2))) {
    const at = clamp(num(jb.at), 0, now);
    out.job = { kind: jb.kind, id: jb.id, at, until: clamp(num(jb.until, at), at, at + 9 * HOUR) };
  }
  const rp = d.report && typeof d.report === 'object' ? d.report : null;
  if (rp && (rp.kind === 'school' || rp.kind === 'forge')) {
    out.report = { kind: rp.kind, id: typeof rp.id === 'string' ? rp.id.slice(0, 20) : '', grew: Math.floor(clamp(num(rp.grew), 0, 1e6)),
      bond: Math.floor(clamp(num(rp.bond), 0, 100)), level: Math.floor(clamp(num(rp.level), 0, PIECE_MAX)), tale: typeof rp.tale === 'string' ? rp.tale.slice(0, 120) : '' };
  }
  const sp = d.spar && typeof d.spar === 'object' ? d.spar : null;
  if (sp && out.stage >= 1 && !out.job) out.spar = { at: clamp(num(sp.at, now), 0, now) };
  for (const piece of PIECES) out.armory[piece.id] = Math.floor(clamp(num(d.armory && d.armory[piece.id]), 0, PIECE_MAX));
  const q = d.quest && typeof d.quest === 'object' ? d.quest : {};
  out.quest.done = Math.floor(clamp(num(q.done), 0, 1e7));
  if (num(q.day, -1) === Math.floor(now / DAY)) {
    const def = QUEST_BY_ID.get(q.taken);
    out.quest = { day: q.day, taken: def && offeredOn(q.day).includes(def.id) ? def.id : null, n: def ? Math.floor(clamp(num(q.n), 0, def.n)) : 0, paid: !!(def && q.paid), done: out.quest.done };
  }
  return out;
}

// What it most needs to grow, against its lineage and perks.
const growth = (d) => (1 + 0.2 * d.lineage) * (1 + 0.15 * d.perks.power) * (0.8 + d.bond / 250) * (1 + 0.05 * relicLevel(d, 'pearl')) *
  (1 + HEIRLOOM_GROWTH * (d.heirloom || 0));

// Heirlooms: souls spent on its line, kept through every ascension. Each level
// it grows 3% faster, and an ascended egg keeps a fifth of its relics' levels
// (all of them at the fifth heirloom).
export const HEIRLOOM_COSTS = [6000, 15000, 30000, 50000, 80000];
export const HEIRLOOM_GROWTH = 0.03;
export function buyHeirloom(d) {
  const lvl = d.heirloom || 0;
  if (lvl >= HEIRLOOM_COSTS.length) return { ok: false, error: 'Its line holds every heirloom.' };
  d.heirloom = lvl + 1;
  return { ok: true, heirloom: d.heirloom };
}
const topStage = (d) => (d.lineage >= 2 ? 5 : 4);

// Time passing: the egg warms, energy returns, bond fades if it is neglected.
export function age(d, now = Date.now(), warmer = 0) {
  const hours = Math.max(0, (now - d.at) / HOUR);
  if (d.stage === 0) d.warmth = clamp(d.warmth + hours * (WARM_PER_HOUR + Math.max(0, warmer)), 0, 100);
  d.energy = clamp(d.energy + hours * ENERGY_PER_HOUR * (1 + armor(d, 'gorget')), 0, 100);
  // Fading starts a day after it was last cared for: of the time since the
  // last count, only the part past that day counts.
  const lonely = Math.max(0, now - Math.max(d.at, d.caredAt + DAY));
  d.bond = clamp(d.bond - lonely / DAY * BOND_DECAY_PER_DAY, 0, 100);
  d.at = now;
  return hatchIfReady(d);
}

function hatchIfReady(d) {
  if (d.stage === 0 && d.warmth >= 100) {
    d.stage = 1;
    return { hatched: true };
  }
  return {};
}

// Experience gained: it may grow a stage (or several), and at the wyvern its
// training decides what it becomes.
export function gain(d, xp) {
  if (d.stage === 0 || !(xp > 0)) return { gained: 0, grew: [] };
  const got = Math.round(xp * growth(d));
  d.xp += got;
  const grew = [];
  while (d.stage < topStage(d) && d.xp >= XP_AT[d.stage + 1]) {
    d.stage += 1;
    grew.push(STAGES[d.stage]);
    if (d.stage === 3 && !d.branch) d.branch = branchOf(d);
  }
  return { gained: got, grew };
}

export function branchOf(d) {
  const order = ['hunt', 'garden', 'tricks'];
  const best = order.reduce((a, b) => (d.train[b] > d.train[a] ? b : a), order[0]);
  // Untrained, the element leans it one way.
  if (!d.train[best]) return { ember: 'hunter', frost: 'guardian', shadow: 'trickster', storm: 'hunter' }[d.element];
  return BRANCHES[best];
}

// Today's tally, started afresh on a new day.
const todayOf = (d, now) => {
  const day = Math.floor(now / DAY);
  if (!d.today || d.today.day !== day) d.today = { day, ate: 0, snails: 0, warmth: 0, petted: 0, treasures: 0, crows: 0, sparred: 0 };
  return d.today;
};
// What a piece of its armory gives: its level times what a level is worth.
export const armoryLevel = (d, id) => (d && d.armory && d.armory[id]) || 0;
const armor = (d, id) => armoryLevel(d, id) * PIECE_BY_ID.get(id).per;
// What training costs it (the barding saves energy).
export const trainCost = (d) => Math.max(5, Math.round(TRAIN_COST * (1 - armor(d, 'barding'))));
// Its job, if it has one that is not over yet.
export const working = (d, now = Date.now()) => !!(d && d.job && now < d.job.until);
const BUSY = 'It is busy: let it finish, or call it off.';

export function startSchool(d, id, now = Date.now()) {
  const t = SCHOOL_BY_ID.get(id);
  if (!t) return { ok: false, error: 'Flight school is: ' + SCHOOLS.map((x) => x.id + ' (' + x.hours + 'h)').join(', ') + '.' };
  if (d.stage < 1) return { ok: false, error: 'An egg cannot fly yet.' };
  if (d.job) return { ok: false, error: d.job.until > now ? BUSY : 'It is done: let it tell you first.' };
  d.spar = null;
  d.job = { kind: 'school', id, at: now, until: now + t.hours * HOUR };
  d.report = null;
  care(d, now, 2);
  note(d, 'job', 1, now);
  return { ok: true, school: id, hours: t.hours, until: d.job.until };
}
// What forging a piece's next level takes, or null if it is as good as it gets.
export function forgeCost(d, id) {
  const lvl = armoryLevel(d, id);
  return PIECE_BY_ID.has(id) && lvl < PIECE_MAX ? FORGE[lvl] : null;
}
// Start a forging. The caller takes the souls (`souls`) from the garden, having checked it has them.
export function startForge(d, id, now = Date.now()) {
  if (!PIECE_BY_ID.has(id)) return { ok: false, error: 'The armory has: ' + PIECES.map((x) => x.id).join(', ') + '.' };
  if (d.stage < 2) return { ok: false, error: 'Only a drake or older can swing a hammer.' };
  if (d.job) return { ok: false, error: d.job.until > now ? BUSY : 'It is done: let it tell you first.' };
  const cost = forgeCost(d, id);
  if (!cost) return { ok: false, error: PIECE_BY_ID.get(id).name + ' cannot be made any better.' };
  d.spar = null;
  d.job = { kind: 'forge', id, at: now, until: now + cost.hours * HOUR };
  d.report = null;
  care(d, now, 2);
  note(d, 'job', 1, now);
  return { ok: true, forge: id, hours: cost.hours, souls: cost.souls, until: d.job.until };
}
// Called off early: nothing comes of it (a forging's souls are lost).
export function cancelJob(d) {
  if (!d.job) return { ok: false, error: 'It has no job.' };
  d.job = null;
  return { ok: true };
}
// A finished job: the growth or the new level, and a note for it to tell.
export function collectJob(d, now = Date.now(), rand = Math.random) {
  if (!d.job || d.job.until > now) return { ok: false };
  const j = d.job;
  d.job = null;
  care(d, now, 3);
  if (j.kind === 'school') {
    const t = SCHOOL_BY_ID.get(j.id);
    const grown = gain(d, t.hours * SCHOOL_XP);
    const bond = Math.round(t.hours * SCHOOL_BOND);
    d.bond = clamp(d.bond + bond, 0, 100);
    const tales = SCHOOL_TALES[d.element];
    d.report = { kind: 'school', id: j.id, grew: grown.gained, bond, level: 0, tale: tales[Math.floor(rand() * tales.length) % tales.length] };
    return { ok: true, grew: grown.grew, report: d.report };
  }
  d.armory[j.id] = Math.min(PIECE_MAX, armoryLevel(d, j.id) + 1);
  d.report = { kind: 'forge', id: j.id, grew: 0, bond: 0, level: d.armory[j.id], tale: 'It finished the ' + PIECE_BY_ID.get(j.id).name.toLowerCase() + ' and hung it up, pleased.' };
  return { ok: true, grew: [], report: d.report };
}
export function seenJob(d) {
  d.report = null;
  return { ok: true };
}

// Sparring: it fights shadow ghosts until it is tired, or told to stop.
export function startSpar(d, now = Date.now()) {
  if (d.stage < 1) return { ok: false, error: 'An egg cannot spar.' };
  if (d.job) return { ok: false, error: BUSY };
  if (d.spar) return { ok: false, error: 'It is sparring already.' };
  if (d.energy < SPAR_MIN_ENERGY + SPAR_ENERGY_PER_MIN) return { ok: false, error: 'It is tired. Let it rest a while.' };
  if (todayOf(d, now).sparred >= SPAR_XP_A_DAY) return { ok: false, error: 'It has learned all it will from sparring today.' };
  d.spar = { at: now };
  care(d, now, 1);
  note(d, 'job', 1, now);
  return { ok: true, sparring: true };
}
export function stopSpar(d) {
  d.spar = null;
  return { ok: true, sparring: false };
}
// A bout goes on: the time since it last learned (at most two minutes) spends
// energy and teaches it. It stops by itself when it is tired, or has had its day's worth.
export function tickSpar(d, now = Date.now()) {
  if (!d.spar) return { ok: false, error: 'It is not sparring.' };
  const mins = clamp((now - d.spar.at) / 60000, 0, 2);
  d.spar.at = now;
  const t = todayOf(d, now);
  const cost = SPAR_ENERGY_PER_MIN * (1 - armor(d, 'barding')) * mins;
  d.energy = Math.max(0, d.energy - cost);
  const xp = Math.max(0, Math.min(SPAR_XP_A_DAY - t.sparred, SPAR_XP_PER_MIN * (1 + armor(d, 'claws')) * mins));
  t.sparred += xp;
  const got = gain(d, xp);
  let why = null;
  if (d.energy < SPAR_MIN_ENERGY) why = 'It is worn out.';
  else if (t.sparred >= SPAR_XP_A_DAY) why = 'It has learned all it will from sparring today.';
  if (why) d.spar = null;
  return { ok: true, sparring: !why, ...(why ? { stopped: why } : {}), ...got };
}

// Today's quest record, started afresh on a new day (the count of quests paid is kept).
const questOf = (d, now) => {
  const day = Math.floor(now / DAY);
  if (!d.quest || d.quest.day !== day) d.quest = { day, taken: null, n: 0, paid: false, done: (d.quest && d.quest.done) || 0 };
  return d.quest;
};
// Something happened that a quest may count (`n` of it).
function note(d, event, n, now) {
  if (d.stage === 0) return;
  const q = questOf(d, now);
  const def = q.taken && !q.paid ? QUEST_BY_ID.get(q.taken) : null;
  if (def && def.event === event) q.n = Math.min(def.n, q.n + n);
}
export function takeQuest(d, id, now = Date.now()) {
  if (d.stage === 0) return { ok: false, error: 'An egg cannot do a quest. Hatch it first.' };
  const q = questOf(d, now);
  if (q.taken) return { ok: false, error: 'It has taken a quest today already.' };
  if (!offeredOn(q.day).includes(id)) return { ok: false, error: 'That one is not offered today. Offered: ' + offeredOn(q.day).join(', ') + '.' };
  q.taken = id;
  q.n = 0;
  return { ok: true, quest: id };
}
// Pay a finished quest: scales go to the dragon now; the souls are for the caller to bank.
export function claimQuest(d, now = Date.now()) {
  const q = questOf(d, now);
  const def = q.taken ? QUEST_BY_ID.get(q.taken) : null;
  if (!def) return { ok: false, error: 'No quest taken today.' };
  if (q.paid) return { ok: false, error: 'That quest is paid already. A new one tomorrow.' };
  if (q.n < def.n) return { ok: false, error: def.ask + ': ' + q.n + ' of ' + def.n + ' so far.' };
  q.paid = true;
  q.done += 1;
  d.scales += def.scales;
  care(d, now, 3);
  return { ok: true, quest: def.id, souls: def.souls * d.stage, scales: def.scales };
}
// Growth it can still take from meals today.
export const appetiteLeft = (d, now = Date.now()) => (d.stage === 0 ? 0 : Math.max(0, APPETITE[d.stage] - todayOf(d, now).ate));

const care = (d, now, bond) => {
  d.bond = clamp(d.bond + bond, 0, 100);
  d.caredAt = now;
};

export function pet(d, now = Date.now()) {
  if (now - d.petAt < PET_GAP_MS) return { ok: false, error: 'It has had enough fuss for a moment.' };
  d.petAt = now;
  care(d, now, 2);
  if (d.stage === 0) {
    const t = todayOf(d, now);
    const w = Math.min(3, PET_WARMTH_A_DAY - t.warmth);
    t.warmth += Math.max(0, w);
    d.warmth = clamp(d.warmth + Math.max(0, w), 0, 100);
    return { ok: true, warmth: Math.round(d.warmth), ...hatchIfReady(d) };
  }
  const t = todayOf(d, now);
  const xp = Math.max(0, Math.min(2, PET_XP_A_DAY - t.petted));
  t.petted += xp;
  note(d, 'pet', 1, now);
  return { ok: true, ...gain(d, xp) };
}

// Warmth from a finished hourglass of `minutes` (an egg), or experience (a dragon).
export function focus(d, minutes, now = Date.now()) {
  const m = clamp(num(minutes), 0, 180);
  care(d, now, 1);
  if (d.stage === 0) {
    d.warmth = clamp(d.warmth + m * 0.8, 0, 100);
    return { ok: true, warmth: Math.round(d.warmth), ...hatchIfReady(d) };
  }
  note(d, 'focus', 1, now);
  return { ok: true, ...gain(d, m / 2) };
}

// Feeding souls. It eats only as much as its appetite allows today, and says
// how many souls it ate (`ate`): the caller takes those from the garden.
export function feed(d, souls, now = Date.now()) {
  if (d.stage === 0) return { ok: false, error: 'An egg does not eat. Keep it warm.' };
  const left = appetiteLeft(d, now);
  if (left <= 0) return { ok: false, error: 'It is full. It will be hungry again tomorrow.' };
  const per = MEAL_SOULS[d.stage];
  const growth = Math.min(left, Math.floor(num(souls) / per));
  if (growth <= 0) return { ok: false, error: 'A ' + STAGES[d.stage] + ' needs at least ' + per + ' souls for a mouthful.' };
  todayOf(d, now).ate += growth;
  care(d, now, 1);
  note(d, 'feed', 1, now);
  return { ok: true, ate: growth * per, full: appetiteLeft(d, now) <= 0, ...gain(d, growth) };
}

// Its favourite food: a snail from the garden (the caller takes it from
// there). Worth more than a day of meals, and it loves you for it; one a day.
export const SNAIL_XP = 80;
export function snack(d, now = Date.now()) {
  if (d.stage === 0) return { ok: false, error: 'An egg does not eat. Keep it warm.' };
  const t = todayOf(d, now);
  if (t.snails >= SNAILS_A_DAY) return { ok: false, error: 'It has had its snail today. Tomorrow.' };
  t.snails += 1;
  care(d, now, 12);
  note(d, 'snail', 1, now);
  return { ok: true, ate: 'snail', ...gain(d, SNAIL_XP) };
}

// A training session; `quality` (0 to 1) is how well the drill went (the
// page's little games: target practice, a flight lesson, fetch). Ten for
// turning up, up to thirty for a perfect drill.
export function train(d, kind, now = Date.now(), quality = 0.5) {
  if (!(kind in d.train)) return { ok: false, error: 'Train it to hunt, to tend the garden, or in tricks.' };
  if (d.stage === 0) return { ok: false, error: 'It has not hatched yet.' };
  if (d.energy < trainCost(d)) return { ok: false, error: 'It is tired. Let it rest a while.' };
  if (d.job) return { ok: false, error: BUSY };
  const q = clamp(num(quality, 0.5), 0, 1);
  d.spar = null;
  d.energy -= trainCost(d);
  d.train[kind] += 1;
  care(d, now, 2 + Math.round(q * 3));
  note(d, 'train', 1, now);
  return { ok: true, trained: kind, quality: Math.round(q * 100) / 100, ...gain(d, 10 + 20 * q) };
}

// Ghosts it helped catch in a hunt.
// A hunt it shared: it eats some of the ghosts, which counts towards its
// appetite like a meal (a point of growth a ghost), but ghosts fill only half
// of it: the rest is for meals.
export const huntAppetiteLeft = (d, now = Date.now()) => Math.max(0, appetiteLeft(d, now) - APPETITE[d.stage] / 2);
export function hunted(d, caught, now = Date.now()) {
  if (d.stage === 0 || !(caught > 0)) return { gained: 0, grew: [] };
  d.caredAt = Math.max(d.caredAt, now - DAY / 2);
  const xp = Math.min(huntAppetiteLeft(d, now), Math.min(60, caught));
  todayOf(d, now).ate += xp;
  note(d, 'hunt', Math.floor(caught), now);
  return gain(d, xp);
}

// What ascending would leave behind, if it can.
export function ascendable(d) {
  if (d.stage < 4) return { ok: false, why: 'Only an elder can ascend.' };
  if (d.xp < ascendAt(d)) return { ok: false, why: 'It is a young elder: it can ascend at ' + ascendAt(d) + ' growth.' };
  if (d.bond < ASCEND_BOND) return { ok: false, why: 'Its bond must be ' + ASCEND_BOND + ' or more.' };
  return { ok: true, scales: 10 + Math.floor(d.xp / 400) + 5 * d.lineage + (d.stage === 5 ? 15 : 0) };
}

export function ascend(d, now = Date.now(), rand = Math.random) {
  const can = ascendable(d);
  if (!can.ok) return { ok: false, error: can.why };
  const next = freshDragon(now, rand, d.lineage + 1);
  // A new element, never the one it was.
  if (next.element === d.element) next.element = ELEMENTS[(ELEMENTS.indexOf(d.element) + 1) % ELEMENTS.length];
  next.scales = d.scales + can.scales;
  next.perks = { ...d.perks };
  next.bond = Math.max(30, Math.round(d.bond / 2));
  // Its heirlooms pass on, and with them part of its hoard's relics.
  next.heirloom = d.heirloom || 0;
  const kept = Object.fromEntries(RELICS.map((r) => [r.id, Math.floor((relicLevel(d, r.id) * next.heirloom) / HEIRLOOM_COSTS.length)]).filter(([, l]) => l > 0));
  next.hoard.relics = kept;
  Object.assign(d, next);
  return { ok: true, scales: can.scales, lineage: d.lineage, element: d.element };
}

export function buyPerk(d, id) {
  const p = PERK_BY_ID.get(id);
  if (!p) return { ok: false, error: 'No such perk. There are: ' + PERKS.map((x) => x.id).join(', ') + '.' };
  const lvl = d.perks[id];
  if (lvl >= p.costs.length) return { ok: false, error: p.name + ' can go no further.' };
  const price = p.costs[lvl];
  if (d.scales < price) return { ok: false, error: 'Not enough scales: ' + p.name + ' costs ' + price + '.' };
  d.scales -= price;
  d.perks[id] = lvl + 1;
  return { ok: true, perk: id, name: p.name, level: lvl + 1 };
}

// What it does for the rest of the game.
// How many ghosts a hunter breathes on in one hunt.
export const breaths = (d) => (d && d.branch === 'hunter' && d.stage >= 3 ? d.stage - 1 + d.perks.power : 0);
// How much faster the garden's sprouts grow, and how many more souls it gathers.
export const gardenGrowth = (d) => (d ? (d.branch === 'guardian' && d.stage >= 3 ? 0.25 * (d.stage - 2) : 0) + 0.1 * d.perks.garden : 0);
export const gardenSouls = (d) => (d ? 0.1 * d.perks.garden + 0.05 * relicLevel(d, 'coin') : 0);
// What its relics add elsewhere: to hunts' souls, spirit-lights, hourglasses.
export const huntBonus = (d) => 0.05 * relicLevel(d, 'star');
export const lightBonus = (d) => 0.02 * relicLevel(d, 'lantern');
export const sandBonus = (d) => 0.05 * relicLevel(d, 'sand');

export function bestRelic(d) {
  const owned = RELICS.filter((r) => relicLevel(d, r.id) > 0);
  if (!owned.length) return null;
  const r = owned.find((x) => x.id === d.hoard.lastRelic) || owned.reduce((a, b) => (relicLevel(d, b.id) > relicLevel(d, a.id) ? b : a));
  return { id: r.id, name: r.name, level: relicLevel(d, r.id) };
}

// A relic for it (a wraith's first defeat): one it has not filled, a level up.
export function giveRelic(d, rand = Math.random) {
  if (!d) return null;
  const open = RELICS.filter((r) => relicLevel(d, r.id) < r.max);
  if (!open.length) return null;
  const r = open[Math.floor(rand() * open.length) % open.length];
  d.hoard.relics[r.id] = relicLevel(d, r.id) + 1;
  d.hoard.lastRelic = r.id;
  return { id: r.id, name: r.name, level: d.hoard.relics[r.id] };
}

// Can it find a treasure now? (A hatched dragon, past the gap, under the day's count.)
export function treasureReady(d, now = Date.now()) {
  if (!d || d.stage === 0) return { ok: false, why: 'An egg finds nothing.' };
  if (todayOf(d, now).treasures >= TREASURES_A_DAY) return { ok: false, why: 'It has found all it will today.' };
  const wait = d.hoard.foundAt + TREASURE_GAP_MS - now;
  if (wait > 0) return { ok: false, why: 'Nothing shiny yet.', wait };
  return { ok: true };
}

// How full its burst is (0 to 1), and whether it can be spent.
export const burstCharge = (d, now = Date.now()) => (!d || d.stage < 2 ? 0 : clamp((now - d.burstAt) / BURST_MS, 0, 1));
export function burst(d, now = Date.now()) {
  if (!d || d.stage < 2) return { ok: false, error: 'Only a drake or older has the breath for it.' };
  if (burstCharge(d, now) < 1) return { ok: false, error: 'Its breath is still building.' };
  d.burstAt = now;
  return { ok: true, element: d.element };
}

// Can a crow come now? (A hatched dragon to guard, past the gap, under the day's count.)
export function crowReady(d, now = Date.now()) {
  if (!d || d.stage === 0) return { ok: false, why: 'Nothing guards the garden yet.' };
  if (todayOf(d, now).crows >= CROWS_A_DAY) return { ok: false, why: 'No more crows today.' };
  if (d.guard.crowAt + CROW_GAP_MS > now) return { ok: false, why: 'No crow about.' };
  return { ok: true };
}
// How likely it is to go after a crow by itself: a guardian nearly always,
// others more as they grow.
export const watchfulness = (d) => (!d || d.stage === 0 ? 0 : d.branch === 'guardian' ? 0.9 : Math.min(0.75, 0.35 + 0.1 * d.stage));

// A crow came: `stopped` (the dragon got it: souls, which the caller banks;
// guarding earns for the garden, it does not grow the dragon) or not (it got through: the caller takes a ghost).
export function crow(d, stopped, now = Date.now()) {
  const ready = crowReady(d, now);
  if (!ready.ok) return { ok: false, error: ready.why };
  todayOf(d, now).crows += 1;
  d.guard.crowAt = now;
  if (!stopped) return { ok: true, stopped: false };
  d.guard.stopped += 1;
  care(d, now, 1);
  note(d, 'crow', 1, now);
  return { ok: true, stopped: true, souls: Math.round(CROW_SOULS * d.stage * (1 + armor(d, 'mail'))) };
}

// It caught a treasure and brought it home: souls for the garden (the caller
// banks them), and now and then a relic.
export function treasure(d, now = Date.now(), rand = Math.random) {
  const ready = treasureReady(d, now);
  if (!ready.ok) return { ok: false, error: ready.why };
  todayOf(d, now).treasures += 1;
  d.hoard.treasures += 1;
  d.hoard.foundAt = now;
  care(d, now, 1);
  note(d, 'treasure', 1, now);
  const souls = Math.round(TREASURE_SOULS * d.stage * (1 + armor(d, 'mail')));
  const open = RELICS.filter((r) => relicLevel(d, r.id) < r.max);
  if (open.length && rand() < RELIC_CHANCE) {
    const r = open[Math.floor(rand() * open.length) % open.length];
    d.hoard.relics[r.id] = relicLevel(d, r.id) + 1;
    d.hoard.lastRelic = r.id;
    return { ok: true, souls, relic: { id: r.id, name: r.name, level: d.hoard.relics[r.id] } };
  }
  return { ok: true, souls };
}
// Souls a trickster earns when it plays (is petted).
export const playSouls = (d) => (d && d.branch === 'trickster' && d.stage >= 3 ? 2 * (d.stage - 1) : 0);

// Today's quests: the three offered, the one taken and how far along it is.
function questView(d, now) {
  if (d.stage === 0) return null;
  const q = questOf(d, now);
  const row = (def) => ({ id: def.id, name: def.name, ask: def.ask, n: def.n, souls: def.souls * d.stage, scales: def.scales });
  const taken = q.taken ? QUEST_BY_ID.get(q.taken) : null;
  return {
    offered: offeredOn(q.day).map((id) => row(QUEST_BY_ID.get(id))),
    taken: taken ? { ...row(taken), have: q.n, ready: !q.paid && q.n >= taken.n, paid: q.paid } : null,
    done: q.done
  };
}

// What the page and Speak are shown.
export function viewDragon(d, now = Date.now()) {
  if (!d) return null;
  const next = d.stage >= 1 && d.stage < topStage(d) ? XP_AT[d.stage + 1] : null;
  const can = ascendable(d);
  return {
    element: d.element, stage: STAGES[d.stage], stageIndex: d.stage, warmth: Math.round(d.warmth),
    xp: Math.round(d.xp), nextAt: next, bond: Math.round(d.bond), energy: Math.round(d.energy),
    train: { ...d.train }, branch: d.branch, lineage: d.lineage, scales: d.scales,
    canTrain: d.stage > 0 && !d.job && d.energy >= trainCost(d),
    // Today: growth it can still take from meals, souls per mouthful, a snail still to come.
    appetite: d.stage ? { left: appetiteLeft(d, now), of: APPETITE[d.stage], souls: MEAL_SOULS[d.stage] } : null,
    snailToday: d.stage > 0 && todayOf(d, now).snails < SNAILS_A_DAY,
    ascend: can.ok ? { scales: can.scales } : { why: can.why },
    perks: PERKS.map((p) => ({ id: p.id, name: p.name, blurb: p.blurb, level: d.perks[p.id], max: p.costs.length,
      cost: d.perks[p.id] < p.costs.length ? p.costs[d.perks[p.id]] : null, now: p.effect(d.perks[p.id]) })),
    quest: questView(d, now),
    // Its job (until when), flight school and the forge it can start, its armory, whether it is sparring, what it came home with.
    job: d.job ? { kind: d.job.kind, id: d.job.id, name: d.job.kind === 'school' ? SCHOOL_BY_ID.get(d.job.id).name : PIECE_BY_ID.get(d.job.id).name, until: d.job.until, done: d.job.until <= now } : null,
    schools: SCHOOLS.map((t) => ({ id: t.id, name: t.name, hours: t.hours, grows: t.hours * SCHOOL_XP, bond: Math.round(t.hours * SCHOOL_BOND) })),
    armory: d.stage >= 2 ? PIECES.map((x) => {
      const lvl = armoryLevel(d, x.id);
      const next = forgeCost(d, x.id);
      return { id: x.id, name: x.name, blurb: x.blurb, level: lvl, max: PIECE_MAX, now: x.effect(lvl), next: next ? { hours: next.hours, souls: next.souls } : null };
    }) : [],
    sparring: !!d.spar, sparLeft: Math.max(0, Math.round(SPAR_XP_A_DAY - todayOf(d, now).sparred)),
    report: d.report ? { ...d.report, name: d.report.kind === 'school' ? SCHOOL_BY_ID.has(d.report.id) ? SCHOOL_BY_ID.get(d.report.id).name : 'Flight school' : PIECE_BY_ID.has(d.report.id) ? PIECE_BY_ID.get(d.report.id).name : 'Forge' } : null,
    breaths: breaths(d), aura: d.perks.looks,
    heirloom: { level: d.heirloom || 0, max: HEIRLOOM_COSTS.length, cost: (d.heirloom || 0) < HEIRLOOM_COSTS.length ? HEIRLOOM_COSTS[d.heirloom || 0] : null },
    hoard: { treasures: d.hoard.treasures, findable: treasureReady(d, now).ok,
      // What it shows off, woken on its hoard: the relic it found last, or its best.
      best: bestRelic(d),
      // When the next can be found, and how many more today.
      findAt: d.hoard.foundAt + TREASURE_GAP_MS, left: Math.max(0, TREASURES_A_DAY - todayOf(d, now).treasures),
      // Crows: when the next may come, how many more today, how watchful it is, how many it has stopped.
      burst: Math.round(burstCharge(d, now) * 100), burstAt: d.burstAt + BURST_MS,
      crowAt: d.guard.crowAt + CROW_GAP_MS, crowsLeft: Math.max(0, CROWS_A_DAY - todayOf(d, now).crows), watch: watchfulness(d), stopped: d.guard.stopped,
      relics: RELICS.map((r) => ({ id: r.id, name: r.name, blurb: r.blurb, level: relicLevel(d, r.id), max: r.max })) }
  };
}
