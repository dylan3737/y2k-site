// What the free mind is given with each question (freetools.js): its short
// rulebook, the everyday tools, and the groups a question is about.
//   node tests/freetools.mjs
import { FREE_CORE, FREE_GROUPS, FREE_SYSTEM, pickGroups, toolsFor, freeToolDefs } from '../freetools.js';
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

console.log(failures ? `\n${failures} check(s) failed` : '\nAll free-tools checks passed');
process.exit(failures ? 1 : 0);
