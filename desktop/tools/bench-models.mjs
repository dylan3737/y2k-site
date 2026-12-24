// Scores local models on Speak's own work: the rulebook and tools the app
// sends the free mind, and requests a user would make, across his abilities,
// the web and GitHub. It runs each model the way the app does, in llama-server
// through freemind.js, with each question given only the tools it is about
// (freetools.js):
//   node tools/fetch-llama-server.mjs                       (once, for llama-server)
//   node tools/bench-models.mjs <model.gguf> [more.gguf ...]
//   node tools/bench-models.mjs --all-tools <model.gguf>    the old way: Claude's
//                                                            rulebook and every tool
// For each model it prints how many requests it handled right, by kind, and the
// average time to a finished answer (the first includes loading the model).
// `forModel` counts only the requests the app gives the model: clear commands
// never reach it, because the plain-command parser does them (see quick() in
// oracle.js).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYSTEM, SMALL_MODEL_NOTE, TOOL_DEFS, FREE_TOOLS_EXCLUDE, compactTool } from '../oracle.js';
import { createFreeMind, serverPath, MODEL } from '../freemind.js';
import { FREE_SYSTEM, freeToolDefs, pickGroups, toolsFor } from '../freetools.js';
import { parseCommand } from '../offline.js';

// The local date and time leads every message, as in the app.
const STAMP = '[Mon, Nov 16, 2026, 02:00 PM] ';

// A request, and what counts as handling it: the tool (or one of the tools)
// its first call should be, and its input; or, with tool null, an answer in
// words that uses no tool.
const has = (re) => (v) => re.test(String(v || ''));
const CASES = [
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
  // Answered in words
  { kind: 'words', ask: 'what is the capital of France?', tool: null, ok: (text) => /paris/i.test(text) },
  { kind: 'words', ask: 'what is 17 times 23?', tool: null, ok: (text) => /391/.test(text) },
  { kind: 'words', ask: 'give me a one-line pep talk', tool: null, ok: (text) => text.trim().length > 10 },
  { kind: 'words', ask: 'how do I burn a CD?', tool: null, ok: (text) => text.trim().length > 10 },
  { kind: 'words', ask: 'explain what a black hole is, in one sentence', tool: null, ok: (text) => /gravit|light/i.test(text) },
  { kind: 'words', ask: 'what is a good name for a black cat?', tool: null, ok: (text) => text.trim().length > 2 }
];
const reachesModel = (c) => !parseCommand(c.ask, new Date(), { withModel: true });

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
  project: { project: 'shop', matches: ['src/cart.js:5: // TODO: tax'] }, my_work: { job: 'none' }
};

const here = path.dirname(fileURLToPath(import.meta.url));
const server = process.env.REAPER_LLAMA_SERVER || serverPath({ packaged: false, here: path.join(here, '..') });
if (!fs.existsSync(server)) {
  console.error('No llama-server at ' + server + '. Run: node tools/fetch-llama-server.mjs');
  process.exit(1);
}

const args = process.argv.slice(2);
const allTools = args.includes('--all-tools');
const freeTools = TOOL_DEFS.filter((t) => !FREE_TOOLS_EXCLUDE.includes(t.name));

for (const given of args.filter((a) => !a.startsWith('--'))) {
  // A models folder holding just this file, as the app's would.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-'));
  const file = path.basename(given);
  fs.symlinkSync(path.resolve(given), path.join(dir, file));
  const mind = createFreeMind({
    dir, server,
    system: allTools ? SYSTEM + SMALL_MODEL_NOTE : FREE_SYSTEM,
    tools: allTools ? freeTools.map((t) => compactTool(t)) : freeToolDefs(freeTools, compactTool),
    // The app's own model gets its own sampling; any other, the same, to compare like with like.
    model: { name: file, file, bytes: fs.statSync(given).size, url: '', sampling: MODEL.sampling }
  });
  let right = 0;
  let modelRight = 0;
  let totalMs = 0;
  let firstMs = 0;
  const byKind = {};
  const misses = [];
  for (const c of CASES) {
    // Each request starts a new conversation.
    mind.reset();
    const calls = [];
    const start = performance.now();
    let text = '';
    try {
      await mind.ask(STAMP + c.ask, {
        tools: allTools ? undefined : toolsFor(pickGroups(c.ask)),
        onText: (piece) => { text += piece; },
        use: async (name, input) => {
          calls.push({ name, input });
          return { ok: true, result: ANSWERS[name] || { ok: true } };
        }
      });
    } catch (err) {
      text = 'ERROR ' + err.message;
    }
    const ms = performance.now() - start;
    if (!firstMs) firstMs = ms;
    else totalMs += ms;
    const call = calls[0];
    const wanted = [].concat(c.tool);
    const good = c.tool ? !!call && wanted.includes(call.name) && c.ok(call.input) : !calls.length && c.ok(text);
    const tally = byKind[c.kind] || (byKind[c.kind] = { right: 0, of: 0 });
    tally.of += 1;
    if (good) tally.right += 1;
    if (good && reachesModel(c)) modelRight += 1;
    if (good) right += 1;
    else misses.push(c.ask + ' -> ' + (call ? call.name + JSON.stringify(call.input) : JSON.stringify(text.slice(0, 80))));
  }
  mind.unload();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(JSON.stringify({
    model: file, way: allTools ? 'all tools' : 'tools by question', right: right + '/' + CASES.length,
    forModel: modelRight + '/' + CASES.filter(reachesModel).length,
    byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, v.right + '/' + v.of])),
    firstSeconds: +(firstMs / 1000).toFixed(1),
    avgSeconds: +(totalMs / (CASES.length - 1) / 1000).toFixed(1),
    misses
  }, null, 1));
}
