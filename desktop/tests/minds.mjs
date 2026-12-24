// Speak's free minds: a local model through a fake Ollama server, and the plain
// commands he follows with no model at all. Plain Node: no Electron, no Ollama.
import { createServer } from 'node:http';
import { createOracle } from '../oracle.js';
import { parseCommand, keepNote } from '../offline.js';
import { ollamaHost } from '../ollama.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

// --- A stand-in for Ollama ---------------------------------------------------
const ndjson = (parts) => parts.map((p) => JSON.stringify(p)).join('\n') + '\n';
const words = (...pieces) => ndjson([
  ...pieces.map((content) => ({ message: { role: 'assistant', content }, done: false })),
  { message: { role: 'assistant', content: '' }, done: true, done_reason: 'stop' }
]);
const calls = (name, args) => ndjson([
  { message: { role: 'assistant', content: '', tool_calls: [{ function: { name, arguments: args } }] }, done: false },
  { message: { role: 'assistant', content: '' }, done: true, done_reason: 'stop' }
]);

const requests = [];
let script = [];
let installed = [{ name: 'nomic-embed-text:latest' }, { name: 'gemma3:4b' }, { name: 'llama3.2:latest' }];
let abilities = { 'llama3.2:latest': ['completion', 'tools'], 'gemma3:4b': ['completion', 'vision'], 'llava:latest': ['completion', 'tools', 'vision'] };
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const json = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.url === '/api/tags') return json(200, { models: installed });
    const sent = JSON.parse(body);
    if (req.url === '/api/show') {
      return abilities[sent.model] ? json(200, { capabilities: abilities[sent.model] }) : json(404, { error: 'model not found' });
    }
    requests.push(sent);
    const next = script.shift();
    if (next === 'no-tools' && sent.tools) return json(400, { error: 'registry.ollama.ai/library/x does not support tools' });
    if (next === 'missing') return json(404, { error: `model '${sent.model}' not found` });
    if (next === 'hang') {
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      res.write(ndjson([{ message: { role: 'assistant', content: 'Hm' }, done: false }]));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    res.end(next === 'no-tools' ? words('Just talk, then.') : next);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
process.env.OLLAMA_HOST = `127.0.0.1:${port}`;
// Claude must be unreachable here: nothing in this file may call the real API.
process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:1';
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_AUTH_TOKEN;

const toolCalls = [];
const notes = [];
const memory = {
  list: () => notes,
  add(text) { const n = { id: 'm' + (notes.length + 1), text }; notes.push(n); return n; },
  remove(id) { const i = notes.findIndex((n) => n.id === id); if (i < 0) return false; notes.splice(i, 1); return true; }
};
const ravens = [];
let brain = { kind: 'ollama', model: null };
let key = null;
const oracle = createOracle({
  getKey: () => key,
  getBrain: () => brain,
  memory,
  runTool: async (name, input) => {
    toolCalls.push({ name, input });
    if (name === 'send_raven') { ravens.push({ id: 'r' + (ravens.length + 1), text: input.text, due: 'soon' }); return { ok: true, result: { id: 'r1', due: '3:20 PM' } }; }
    if (name === 'list_ravens') return { ok: true, result: ravens };
    if (name === 'cancel_raven') { ravens.splice(ravens.findIndex((r) => r.id === input.id), 1); return { ok: true, result: { cancelled: true } }; }
    if (name === 'set_hourglass') return { ok: true, result: { minutes: input.minutes, endsAt: '4:00 PM' } };
    if (name === 'look_at_screen') return { ok: true, result: { seen: 'the screen, attached' }, image: 'data:image/jpeg;base64,QUJD' };
    if (name === 'cast') return { ok: true, result: 'cast' };
    return { ok: true, result: {} };
  }
});

function ask(text) {
  const events = [];
  return new Promise((resolve) => {
    oracle.ask(text, (e) => {
      events.push(e);
      if (e.type === 'done' || e.type === 'error') resolve(events);
    });
  });
}
const said = (events) => events.filter((e) => e.type === 'delta').map((e) => e.text).join('');
const last = (events) => events[events.length - 1];

try {
  // --- The wire ----------------------------------------------------------------
  check('OLLAMA_HOST without a scheme is understood', ollamaHost() === `http://127.0.0.1:${port}`, ollamaHost());

  // --- A local model -------------------------------------------------------------
  // A clear command never reaches the model: the parser does it, exactly.
  let events = await ask('remind me in 20 minutes to check the oven');
  check('a clear command is done without the model', requests.length === 0 && toolCalls[0].name === 'send_raven' &&
    toolCalls[0].input.minutes === 20 && last(events).type === 'done', JSON.stringify(events));
  toolCalls.length = 0;
  script = [calls('send_raven', { text: 'Check the oven', minutes: 20 }), words('It flies ', 'at 3:20.')];
  events = await ask('could you nudge me about the oven in a bit');
  check('a local model answers, with no key', said(events) === 'It flies at 3:20.' && last(events).type === 'done', JSON.stringify(events));
  check('it picks a model that can use tools', requests[0].model === 'llama3.2:latest', requests[0].model);
  check('its tool call runs in the page', toolCalls.length === 1 && toolCalls[0].name === 'send_raven' && toolCalls[0].input.minutes === 20);
  check('the page hears about the spell', events.some((e) => e.type === 'tool' && e.name === 'send_raven'));
  check('the tools go in Ollama\'s shape', requests[0].tools.every((t) => t.type === 'function' && t.function.parameters.type === 'object'));
  check('a model that cannot see gets no Look', !requests[0].tools.some((t) => t.function.name === 'look_at_screen'));
  check('the conversation opens with his character', requests[0].messages[0].role === 'system' && requests[0].messages[0].content.includes('You are the Reaper'));
  const back = requests[1].messages;
  check('the tool result goes back to the model', back.length === 4 && back[2].tool_calls[0].function.name === 'send_raven' &&
    back[3].role === 'tool' && back[3].tool_name === 'send_raven' && back[3].content.includes('3:20'));
  script = [words('Mm.')];
  await ask('thanks');
  check('the next question carries the conversation', requests[2].messages.length === 6);

  // Memory works the same with a local mind.
  script = [calls('remember', { note: 'Likes tea' }), words('Kept.')];
  await ask('I like tea');
  check('a local model can remember', notes.some((n) => n.text === 'Likes tea'));

  // A model that can see is shown the picture, once.
  brain = { kind: 'ollama', model: 'llava:latest' };
  script = [calls('look_at_screen', {}), words('A terminal.')];
  await ask('what is on my screen');
  const shown = requests[requests.length - 1].messages;
  check('changing models starts a new conversation', requests[requests.length - 2].messages.length === 2);
  check('a model that can see is offered Look', requests[requests.length - 2].tools.some((t) => t.function.name === 'look_at_screen'));
  check('the picture goes to the model', shown.at(-1).role === 'user' && shown.at(-1).images[0] === 'QUJD');
  script = [words('Yes.')];
  await ask('sure?');
  check('the picture is not sent again later', !requests[requests.length - 1].messages.some((m) => m.images));

  // A model that can only talk.
  brain = { kind: 'ollama', model: 'gemma3:4b' };
  script = [words('Hello.')];
  events = await ask('hello');
  check('a model without tools just talks', !requests[requests.length - 1].tools && said(events) === 'Hello.' &&
    events.some((e) => e.type === 'note' && /only talk/.test(e.text)));
  brain = { kind: 'ollama', model: 'mystery:latest' };
  script = ['no-tools', 'no-tools'];
  events = await ask('hello');
  check('a refusal of tools is retried without them', said(events) === 'Just talk, then.' && !requests[requests.length - 1].tools, JSON.stringify(events));

  // Trouble.
  script = ['missing'];
  events = await ask('are you there');
  check('a model that is not installed says how to get it', last(events).code === 'local' && /ollama pull mystery:latest/.test(last(events).message), JSON.stringify(last(events)));
  brain = { kind: 'ollama', model: null };
  const kept = installed;
  installed = [];
  events = await ask('are you there');
  check('no models at all says how to get one', last(events).code === 'local' && /ollama pull llama3\.2/.test(last(events).message), JSON.stringify(last(events)));
  installed = kept;

  script = ['hang'];
  const hushed = new Promise((resolve) => {
    oracle.ask('tell me a long story', (e) => { if (e.type === 'error' || e.type === 'done') resolve(e); });
  });
  await new Promise((r) => setTimeout(r, 300));
  oracle.stop();
  const ended = await Promise.race([hushed, new Promise((r) => setTimeout(() => r('timeout'), 2000))]);
  check('Hush stops a local answer', ended !== 'timeout' && ended.code === 'stopped', JSON.stringify(ended));

  // Ollama is not running: commands still work, and questions say what to do.
  process.env.OLLAMA_HOST = '127.0.0.1:1';
  toolCalls.length = 0;
  events = await ask('25 minute timer');
  check('with Ollama down a plain command still works', toolCalls.length === 1 && toolCalls[0].name === 'set_hourglass' &&
    toolCalls[0].input.minutes === 25 && last(events).type === 'done' && /4:00 PM/.test(said(events)), JSON.stringify(events));
  events = await ask('why is the sky blue');
  check('with Ollama down a question says so', last(events).code === 'local' && /not running/.test(last(events).message) && /help/.test(last(events).message));

  // --- No mind at all ------------------------------------------------------------
  brain = { kind: 'offline', model: null };
  const before = requests.length;
  toolCalls.length = 0;
  events = await ask('Remind me in 20 minutes to call Sam');
  check('a reminder needs no model', toolCalls[0].name === 'send_raven' && toolCalls[0].input.text === 'Call Sam' &&
    toolCalls[0].input.minutes === 20 && last(events).type === 'done', JSON.stringify(toolCalls));
  events = await ask('cancel reminder sam');
  check('a reminder can be called back by its words', toolCalls.at(-1).name === 'cancel_raven' && /Called back: Call Sam/.test(said(events)), said(events));
  events = await ask('remember I take my coffee black');
  check('memory needs no model', notes.some((n) => n.text === 'I take my coffee black') && said(events) === 'Kept.');
  events = await ask('what do you remember');
  check('he can say what he remembers', /coffee black/.test(said(events)));
  events = await ask('forget coffee');
  check('and forget it', !notes.some((n) => /coffee/.test(n.text)), said(events));
  events = await ask('remember my pin is 1379');
  check('a PIN is refused as a note, with the reason, and nothing is kept', !memory.list().some((n) => /1379/.test(n.text)) && /secret/.test(said(events)), said(events));
  events = await ask('burn it');
  check('a screen trick needs no model', toolCalls.at(-1).name === 'cast' && toolCalls.at(-1).input.ability === 'burn');
  events = await ask('help');
  check('help lists what he knows', /remind me in 20 minutes/.test(said(events)));
  events = await ask('why is the sky blue');
  check('anything else says he has no mind', last(events).code === 'alone' && /help/.test(last(events).message), JSON.stringify(last(events)));
  check('no model is asked', requests.length === before);

  // --- Claude with no key, or no network -----------------------------------------
  brain = { kind: 'claude', model: null };
  toolCalls.length = 0;
  events = await ask('stop the timer');
  check('without a key a plain command still works', toolCalls[0].name === 'stop_hourglass' && last(events).type === 'done');
  events = await ask('why is the sky blue');
  check('without a key a question asks for a mind', last(events).code === 'key');
  key = 'sk-ant-test';
  toolCalls.length = 0;
  events = await ask('pomodoro');
  check('with no network a plain command still works', toolCalls.length === 1 && toolCalls[0].input.minutes === 25 && last(events).type === 'done', JSON.stringify(events));
  events = await ask('why is the sky blue');
  check('with no network a question says so', last(events).code === 'offline', JSON.stringify(last(events)));

  // --- The free mind, built in ----------------------------------------------------------
  // A stand-in for freemind.js: scripted answers, and a record of what it was asked.
  const free = {
    installed: false, downloading: null, asked: [], given: [], forced: [], inputs: [], resets: 0, script: [],
    status() { return { name: 'Test 2B', bytes: 100, installed: this.installed, downloading: this.downloading, loaded: false }; },
    reset() { this.resets += 1; },
    async ask(text, { onText, use, signal, tools, force, given }) {
      this.asked.push(text);
      this.given.push(tools);
      this.forced.push(force || null);
      this.inputs.push(given || null);
      const step = this.script.shift() || { say: 'Hm.' };
      if (step.hang) {
        await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
        return { text: '', full: false };
      }
      if (step.fail) throw new Error(step.fail);
      if (step.tool) {
        const outcome = await use(step.tool, step.input || {});
        if (step.failAfter) throw new Error(step.failAfter);
        onText(step.say.replace('$', JSON.stringify(outcome.result)));
        return { text: step.say, full: !!step.full };
      }
      onText(step.say);
      return { text: step.say, full: !!step.full };
    }
  };
  const freeOracle = createOracle({ getKey: () => null, getBrain: () => ({ kind: 'free', model: null }), memory, freeMind: free, runTool: async (name, input) => {
    toolCalls.push({ name, input });
    return { ok: true, result: { done: name } };
  } });
  const askFree = (text) => new Promise((resolve) => {
    const events = [];
    freeOracle.ask(text, (e) => { events.push(e); if (e.type === 'done' || e.type === 'error') resolve(events); });
  });

  toolCalls.length = 0;
  events = await askFree('why is the sky blue');
  check('before its download, a question says so and offers it', last(events).code === 'free' && /one-time download/.test(last(events).message) && free.asked.length === 0, JSON.stringify(last(events)));
  events = await askFree('25 minute timer');
  check('before its download, plain commands still work', toolCalls.length === 1 && toolCalls[0].name === 'set_hourglass' && last(events).type === 'done');
  free.downloading = { done: 40, total: 100 };
  events = await askFree('why is the sky blue');
  check('while it downloads, he says how far along it is', last(events).code === 'free' && /40%/.test(last(events).message), last(events).message);

  free.installed = true;
  free.downloading = null;
  free.script = [{ say: 'Light scatters.' }];
  events = await askFree('why is the sky blue');
  check('once it is here, the free mind answers', said(events) === 'Light scatters.' && last(events).type === 'done', JSON.stringify(events));
  check('its first message carries the time and what he remembers', /^\[.+\]/.test(free.asked[0]) && free.asked[0].includes('What you remember about the user'), free.asked[0]);
  toolCalls.length = 0;
  const askedBefore = free.asked.length;
  events = await askFree('remind me at 3pm to call Sam');
  check('a clear command skips the free mind, and gets the time right', free.asked.length === askedBefore &&
    toolCalls[0].name === 'send_raven' && toolCalls[0].input.text === 'Call Sam', JSON.stringify(toolCalls));
  events = await askFree('help');
  check('"help" goes to the free mind, not the list of plain commands', free.asked.length === askedBefore + 1);
  events = await askFree('how do I burn a CD');
  check('a question that mentions a spell goes to the free mind too', free.asked.length === askedBefore + 2 && toolCalls.length === 1);
  free.script = [{ tool: 'send_raven', input: { text: 'Stretch', minutes: 30 }, say: 'Sent: $' }];
  toolCalls.length = 0;
  events = await askFree('could you nudge me to stretch in a while');
  check('its tool calls run in the page', toolCalls[0].name === 'send_raven' && toolCalls[0].input.minutes === 30 && events.some((e) => e.type === 'tool' && e.name === 'send_raven'));
  check('and it hears what they did', /send_raven/.test(said(events)), said(events));
  check('later messages carry only the time', /^\[[^\]]+\] could you nudge/.test(free.asked.at(-1)) && !free.asked.at(-1).includes('remember about'), free.asked.at(-1));
  free.script = [{ tool: 'remember', input: { note: 'Likes rain' }, say: 'Kept.' }];
  await askFree('I like rain');
  check('memory works with the free mind', notes.some((n) => n.text === 'Likes rain'));

  // Each question is given the everyday tools, and only the groups it is about.
  free.script = [{ say: 'Paris.' }];
  await askFree('what is the capital of France?');
  const plain = free.given.at(-1);
  check('a plain question gets the everyday tools and no others', plain.includes('send_raven') && plain.includes('web_search') && !plain.includes('dragon') && !plain.includes('github_read'), JSON.stringify(plain));
  free.script = [{ say: 'Fat and smug.' }];
  await askFree("how's my dragon doing?");
  check('a question about the dragon gets the dragon', free.given.at(-1).includes('dragon') && !free.given.at(-1).includes('github_read'), JSON.stringify(free.given.at(-1)));
  free.script = [{ say: 'Fed.' }];
  await askFree('yes, do that');
  check('and the question after it keeps it', free.given.at(-1).includes('dragon'));
  free.script = [{ say: 'Two.' }];
  await askFree('any open PRs on my portfolio repo?');
  check('GitHub gets the GitHub tools, and the dragon is let go', free.given.at(-1).includes('github_read') && !free.given.at(-1).includes('dragon'), JSON.stringify(free.given.at(-1)));
  free.script = [{ say: 'Cleared.' }];
  freeOracle.forget();
  await askFree('and now?');
  check('↺ lets go of the groups too', !free.given.at(-1).includes('github_read'));
  // Where the words leave no doubt, its first step must call the tool, and the tool is given.
  free.script = [{ say: 'Cloudy.' }];
  await askFree("what's the weather in Boston?");
  check('weather makes its first step a web search', free.forced.at(-1) === 'web_search' && free.given.at(-1).includes('web_search'), String(free.forced.at(-1)));
  free.script = [{ say: 'Playing.' }];
  await askFree('play some Radiohead');
  check('a routed tool in a group is given with its group', free.forced.at(-1) === 'spotify' && free.given.at(-1).includes('spotify'));
  check('and what the words say goes with it', JSON.stringify(free.inputs.at(-1)) === '{"action":"play","query":"Radiohead"}', JSON.stringify(free.inputs.at(-1)));
  toolCalls.length = 0;
  events = await askFree('open my portfolio repo');
  check('opening one of their repositories asks GitHub where it is, with no model', toolCalls[0].name === 'github_read' && toolCalls[0].input.repo === 'portfolio', JSON.stringify(toolCalls));
  toolCalls.length = 0;
  free.script = [{ say: 'Paris.' }];
  await askFree('what is the capital of France?');
  check('a plain question forces nothing', free.forced.at(-1) === null);
  free.script = [{ say: 'Noted.' }];
  await askFree('could you nudge me at 11pm to lock up');
  check('a clock time is worked out for it, in brackets after the message', /could you nudge me at 11pm to lock up \[at 11pm is in \d+ minutes\]$/.test(free.asked.at(-1)), free.asked.at(-1));

  const resetsBefore = free.resets;
  freeOracle.forget();
  free.script = [{ say: 'Hello again.' }];
  await askFree('hello');
  check('↺ starts its conversation afresh', free.resets === resetsBefore + 1 && free.asked.at(-1).includes('What you remember'));
  free.script = [{ say: 'A long one.', full: true }];
  events = await askFree('and another');
  check('a conversation too long for it is trimmed, and he says so', events.some((e) => e.type === 'note' && /older part is let go/.test(e.text)) && last(events).type === 'done');

  free.script = [{ hang: true }];
  const hush = new Promise((resolve) => freeOracle.ask('tell me everything', (e) => { if (e.type === 'error' || e.type === 'done') resolve(e); }));
  await new Promise((r) => setTimeout(r, 100));
  freeOracle.stop();
  const hushedFree = await Promise.race([hush, new Promise((r) => setTimeout(() => r('timeout'), 2000))]);
  check('Hush stops the free mind', hushedFree !== 'timeout' && hushedFree.code === 'stopped', JSON.stringify(hushedFree));

  free.script = [{ fail: 'not enough memory' }];
  toolCalls.length = 0;
  events = await askFree('burn it');
  check('if it will not wake, plain commands still work', toolCalls.length === 1 && toolCalls[0].name === 'cast' && last(events).type === 'done', JSON.stringify(events));
  free.script = [{ fail: 'not enough memory' }];
  events = await askFree('why is the sky blue');
  check('and a question says why it would not wake', last(events).code === 'free' && /not enough memory/.test(last(events).message), last(events).message);
  free.script = [{ tool: 'cast', input: { ability: 'burn' }, say: 'x', failAfter: 'ran out of room' }];
  toolCalls.length = 0;
  events = await askFree('burn it and tell me a story');
  check('a failure after a spell is reported, and the spell is not cast twice', toolCalls.length === 1 && last(events).code === 'error', JSON.stringify(toolCalls));

  // --- Remembering: more ways to ask, and a model that says it did and did not --------
  const keepCases = [
    ['remember I like tea', 'I like tea'], ['Remember that my name is Sam.', 'My name is Sam'], ['please remember my gate code is 4411', 'My gate code is 4411'],
    ['can you remember that I work Fridays?', null], ['Could you remember that I work Fridays', 'I work Fridays'], ['hey reaper, remember: the wifi is "moon"', 'The wifi is "moon"'],
    ['keep in mind that I am vegetarian', 'I am vegetarian'], ["don't forget my sister is called Anna", 'My sister is called Anna'], ['make a note that the demo is Monday', 'The demo is Monday'],
    ['note that the build is red', 'The build is red'], ['my name is Sam, remember that', 'My name is Sam'], ["I'd like you to remember I hate cilantro", 'I hate cilantro']
  ];
  for (const [text, want] of keepCases) check('"' + text + '" keeps ' + JSON.stringify(want), keepNote(text) === want, JSON.stringify(keepNote(text)));
  check('questions and look-ups are not notes', keepNote('what do you remember?') === null && keepNote('do you remember my name?') === null && keepNote('remember what I said?') === null &&
    keepNote('remember what I told you yesterday') === null && keepNote('I remember when this was a field') === null && keepNote('note the time') === null && keepNote('save the file') === null);
  check('"remember" in the middle of a sentence is not a note unless it is asked for loosely', keepNote('so, thinking ahead, please remember that my gate code is 4411') === null &&
    keepNote('so, thinking ahead, please remember that my gate code is 4411', { loose: true }) === 'My gate code is 4411');
  // A small model that says "Remembered" without calling the tool: if they asked, it is kept.
  // (remember is kept in the oracle's own memory, so that is where it shows.)
  const gate = () => memory.list().filter((n) => /gate code/i.test(n.text));
  for (const n of gate()) memory.remove(n.id);
  free.script = [{ say: 'Remembered: your gate code.' }];
  toolCalls.length = 0;
  events = await askFree('so, thinking ahead, please remember that my gate code is 4411');
  check('a model that claims it remembered, without calling the tool, has it kept after all', gate().length === 1 && gate()[0].text === 'My gate code is 4411' && /\(Kept\.\)/.test(said(events)), JSON.stringify(memory.list()));
  for (const n of gate()) memory.remove(n.id);
  free.script = [{ tool: 'remember', input: { note: 'Gate code 4411' }, say: 'Remembered.' }];
  events = await askFree('so, thinking ahead, please remember that my gate code is 4411');
  check('one that did call it is not done twice', gate().length === 1 && gate()[0].text === 'Gate code 4411', JSON.stringify(memory.list()));
  for (const n of gate()) memory.remove(n.id);
  free.script = [{ say: 'Noted!' }];
  events = await askFree('my gate code is 4411, by the way');
  check('and if they never asked for a note, none is kept', gate().length === 0, JSON.stringify(memory.list()));

  // --- "work on still": one of their GitHub repositories by name ----------------------------
  const workCalls = [];
  const repoFree = { ...free, asked: [], async ask(text) { this.asked.push(text); return { text: 'x', full: false }; }, status: () => free.status(), reset() {} };
  const repoOracle = createOracle({ getKey: () => null, getBrain: () => ({ kind: 'free', model: null }), memory, freeMind: repoFree, runTool: async (name, input) => {
    workCalls.push(name + (input.action ? ':' + input.action : '') + (input.name ? ':' + input.name : '') + (name === 'project_work' ? ':' + input.request : ''));
    if (name === 'project' && input.action === 'choose') {
      if (input.name === 'kitchen') return { ok: false, error: 'None of your repositories is called "kitchen". Ask me to list your repositories.' };
      if (input.name === 'locked') return { ok: false, error: 'The user said no.' };
      return { ok: true, result: { project: input.name, repo: 'me/' + input.name } };
    }
    if (name === 'project_work') return { ok: true, result: { engine: 'Claude Code on Claude Haiku 5.5', project: 'still', branch: 'reaper/add-1' } };
    return { ok: true, result: {} };
  } });
  const askRepo = (text) => new Promise((resolve) => { const ev = []; repoOracle.ask(text, (e) => { ev.push(e); if (e.type === 'done' || e.type === 'error') resolve(ev); }); });
  let rev = await askRepo('can you work on still, add a feature');
  check('"work on still, add a feature" picks the repository, then asks what the feature is, and starts nothing', workCalls.join() === 'project:choose:still' && /Working on still \(me\/still\)\. What should I change/.test(said(rev)) && repoFree.asked.length === 0, workCalls.join() + ' | ' + said(rev));
  workCalls.length = 0;
  rev = await askRepo('work on still, add a dark mode toggle to the header');
  check('with something real to do, it goes on to the job', workCalls.join() === 'project:choose:still,project_work:start:add a dark mode toggle to the header' && /It has begun/.test(said(rev)), workCalls.join());
  workCalls.length = 0;
  rev = await askRepo("let's work in my ruinborne repo");
  check('a repo named with the word repo is picked the same way', workCalls.join() === 'project:choose:ruinborne' && /What should I change/.test(said(rev)));
  workCalls.length = 0;
  rev = await askRepo('work on the kitchen');
  check('a name that is not one of their repositories goes to the model, as if nothing happened', workCalls.join() === 'project:choose:kitchen' && repoFree.asked.length === 1 && !/Working on/.test(said(rev)), workCalls.join() + ' | asked ' + repoFree.asked.length + ' | ' + said(rev));
  workCalls.length = 0;
  rev = await askRepo('work on locked');
  check('if they say no to using it, that is the answer', /said no/.test(said(rev)) && repoFree.asked.length === 1, said(rev));
  workCalls.length = 0;
  rev = await askRepo('work on yourself');
  check('"work on yourself" is not a repository', workCalls.every((c) => !/^project:choose/.test(c)));

  // --- A plain request to change their project goes straight to the job -----------------
  const projectCalls = [];
  const projectFree = { ...free, asked: [], async ask(text) { this.asked.push(text); return { text: 'x', full: false }; }, status: () => free.status(), reset() {} };
  const chosen = { yes: false };
  const projOracle = createOracle({ getKey: () => null, getBrain: () => ({ kind: 'free', model: null }), memory, freeMind: projectFree, runTool: async (name, input) => {
    projectCalls.push(name + (input.action ? ':' + input.action : ''));
    if (name === 'project' && input.action === 'choose') { chosen.yes = true; return { ok: true, result: { project: 'shop' } }; }
    if (name === 'project_work') {
      return chosen.yes ? { ok: true, result: { engine: 'Claude Code on Claude Haiku 5.5', project: 'shop', branch: 'reaper/add-1' } }
        : { ok: false, error: 'No project folder is chosen yet, or it has gone. Use project with action choose.' };
    }
    return { ok: true, result: {} };
  } });
  const askProj = (text) => new Promise((resolve) => { const ev = []; projOracle.ask(text, (e) => { ev.push(e); if (e.type === 'done' || e.type === 'error') resolve(ev); }); });
  let pev = await askProj('add a dark mode toggle to my project');
  check('a request to change their project starts the job, choosing the folder first if there is none, and asks no model',
    projectCalls.join() === 'project_work:start,project:choose,project_work:start' && projectFree.asked.length === 0 && /It has begun/.test(said(pev)) && /shop/.test(said(pev)) && /reaper\/add-1/.test(said(pev)), projectCalls.join() + ' | ' + said(pev));
  projectCalls.length = 0;
  projectCalls.length = 0;
  pev = await askProj('fix the CI on #25');
  check('"fix the CI on #25" starts a fix for that pull request, and asks no model', projectCalls.join() === 'project_work:start' && projectFree.asked.length === 0 && /fixing the failing checks of #25/.test(said(pev)) && /Nothing is pushed or merged/.test(said(pev)), projectCalls.join() + ' | ' + said(pev));
  projectCalls.length = 0;
  pev = await askProj('create hello.js in the hello-world folder');
  check('with a project chosen it starts at once', projectCalls.join() === 'project_work:start', projectCalls.join());
  projectCalls.length = 0;
  pev = await askProj('where is the tax code in my project?');
  check('a question about the project goes to the model, not the job', projectCalls.length === 0 && projectFree.asked.length === 1);

  // --- The command parser ----------------------------------------------------------
  const at2pm = new Date(2026, 10, 17, 14, 0);
  const sent = async (text) => {
    let got = null;
    const run = parseCommand(text, at2pm);
    if (run) await run({ tool: async (name, input) => { got = { name, ...input }; return { ok: true, result: { due: '', endsAt: '' } }; }, memory });
    return got;
  };
  const times = [
    ['remind me at 3pm to stretch', 60], ['remind me at 9 to stretch', 420], ['remind me at 15:30 to stretch', 90],
    ['remind me tomorrow at 9am to stretch', 1140], ['remind me in an hour and 30 minutes to stretch', 90],
    ['remind me to stretch in half an hour', 30], ['Remind me in 2 days to stretch', 2880]
  ];
  for (const [text, minutes] of times) {
    const got = await sent(text);
    check(text, !!got && got.minutes === minutes && got.text === 'Stretch', JSON.stringify(got));
  }
  for (const text of ['stop the timer', 'kill the timer', 'turn off the hourglass']) {
    const got = await sent(text);
    check('"' + text + '" stops the hourglass', !!got && got.name === 'stop_hourglass', JSON.stringify(got));
  }
  // "open my X repo" goes through GitHub for the address; it is never guessed from the name.
  const repoCalls = [];
  const repoRun = parseCommand('open my ruinborne repo', at2pm);
  const repoSaid = repoRun && await repoRun({ tool: async (name, input) => { repoCalls.push({ name, ...input }); return name === 'github_read' ? { ok: true, result: { repo: 'me/ruinborne', url: 'https://github.com/me/ruinborne' } } : { ok: true, result: {} }; }, memory });
  check('"open my ruinborne repo" asks GitHub, then opens the address GitHub gave', repoCalls.length === 2 && repoCalls[0].name === 'github_read' && repoCalls[0].what === 'overview' && repoCalls[0].repo === 'ruinborne' &&
    repoCalls[1].name === 'open_url' && repoCalls[1].url === 'https://github.com/me/ruinborne' && /me\/ruinborne/.test(repoSaid), JSON.stringify(repoCalls));
  repoCalls.length = 0;
  const missing = await parseCommand('open the nothing repo', at2pm)({ tool: async (name) => { repoCalls.push(name); return { ok: false, error: 'None of your repositories is called "nothing".' }; }, memory });
  check('a repository GitHub does not know is said so, and nothing is opened', repoCalls.join() === 'github_read' && /None of your repositories/.test(missing), missing);
  const siteGot = await sent('open ruinborne.com');
  check('an address the user typed is still opened as typed', siteGot && siteGot.name === 'open_url' && siteGot.url === 'https://ruinborne.com');
  check('a long sentence that mentions fire is not an order', parseCommand('please explain why fire burns hotter in pure oxygen') === null);
  check('small talk is not a command', parseCommand('hello there') === null && parseCommand('what is the capital of France') === null);
  check('a reminder past a week is turned down', (await sent('remind me in 3 weeks to stretch')) === null);
} catch (err) {
  console.error(err);
  failures++;
} finally {
  server.closeAllConnections();
  server.close();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll mind checks passed');
process.exit(failures ? 1 : 0);
