// What the free mind is given with each question (freetools.js): its short
// rulebook, the everyday tools, and the groups a question is about.
//   node tests/freetools.mjs
import { FREE_CORE, FREE_GROUPS, FREE_SYSTEM, pickGroups, toolsFor, freeToolDefs, routeFor, firstStep, owedTool, groupOf, textCall, clockHint } from '../freetools.js';
import { clockTime } from '../offline.js';
import { KINDS, ROBES, BLADES } from '../crypt.js';
import { SYSTEM, SMALL_MODEL_NOTE, TOOL_DEFS, FREE_TOOLS_EXCLUDE, compactTool } from '../oracle.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : ''));
  if (!ok) failures++;
}

const names = TOOL_DEFS.map((t) => t.name);
const free = TOOL_DEFS.filter((t) => !FREE_TOOLS_EXCLUDE.includes(t.name));
const every = toolsFor(FREE_GROUPS.map((g) => g.name));

check('every tool it names is a real one', [...FREE_CORE, ...FREE_GROUPS.flatMap((g) => g.tools)].every((n) => names.includes(n)));
check('every tool it may use is in the core or a group', free.every((t) => every.includes(t.name)), free.filter((t) => !every.includes(t.name)).map((t) => t.name).join(', '));
check('Look is never offered: it cannot see', !every.includes('look_at_screen'));
check('the web is always to hand', FREE_CORE.includes('web_search') && FREE_CORE.includes('read_webpage'));
check('each tool is listed once', every.length === new Set(every).size);

// The Garden's workers change with the game: what he can raise when asked is what there is.
const kinds = TOOL_DEFS.find((t) => t.name === 'raise_worker').input_schema.properties.kind.enum;
check('he can be asked for every worker there is, and for none that is gone', JSON.stringify([...kinds].sort()) === JSON.stringify(KINDS.map((k) => k.id).sort()), kinds.join(', '));

// The start of what is sent stays the same from question to question.
const a = toolsFor(['github']);
const b = toolsFor(['dragon', 'github']);
check('the everyday tools always come first, in the same order', JSON.stringify(a.slice(0, FREE_CORE.length)) === JSON.stringify(FREE_CORE) && JSON.stringify(b.slice(0, FREE_CORE.length)) === JSON.stringify(FREE_CORE));
check('and groups follow in a fixed order, whatever order they were asked in', JSON.stringify(toolsFor(['github', 'dragon'])) === JSON.stringify(b));

const picks = (text, before) => pickGroups(text, before);
const cases = [
  ['what is the capital of France?', []],
  ['what is 17 times 23?', []],
  ['remind me in 20 minutes to check the oven', []],
  ["how's my dragon?", ['dragon']],
  ['feed the dragon a snail', ['garden', 'dragon']],
  ['raise two moss sprites', ['garden']],
  ['what can I spend souls on?', ['garden']],
  ['raise a lantern child', ['garden']],
  ['get an egg tender', ['garden', 'dragon']],
  ['let it spar for a while', ['dragon']],
  ['forge the gorget', ['dragon']],
  ['put on some Radiohead', ['music']],
  ["let's play the ghost game", []],
  ['any open PRs on my portfolio repo?', ['github']],
  ['did CI pass on #12?', ['github']],
  ['tell me when the PR checks finish', ['github']],
  ['open youtube.com', ['apps']],
  ['find my resume', ['apps']],
  ['where is the tax code in my project?', ['project']],
  ['give yourself a hat', ['self']],
  ['forget that I like rain', ['memory']],
  ['how do I use you?', ['guide']]
];
for (const [text, want] of cases) {
  const got = picks(text, []);
  check('"' + text + '" gets ' + (want.length ? want.join(' and ') : 'no group'), want.every((g) => got.includes(g)) && (want.length || !got.length), got.join(','));
}
check('a follow-up keeps the groups of the question before it', picks('yes, do it', ['dragon']).includes('dragon'));

// Smaller than what it was sent before.
const fn = (t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } });
const defs = freeToolDefs(free, compactTool);
const byName = new Map(defs.map((t) => [t.name, t]));
const size = (groups) => FREE_SYSTEM.length + JSON.stringify(toolsFor(groups).map((n) => fn(byName.get(n)))).length;
const before = (SYSTEM + SMALL_MODEL_NOTE).length + JSON.stringify(free.map((t) => compactTool(t)).map(fn)).length;
check('a plain question sends under a third of what it used to', size([]) * 3 < before, size([]) + ' of ' + before + ' characters');
check('the biggest group still sends under half', FREE_GROUPS.every((g) => size([g.name]) * 2 < before), FREE_GROUPS.map((g) => g.name + ' ' + size([g.name])).join(', '));
check('a group\'s tools carry its cue', byName.get('github_read').description.startsWith(FREE_GROUPS.find((g) => g.name === 'github').cue));
check('and keep their names and required inputs', defs.every((t) => {
  const o = TOOL_DEFS.find((x) => x.name === t.name);
  return JSON.stringify(o.input_schema.required) === JSON.stringify(t.input_schema.required);
}));

// The rulebook says which ask goes to which tool, for every tool it may be given.
check('the rulebook names every tool it may be given', free.every((t) => FREE_SYSTEM.includes(t.name)), free.filter((t) => !FREE_SYSTEM.includes(t.name)).map((t) => t.name).join(', '));
check('and tells it to use a tool rather than say it cannot', /never say you can't/i.test(FREE_SYSTEM));

// Where the words leave no doubt, code picks the tool. Questions about a thing are never matched.
const routes = [
  ['read https://example.com/news and tell me what it says', 'read_webpage'],
  ['summarize https://blog.example.org/post-1', 'read_webpage'],
  ['open youtube.com', 'open_url'],
  ['go to https://github.com/me', 'open_url'],
  ["what's the weather in Lisbon tomorrow?", 'web_search'],
  ['search the web for cheap flights to Rome', 'web_search'],
  ['look up the population of Peru', 'web_search'],
  ['what did I copy? summarize my clipboard', 'read_clipboard'],
  ['put "on my way" on my clipboard', 'copy_to_clipboard'],
  ['smash my screen', 'cast'],
  ['set the screen on fire', 'cast'],
  ['start the ghost game', 'cast'],
  ['how was my day?', 'get_harvest'],
  ['remember that I take my coffee black', 'remember'],
  ['any reminders pending?', 'list_ravens'],
  ['what reminders do I have', 'list_ravens'],
  ['stop the hourglass', 'stop_hourglass'],
  ['what can I buy with my souls?', 'get_crypt'],
  ["how's the dragon?", 'dragon'],
  ['find my tax return', 'find_files'],
  ['play Blue Monday', 'spotify'],
  ['open an issue on portfolio: footer overlaps', 'github_act'],
  ['where is the login handled in my project?', 'project'],
  ['make everything drip like hot wax', 'cast'],
  ['fix the typos in the text I just copied', 'read_clipboard'],
  ['launch Notes', 'open_app'],
  ['start up the Calculator', 'open_app'],
  ['clean up the grammar of my last copy', 'read_clipboard'],
  ['throw on some lo-fi beats', 'spotify'],
  ['is anything waiting for review on portfolio?', 'github_read'],
  // No tool: these only look like one.
  ['cut the file from my desktop', null],
  ['drag this to my other screen', null],
  ['put on the kettle', null],
  ['start up a conversation', null],
  ['pet names for a dragon', null],
  ['what robe should I wear?', null],
  ['write a story about a man who put on a robe', null],
  ['search my project for the tax code', null],
  ['how do I burn a CD?', null],
  ['can you break down this sentence for me?', null],
  ['what is a good name for a black cat?', null],
  ['do you remember my name?', null],
  ['how do I remember names better?', null],
  ['what is 17 times 23?', null],
  ['explain how weather forecasts are made', null],
  ['where is Peru?', null],
  ['play me a short poem', null],
  ['find the bug in this: x = y +', null]
];
for (const [text, want] of routes) {
  const got = routeFor(text);
  check('"' + text + '" ' + (want ? 'calls ' + want : 'is left to the model'), got === want, String(got));
}
check('a routed tool is always one it can be given', FREE_GROUPS.flatMap((g) => g.tools).concat(FREE_CORE).includes('read_webpage') && groupOf('spotify') === 'music' && groupOf('web_search') === null);

// Where the words say all a tool needs, the call is filled in by code; where they do not, by the model.
const steps = [
  ["let's play the ghost game", { ability: 'summon' }],
  ['suck my desktop into a black hole', { ability: 'vortex' }],
  ['put on the midnight robe', { action: 'wear', robe: 'midnight' }],
  ['give the dragon a scratch behind the ears', { action: 'pet' }],
  ['pet my dragon', { action: 'pet' }],
  ['I need "be right back" ready to paste', { text: 'be right back' }],
  ['use the bone scythe', { action: 'wield', blade: 'bone' }],
  ["copy 'don't be late' so I can paste it", { text: "don't be late" }],
  ['what’s the weather in Lisbon tomorrow?', { query: 'weather in Lisbon tomorrow' }],
  ['read https://example.com/a. and sum it up', { url: 'https://example.com/a' }],
  ['open youtube.com', { url: 'https://youtube.com' }],
  ['skip this song', { action: 'next' }],
  ['launch Notes', { name: 'Notes' }],
  ['is anything waiting for review on portfolio?', { what: 'prs', repo: 'portfolio' }],
  // Left to the model: no place named, more than one ask, or a thing to choose.
  ["what's the weather?", undefined],
  ['play Blue Monday and remind me in 20 minutes to stretch', undefined],
  ['play the album Discovery', undefined],
  ['copy "a" and "b"', undefined]
];
for (const [text, want] of steps) {
  const step = firstStep(text);
  check('"' + text + '" ' + (want ? 'is filled in whole' : 'is left to the model to fill in'), step && JSON.stringify(step.input) === JSON.stringify(want), JSON.stringify(step));
}
check('every robe and blade on sale can be asked for by name and by id', ROBES.every((r) => [r.name, r.id].every((n) => firstStep('put on the ' + n + ' robe').input.robe === r.id)) &&
  BLADES.every((b) => [b.name, b.id].every((n) => firstStep('wield the ' + n + ' blade').input.blade === b.id)));
check('what code fills in is input the tool takes', steps.filter(([, want]) => want).every(([text]) => {
  const { name, input } = firstStep(text);
  const { properties, required = [] } = TOOL_DEFS.find((t) => t.name === name).input_schema;
  return required.every((k) => k in input) && Object.entries(input).every(([k, v]) => properties[k] && (!properties[k].enum || properties[k].enum.includes(v)));
}));

// A thing said to be done, with no tool called: the tool he owes. Never for a question, a refusal or a story.
const claims = [
  ['put on the midnight robe', 'The air grows still. Midnight robe worn.', 'arts'],
  ["copy 'meeting at noon' so I can paste it", 'I’ve copied "meeting at noon" to your clipboard.', 'copy_to_clipboard'],
  ['some lo-fi beats, play them', "I'll play some lo-fi beats for you.", 'spotify'],
  ['tell me when PR 9 merges', "I'll let you know.", 'watch'],
  ['nudge me about the oven later', 'The raven is sent.', 'send_raven'],
  ['give the dragon a scratch', 'Scratched. It purrs.', 'dragon'],
  ['I feel like some jazz', 'A gentle hum fills the air.', 'spotify'],
  ['I want "back soon" so I can paste that', 'I have it ready. Paste it whenever you like.', 'copy_to_clipboard'],
  ['I feel like some tea', 'Then put the kettle on.', null],
  ['play some jazz', "I can't play music.", null],
  ['how do I copy text on a Mac?', 'Press Cmd and C: the text is copied.', null],
  ['is it rude to play music on a train?', 'Playing it aloud is.', null],
  ['write me a poem about a robe', 'A robe, worn thin.', null],
  ['give the dragon a treat', 'Feeding it a snail, or souls?', null],
  ['what is the capital of France?', 'Paris.', null]
];
for (const [text, said, want] of claims) {
  const got = owedTool(text, said);
  check('"' + said + '" ' + (want ? 'owes ' + want : 'owes nothing'), got === want, String(got));
}

// A call written out as text, to a tool it was given, is taken as that call.
check('a bare tool name is a call', JSON.stringify(textCall('stop_hourglass', ['stop_hourglass'])) === '{"name":"stop_hourglass","args":"{}"}');
check('a name and its input is a call', JSON.stringify(textCall('copy_to_clipboard{"text": "see you at 3"}', ['copy_to_clipboard'])) === '{"name":"copy_to_clipboard","args":"{\\"text\\": \\"see you at 3\\"}"}');
check('so is the JSON form, in a code block', textCall('```json\n{"name": "send_raven", "arguments": {"text": "Oven", "minutes": 5}}\n```', ['send_raven']).name === 'send_raven');
check('a tool it was not given is not', textCall('github_act{"action": "merge_pr"}', ['send_raven']) === null);
check('words are words', textCall('Sure. Stopped.', ['stop_hourglass']) === null && textCall('remember that', ['remember']) === null);
check('broken input is not a call', textCall('send_raven{"text": ', ['send_raven']) === null);

// A clock time is worked out for it.
const two = new Date(2026, 10, 16, 14, 0);
check('"at 3pm" becomes minutes from now', clockHint('remind me at 3pm to call Sam', two, clockTime) === ' [at 3pm is in 60 minutes]', clockHint('remind me at 3pm to call Sam', two, clockTime));
check('a message with no clock time gets nothing', clockHint('what is 17 times 23?', two, clockTime) === '');

console.log(failures ? `\n${failures} check(s) failed` : '\nAll free-tools checks passed');
process.exit(failures ? 1 : 0);
