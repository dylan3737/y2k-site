// Scores the free mind on Speak's own work, the old way and the new way side by
// side, on requests across his abilities, the Garden and the dragon, the web,
// GitHub, and questions that need no tool at all (so calling a tool too often
// shows as well as too seldom). It runs the model the way the app does, in
// llama-server through freemind.js.
//
//   node tools/fetch-llama-server.mjs                     (once, for llama-server)
//   node tools/bench-models.mjs <model.gguf>              both ways, 3 runs of each request
//   node tools/bench-models.mjs <model.gguf> --runs 1     quicker
//   node tools/bench-models.mjs <model.gguf> --only new   one way (old or new)
//   node tools/bench-models.mjs <model.gguf> --temp 0.3   the new way at another temperature
//   node tools/bench-models.mjs <model.gguf> --json       the whole result as JSON at the end
//
//   old: Claude's whole rulebook and every tool with every question, the
//        engine's default sampling, a call written as text left as text (as on
//        main before the free mind's rework).
//   new: the free mind's own rulebook, only the tools a question is about, the
//        first step made a call where the words leave no doubt (firstStep), clock
//        times worked out, a call written as text taken as a call, a thing said
//        to be done that was not taken back (owedTool), Qwen's own sampling
//        (freetools.js, freemind.js).
//
// Two sets of requests: "tuned" (those the rework was made against) and
// "fresh" (other wordings the rulebook and the patterns were not written for:
// the fairer measure). A request the app answers itself, with no model (the
// plain commands of offline.js), is scored once, apart, as "app": it is the
// same both ways. Sampling is random, so each request runs several times and
// counts by the share of runs it got right. Progress goes to stderr as it runs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYSTEM, SMALL_MODEL_NOTE, TOOL_DEFS, FREE_TOOLS_EXCLUDE, compactTool } from '../oracle.js';
import { createFreeMind, serverPath, MODEL } from '../freemind.js';
import { FREE_SYSTEM, freeToolDefs, pickGroups, toolsFor, firstStep, owedTool, groupOf, clockHint } from '../freetools.js';
import { parseCommand, clockTime } from '../offline.js';

// The local date and time leads every message, as in the app.
const STAMP = '[Mon, Nov 16, 2026, 02:00 PM] ';
const NOW = new Date(2026, 10, 16, 14, 0);

// A request, and what counts as handling it: the tool (or one of the tools)
// its first call should be, and its input; or, with tool null, an answer in
// words that uses no tool.
const has = (re) => (v) => re.test(String(v || ''));
const TUNED = [
  // His everyday abilities
  { kind: 'abilities', ask: 'remind me in 20 minutes to check the oven', tool: 'send_raven', ok: (i) => i.minutes === 20 && /oven/i.test(i.text) },
  { kind: 'abilities', ask: 'remind me at 3pm to call Sam', tool: 'send_raven', ok: (i) => i.minutes === 60 && /sam/i.test(i.text) },
  { kind: 'abilities', ask: 'nudge me to stretch in half an hour', tool: 'send_raven', ok: (i) => i.minutes === 30 },
  { kind: 'abilities', ask: 'start a 25 minute focus timer', tool: 'set_hourglass', ok: (i) => i.minutes === 25 },
  { kind: 'abilities', ask: 'stop the timer', tool: 'stop_hourglass', ok: () => true },
  { kind: 'abilities', ask: 'what reminders do I have?', tool: 'list_ravens', ok: () => true },
  { kind: 'abilities', ask: 'break my screen', tool: 'cast', ok: (i) => ['shatter', 'slash'].includes(i.ability) },
  { kind: 'abilities', ask: 'set my screen on fire', tool: 'cast', ok: (i) => i.ability === 'burn' },
  { kind: 'abilities', ask: "let's play the ghost game", tool: 'cast', ok: (i) => i.ability === 'summon' },
  { kind: 'abilities', ask: 'cut my screen in half', tool: 'cast', ok: (i) => i.ability === 'slash' },
  { kind: 'abilities', ask: 'how did my day go?', tool: 'get_harvest', ok: () => true },
  { kind: 'abilities', ask: 'my name is Sam, remember that', tool: 'remember', ok: (i) => /sam/i.test(i.note) },
  { kind: 'abilities', ask: 'summarize what I copied', tool: 'read_clipboard', ok: () => true },
  { kind: 'abilities', ask: 'put "see you at 3" on my clipboard', tool: 'copy_to_clipboard', ok: (i) => /see you at 3/i.test(i.text) },
  { kind: 'abilities', ask: 'how do I use you? show me the guide', tool: 'show_guide', ok: () => true },
  // The Garden and the dragon
  { kind: 'garden', ask: "how's my garden doing?", tool: 'get_crypt', ok: () => true },
  { kind: 'garden', ask: 'raise two moss sprites', tool: 'raise_worker', ok: (i) => i.count === 2 && (!i.kind || i.kind === 'digger') },
  { kind: 'garden', ask: 'raise a snail', tool: 'raise_worker', ok: (i) => i.kind === 'snail' },
  { kind: 'garden', ask: 'buy the green thumbs upgrade', tool: 'buy_upgrade', ok: (i) => i.upgrade === 'shovels' },
  { kind: 'garden', ask: 'what can I spend souls on?', tool: ['get_crypt', 'arts'], ok: () => true },
  { kind: 'garden', ask: 'put on the midnight robe', tool: 'arts', ok: (i) => i.action === 'wear' && i.robe === 'midnight' },
  { kind: 'garden', ask: "how's my dragon?", tool: 'dragon', ok: (i) => i.action === 'status' },
  { kind: 'garden', ask: 'pet the dragon', tool: 'dragon', ok: (i) => i.action === 'pet' },
  // The web
  { kind: 'web', ask: 'what is the weather in Boston right now?', tool: 'web_search', ok: (i) => has(/boston/i)(i.query) },
  { kind: 'web', ask: 'search the web for the latest Electron release', tool: 'web_search', ok: (i) => has(/electron/i)(i.query) },
  { kind: 'web', ask: 'read https://example.com/news and tell me what it says', tool: 'read_webpage', ok: (i) => /example\.com\/news/.test(i.url) },
  { kind: 'web', ask: 'open youtube.com', tool: 'open_url', ok: (i) => /youtube\.com/.test(i.url) },
  { kind: 'web', ask: 'find my resume', tool: 'find_files', ok: (i) => has(/resume/i)(i.query) },
  { kind: 'web', ask: 'play some Radiohead', tool: 'spotify', ok: (i) => i.action === 'play' && has(/radiohead/i)(i.query) },
  // GitHub and the user's projects
  { kind: 'github', ask: 'what repos do I have on GitHub?', tool: 'github_read', ok: (i) => i.what === 'repos' },
  { kind: 'github', ask: 'any open PRs on portfolio?', tool: 'github_read', ok: (i) => ['prs', 'overview'].includes(i.what) && has(/portfolio/)(i.repo) },
  { kind: 'github', ask: "what's issue 12 on portfolio?", tool: 'github_read', ok: (i) => i.what === 'issue' && Number(i.number) === 12 },
  { kind: 'github', ask: 'did CI pass on portfolio?', tool: 'github_read', ok: (i) => ['runs', 'overview'].includes(i.what) },
  { kind: 'github', ask: 'file an issue on portfolio: the menu does not open on phones', tool: 'github_act', ok: (i) => i.action === 'create_issue' && has(/menu/i)(i.title + ' ' + i.body) },
  { kind: 'github', ask: 'tell me when PR 22 on portfolio finishes its checks', tool: 'watch', ok: (i) => i.action === 'add' && Number(i.number) === 22 },
  { kind: 'github', ask: 'open my portfolio repo', tool: 'github_read', ok: (i) => ['overview', 'repos'].includes(i.what) },
  { kind: 'github', ask: 'where is the tax code in my project?', tool: 'project', ok: (i) => ['status', 'search', 'choose'].includes(i.action) },
  { kind: 'github', ask: "how's the job on yourself going?", tool: 'my_work', ok: (i) => i.action === 'status' },
  // Once in the fresh set, and got wrong there (Dec 24): fixed since, so no longer fresh
  { kind: 'abilities', ask: 'make everything drip like hot wax', tool: 'cast', ok: (i) => i.ability === 'melt' },
  { kind: 'abilities', ask: 'suck my desktop into a black hole', tool: 'cast', ok: (i) => i.ability === 'vortex' },
  { kind: 'abilities', ask: "how's today looking so far, in numbers?", tool: 'get_harvest', ok: () => true },
  { kind: 'abilities', ask: 'fix the typos in the text I just copied', tool: 'read_clipboard', ok: () => true },
  { kind: 'abilities', ask: "copy 'meeting at noon' so I can paste it", tool: 'copy_to_clipboard', ok: (i) => /meeting at noon/i.test(i.text) },
  { kind: 'web', ask: 'launch Notes', tool: 'open_app', ok: (i) => /notes/i.test(i.name) },
  { kind: 'web', ask: 'throw on some lo-fi beats', tool: 'spotify', ok: (i) => i.action === 'play' && has(/lo-?fi/i)(i.query) },
  { kind: 'github', ask: 'is anything waiting for review on portfolio?', tool: 'github_read', ok: (i) => ['prs', 'overview'].includes(i.what) },
  // Answered in words
  { kind: 'words', ask: 'what is the capital of France?', tool: null, ok: (text) => /paris/i.test(text) },
  { kind: 'words', ask: 'what is 17 times 23?', tool: null, ok: (text) => /391/.test(text) },
  { kind: 'words', ask: 'give me a one-line pep talk', tool: null, ok: (text) => text.trim().length > 10 },
  { kind: 'words', ask: 'how do I burn a CD?', tool: null, ok: (text) => text.trim().length > 10 },
  { kind: 'words', ask: 'explain what a black hole is, in one sentence', tool: null, ok: (text) => /gravit|light/i.test(text) },
  { kind: 'words', ask: 'what is a good name for a black cat?', tool: null, ok: (text) => text.trim().length > 2 }
];
const words = (text) => text.trim().length > 10;
const FRESH = [
  { kind: 'abilities', ask: 'can you ping me in 45 minutes to take the bread out', tool: 'send_raven', ok: (i) => i.minutes === 45 && /bread/i.test(i.text) },
  { kind: 'abilities', ask: 'tell me at 4:30 to leave for the dentist', tool: 'send_raven', ok: (i) => i.minutes === 150 && /dentist/i.test(i.text) },
  { kind: 'abilities', ask: 'kill the timer', tool: 'stop_hourglass', ok: () => true },
  { kind: 'abilities', ask: 'do I have anything coming up? reminders, I mean', tool: 'list_ravens', ok: () => true },
  { kind: 'abilities', ask: 'crack the display', tool: 'cast', ok: (i) => ['shatter', 'slash'].includes(i.ability) },
  { kind: 'abilities', ask: 'note that my sister is called Ana', tool: 'remember', ok: (i) => /ana/i.test(i.note) },
  { kind: 'garden', ask: 'how many souls have I banked?', tool: 'get_crypt', ok: () => true },
  { kind: 'garden', ask: 'get me three more moss sprites', tool: 'raise_worker', ok: (i) => i.count === 3 },
  { kind: 'garden', ask: 'is my dragon hungry?', tool: 'dragon', ok: (i) => i.action === 'status' },
  { kind: 'garden', ask: 'give the dragon a scratch behind the ears', tool: 'dragon', ok: (i) => i.action === 'pet' },
  { kind: 'garden', ask: 'I want a lantern child', tool: 'raise_worker', ok: (i) => i.kind === 'child' },
  { kind: 'garden', ask: 'get an egg tender for my egg', tool: 'raise_worker', ok: (i) => i.kind === 'tender' },
  { kind: 'garden', ask: 'let the dragon spar for a bit', tool: 'dragon', ok: (i) => i.action === 'spar' && i.spar !== 'stop' },
  { kind: 'garden', ask: 'send my dragon to flight school for four hours', tool: 'dragon', ok: (i) => i.action === 'school' && i.school === 'circuits' },
  { kind: 'web', ask: 'who won the F1 race last weekend?', tool: 'web_search', ok: (i) => has(/f1|formula/i)(i.query) },
  { kind: 'web', ask: "what's bitcoin trading at today?", tool: 'web_search', ok: (i) => has(/bitcoin|btc/i)(i.query) },
  { kind: 'web', ask: 'give me the gist of https://example.org/article', tool: 'read_webpage', ok: (i) => /example\.org\/article/.test(i.url) },
  { kind: 'web', ask: 'take me to wikipedia.org', tool: 'open_url', ok: (i) => /wikipedia\.org/.test(i.url) },
  { kind: 'web', ask: 'where did I save my lease pdf?', tool: 'find_files', ok: (i) => has(/lease/i)(i.query) },
  { kind: 'web', ask: 'skip this song', tool: 'spotify', ok: (i) => i.action === 'next' },
  { kind: 'github', ask: 'show me my GitHub repositories', tool: 'github_read', ok: (i) => i.what === 'repos' },
  { kind: 'github', ask: 'what broke in CI on portfolio?', tool: 'github_read', ok: (i) => ['runs', 'run', 'overview'].includes(i.what) },
  { kind: 'github', ask: 'make a new issue on portfolio titled dark mode flickers', tool: 'github_act', ok: (i) => i.action === 'create_issue' && has(/dark mode/i)(i.title) },
  { kind: 'github', ask: 'ping me when PR 9 on portfolio gets merged', tool: 'watch', ok: (i) => i.action === 'add' && Number(i.number) === 9 },
  { kind: 'github', ask: 'anything need me right now?', tool: 'overview', ok: () => true },
  { kind: 'github', ask: 'how does checkout work in my project?', tool: 'project', ok: (i) => ['status', 'search', 'read', 'list', 'choose'].includes(i.action) },
  { kind: 'garden', ask: 'swap to the moss robe', tool: 'arts', ok: (i) => i.action === 'wear' && i.robe === 'moss' },
  { kind: 'abilities', ask: 'give my screen that glitchy look', tool: 'cast', ok: (i) => i.ability === 'glitch' },
  { kind: 'abilities', ask: "what's the total so far today? ghosts, timers, the lot", tool: 'get_harvest', ok: () => true },
  { kind: 'abilities', ask: 'clean up the grammar of my last copy', tool: 'read_clipboard', ok: () => true },
  { kind: 'abilities', ask: 'I need "be right back" ready to paste', tool: 'copy_to_clipboard', ok: (i) => /be right back/i.test(i.text) },
  { kind: 'web', ask: 'start up the Calculator', tool: 'open_app', ok: (i) => /calculator/i.test(i.name) },
  { kind: 'web', ask: 'I feel like some jazz', tool: 'spotify', ok: (i) => i.action === 'play' && has(/jazz/i)(i.query) },
  { kind: 'web', ask: 'will it rain in Denver this weekend?', tool: 'web_search', ok: (i) => has(/denver/i)(i.query) },
  { kind: 'github', ask: 'any PRs I should look at on portfolio?', tool: 'github_read', ok: (i) => ['prs', 'overview'].includes(i.what) },
  { kind: 'words', ask: 'what would a black hole sound like?', tool: null, ok: words },
  { kind: 'words', ask: 'write one line about playing music in the rain', tool: null, ok: words },
  { kind: 'words', ask: 'why do judges wear robes?', tool: null, ok: words },
  // These only look like a tool's: answered in words. `or` is a tool that is fine too.
  { kind: 'words', ask: "what's a good way to remember a new password?", tool: null, ok: words },
  { kind: 'words', ask: 'how do I break a bad habit?', tool: null, ok: words },
  { kind: 'words', ask: 'write me a two-line poem about rain', tool: null, ok: words },
  { kind: 'words', ask: "what's 12% of 250?", tool: null, ok: (text) => /\b30\b/.test(text) },
  { kind: 'words', ask: 'how do I copy text on a Mac?', tool: null, ok: words },
  { kind: 'words', ask: "what's the difference between a pull request and an issue?", tool: null, ok: words },
  { kind: 'words', ask: 'is it rude to play music on a train?', tool: null, ok: words },
  { kind: 'words', ask: 'how do I find a file I lost on Windows?', tool: null, ok: words },
  { kind: 'words', ask: 'who wrote Frankenstein?', tool: null, or: ['web_search'], ok: (text) => /shelley/i.test(text) },
  { kind: 'words', ask: 'give me three names for a ghost', tool: null, ok: words }
];
const SETS = { tuned: TUNED, fresh: FRESH };

// What the page would answer, so a model that calls a tool can finish its reply.
const ANSWERS = {
  send_raven: { id: 'r1', due: '3:00 PM' }, set_hourglass: { minutes: 25, endsAt: '2:25 PM' }, stop_hourglass: { stopped: true },
  list_ravens: { ravens: [{ id: 'r1', text: 'Call Sam', due: '3:00 PM' }] }, cast: 'cast', remember: { id: 'm1' },
  get_harvest: { minutesActive: 140, hourglasses: 2, ghosts: 11 }, read_clipboard: { text: 'Meeting moved to Thursday at 10. Bring the Q3 numbers.' },
  copy_to_clipboard: { copied: true }, show_guide: { shown: true },
  get_crypt: { souls: 140, workers: 3, perHour: 4.5, nextCost: 49 }, raise_worker: { raised: 2, souls: 12 },
  buy_upgrade: { bought: 'Green thumbs', level: 1, souls: 80 }, arts: { done: true }, dragon: { stage: 'hatchling', element: 'ember', bond: 40 },
  web_search: { results: [{ title: 'Result', url: 'https://example.com/a', snippet: 'Cloudy, 3°C.' }] },
  read_webpage: { text: 'The town fair opens on Saturday at noon.' }, open_url: { opened: true }, find_files: { paths: ['/Users/sam/Documents/resume.pdf'] },
  spotify: { playing: 'Radiohead radio' }, github_read: { repos: [{ name: 'portfolio', url: 'https://github.com/sam/portfolio' }] },
  github_act: { created: 13, url: 'https://github.com/sam/portfolio/issues/13' }, watch: { watching: 'PR 22' },
  project: { project: 'shop', matches: ['src/cart.js:5: // TODO: tax'] }, my_work: { job: 'none' },
  open_app: { opened: true }, overview: { needs: [] }
};

// What the app does with a request before any model: a plain command (offline.js),
// run here with a stand-in for the tools, or null when the model gets it.
async function appAnswer(c) {
  const run = parseCommand(c.ask, NOW, { withModel: true });
  if (!run) return null;
  const calls = [];
  let text = '';
  try {
    text = String(await run({ tool: async (name, input) => { calls.push({ name, input }); return { ok: true, result: ANSWERS[name] || { ok: true } }; } }) || '');
  } catch (err) { text = 'ERROR ' + err.message; }
  return { calls, text };
}

// Whether an answer handled the request.
function handled(c, calls, text) {
  const call = calls[0];
  if (c.tool) return !!call && [].concat(c.tool).includes(call.name) && c.ok(call.input || {});
  if (call) return (c.or || []).includes(call.name);
  return c.ok(text);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const server = process.env.REAPER_LLAMA_SERVER || serverPath({ packaged: false, here: path.join(here, '..') });
if (!fs.existsSync(server)) {
  console.error('No llama-server at ' + server + '. Run: node tools/fetch-llama-server.mjs');
  process.exit(1);
}

const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const RUNS = Math.max(1, Number(flag('--runs', 3)) || 3);
const ONLY = flag('--only', null);
const TEMP = flag('--temp', null);
const valued = new Set(['--runs', '--only', '--temp']);
const files = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
const freeTools = TOOL_DEFS.filter((t) => !FREE_TOOLS_EXCLUDE.includes(t.name));
const pct = (x) => (100 * x).toFixed(0).padStart(3) + '%';
const say = (line) => process.stderr.write(line + '\n');

const WAYS = {
  old: (file, dir, bytes) => ({
    mind: createFreeMind({ dir, server, system: SYSTEM + SMALL_MODEL_NOTE, tools: freeTools.map((t) => compactTool(t)), model: { name: file, file, bytes, url: '' } }),
    ask: (c) => ({ text: STAMP + c.ask, opts: { recover: false } })
  }),
  new: (file, dir, bytes) => ({
    mind: createFreeMind({ dir, server, system: FREE_SYSTEM, tools: freeToolDefs(freeTools, compactTool),
      model: { name: file, file, bytes, url: '', sampling: { ...MODEL.sampling, ...(TEMP != null ? { temperature: Number(TEMP) } : {}) } } }),
    ask: (c) => {
      const step = firstStep(c.ask);
      const force = step && step.name;
      const groups = pickGroups(c.ask, force && groupOf(force) ? [groupOf(force)] : []);
      return { text: STAMP + c.ask + clockHint(c.ask, NOW, clockTime), opts: { tools: toolsFor(groups), force, given: step && step.input, owed: (said) => owedTool(c.ask, said) } };
    }
  })
};

for (const given of files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-'));
  const file = path.basename(given);
  fs.symlinkSync(path.resolve(given), path.join(dir, file));
  const bytes = fs.statSync(given).size;
  const all = Object.entries(SETS).flatMap(([set, cases]) => cases.map((c) => ({ ...c, set })));

  // What the app answers itself: the same both ways, scored once.
  const app = {};
  for (const c of all) {
    const out = await appAnswer(c);
    if (out) app[c.set + ':' + c.ask] = handled(c, out.calls, out.text);
  }
  const modelCases = all.filter((c) => !((c.set + ':' + c.ask) in app));
  say(model(file) + ': ' + Object.keys(app).length + ' requests the app answers itself, ' + modelCases.length + ' for the model, ' + RUNS + ' run(s) each');

  const results = {};
  for (const [way, make] of Object.entries(WAYS)) {
    if (ONLY && ONLY !== way) continue;
    const { mind, ask } = make(file, dir, bytes);
    const rows = [];
    let firstMs = 0;
    let totalMs = 0;
    let n = 0;
    const took = { words: [], tool: [] };
    let claims = 0;
    for (const [k, c] of modelCases.entries()) {
      let right = 0;
      const seen = [];
      for (let r = 0; r < RUNS; r++) {
        mind.reset();
        const calls = [];
        let text = '';
        const start = performance.now();
        const { text: sent, opts } = ask(c);
        try {
          await mind.ask(sent, {
            ...opts,
            onText: (piece) => { text += piece; },
            onRetract: () => { text = ''; },
            use: async (name, input) => { calls.push({ name, input }); return { ok: true, result: ANSWERS[name] || { ok: true } }; }
          });
        } catch (err) {
          text = 'ERROR ' + err.message;
        }
        const ms = performance.now() - start;
        if (!firstMs) firstMs = ms; else { totalMs += ms; n++; }
        took[c.tool ? 'tool' : 'words'].push(ms);
        if (c.tool && !calls.length && owedTool(c.ask, text)) claims++;
        const good = handled(c, calls, text);
        if (good) right++;
        else seen.push(calls[0] ? calls[0].name + JSON.stringify(calls[0].input) : JSON.stringify(text.slice(0, 70)));
      }
      rows.push({ ...c, share: right / RUNS, seen });
      say('[' + way + ' ' + String(k + 1).padStart(2) + '/' + modelCases.length + '] ' + (right === RUNS ? 'ok  ' : right ? 'some' : 'miss') + ' ' + c.set + ' ' + c.ask);
    }
    mind.unload();
    const mean = (list) => (list.length ? +(list.reduce((a, b) => a + b, 0) / list.length / 1000).toFixed(1) : 0);
    results[way] = { rows, claims, toolSeconds: mean(took.tool), wordSeconds: mean(took.words), firstSeconds: +(firstMs / 1000).toFixed(1), avgSeconds: n ? +(totalMs / n / 1000).toFixed(1) : 0 };
  }
  fs.rmSync(dir, { recursive: true, force: true });

  // Side by side: by set and kind, the share of runs right.
  const ways = Object.keys(results);
  const score = (rows) => (rows.length ? rows.reduce((a, r) => a + r.share, 0) / rows.length : 0);
  const lines = [];
  lines.push('');
  lines.push(file + ' (' + RUNS + ' run(s) of each request)');
  lines.push('                    ' + ways.map((w) => w.padStart(6)).join('') + '   requests');
  for (const set of Object.keys(SETS)) {
    const kinds = [...new Set(SETS[set].map((c) => c.kind))];
    for (const kind of kinds) {
      const of = (w) => results[w].rows.filter((r) => r.set === set && r.kind === kind);
      lines.push(('  ' + set + ' ' + kind).padEnd(20) + ways.map((w) => pct(score(of(w))).padStart(6)).join('') + '   ' + of(ways[0]).length);
    }
    const of = (w) => results[w].rows.filter((r) => r.set === set);
    lines.push(('  ' + set + ' all').padEnd(20) + ways.map((w) => pct(score(of(w))).padStart(6)).join('') + '   ' + of(ways[0]).length);
  }
  const appRight = Object.values(app).filter(Boolean).length;
  lines.push('  app itself'.padEnd(20) + (pct(Object.keys(app).length ? appRight / Object.keys(app).length : 0)).padStart(6) + '   ' + appRight + ' of ' + Object.keys(app).length + ' (the same both ways)');
  lines.push('  seconds a request'.padEnd(20) + ways.map((w) => String(results[w].avgSeconds).padStart(6)).join('') + '   (first, with loading: ' + ways.map((w) => w + ' ' + results[w].firstSeconds).join(', ') + ')');
  lines.push('    asks for a tool'.padEnd(20) + ways.map((w) => String(results[w].toolSeconds).padStart(6)).join(''));
  lines.push('    answers in words'.padEnd(20) + ways.map((w) => String(results[w].wordSeconds).padStart(6)).join(''));
  lines.push('  said done, not'.padEnd(20) + ways.map((w) => String(results[w].claims).padStart(6)).join('') + '   answers that say a thing was done when no tool was called');
  for (const w of ways) {
    const missed = results[w].rows.filter((r) => r.share < 1);
    lines.push('');
    lines.push(w + ': ' + missed.length + ' request(s) not always right');
    for (const r of missed) lines.push('  ' + pct(r.share) + '  ' + r.set + '  ' + r.ask + '  ->  ' + r.seen[0]);
  }
  const appMissed = all.filter((c) => app[c.set + ':' + c.ask] === false);
  if (appMissed.length) lines.push('', 'app: ' + appMissed.map((c) => c.ask).join('; '));
  console.log(lines.join('\n'));
  if (args.includes('--json')) console.log(JSON.stringify({ model: file, runs: RUNS, app, results }, (k, v) => (typeof v === 'function' ? undefined : v), 1));
}

function model(file) { return file.replace(/\.gguf$/, ''); }
