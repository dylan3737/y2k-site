// Speak's conversation loop against a fake Messages API that streams a tool
// call, then an answer. Plain Node: no Electron and no real API calls.
import { createServer } from 'node:http';
import { createOracle, selfChange, projectChange, workOn, ciChange, compactTool, looksSecret, TOOL_DEFS } from '../oracle.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

const sse = (events) => events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`).join('');
const start = (id) => ['message_start', { message: { id, type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } } }];
const end = (reason) => [['message_delta', { delta: { stop_reason: reason }, usage: { output_tokens: 5 } }], ['message_stop', {}]];

const TOOL_TURN = sse([
  start('msg_1'),
  ['content_block_start', { index: 0, content_block: { type: 'text', text: '' } }],
  ['content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'A raven, then.' } }],
  ['content_block_stop', { index: 0 }],
  ['content_block_start', { index: 1, content_block: { type: 'tool_use', id: 'toolu_1', name: 'send_raven', input: {} } }],
  ['content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '{"text":"Check the oven",' } }],
  ['content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '"minutes":20}' } }],
  ['content_block_stop', { index: 1 }],
  ...end('tool_use')
]);
const TEXT_TURN = sse([
  start('msg_2'),
  ['content_block_start', { index: 0, content_block: { type: 'text', text: '' } }],
  ['content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'It flies at ' } }],
  ['content_block_delta', { index: 0, delta: { type: 'text_delta', text: '3:20.' } }],
  ['content_block_stop', { index: 0 }],
  ...end('end_turn')
]);
const REFUSAL_TURN = sse([start('msg_3'), ...end('refusal')]);

const requests = [];
let script = [];
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    requests.push({ url: req.url, headers: req.headers, body: JSON.parse(body) });
    const next = script.shift();
    if (next === 'hang') {
      // Starts the stream, then says nothing until the client gives up.
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(sse([start('msg_h'), ['content_block_start', { index: 0, content_block: { type: 'text', text: '' } }]]));
      res.on('close', () => res.end());
      return;
    }
    if (next === 'broke' || next === 'bad') {
      res.writeHead(400, { 'content-type': 'application/json' });
      const message = next === 'broke'
        ? 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'
        : 'messages.0.content: something is wrong';
      return res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message } }));
    }
    if (next === 401) {
      res.writeHead(401, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(next);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;

const toolCalls = [];
const notes = [{ id: 'm1', text: 'Name is Sam' }];
const memory = {
  list: () => notes,
  add(text) { const n = { id: 'm' + (notes.length + 1), text }; notes.push(n); return n; },
  remove(id) { const i = notes.findIndex((n) => n.id === id); if (i < 0) return false; notes.splice(i, 1); return true; }
};
let toolAnswer = { ok: true, result: { id: 'r1', due: '3:20 PM' } };
const oracle = createOracle({
  getKey: () => 'sk-ant-test',
  memory,
  runTool: async (name, input, signal) => {
    toolCalls.push({ name, input });
    // 'wait' stands for a permission question nobody answers.
    if (toolAnswer === 'wait') {
      return new Promise((resolve) => signal.addEventListener('abort', () => resolve({ ok: false, error: 'Stopped by the user.' })));
    }
    return toolAnswer;
  }
});

// A turn that calls one tool with the given input.
const toolTurn = (name, json) => sse([
  start('msg_t'),
  ['content_block_start', { index: 0, content_block: { type: 'tool_use', id: 'toolu_x', name, input: {} } }],
  ['content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: json } }],
  ['content_block_stop', { index: 0 }],
  ...end('tool_use')
]);

function ask(text) {
  const events = [];
  return new Promise((resolve) => {
    oracle.ask(text, (e) => {
      events.push(e);
      if (e.type === 'done' || e.type === 'error') resolve(events);
    });
  });
}

try {
  script = [TOOL_TURN, TEXT_TURN];
  let events = await ask('remind me to check the oven in 20 minutes');
  const text = events.filter((e) => e.type === 'delta').map((e) => e.text).join('');
  check('his words stream through', text === 'A raven, then.It flies at 3:20.', text);
  check('the tool runs with the parsed input', toolCalls.length === 1 && toolCalls[0].name === 'send_raven' &&
    toolCalls[0].input.text === 'Check the oven' && toolCalls[0].input.minutes === 20, JSON.stringify(toolCalls));
  check('the page hears about the spell', events.some((e) => e.type === 'tool' && e.name === 'send_raven'));
  check('the turn ends with done', events[events.length - 1].type === 'done');

  const first = requests[0];
  check('it asks the Messages API', first.url.startsWith('/v1/messages'), first.url);
  check('it uses Claude Haiku 5.5 at low effort', first.body.model === 'claude-haiku-5-5' && first.body.output_config.effort === 'low');
  check('it sends no fallbacks (Haiku has none)', !('fallbacks' in first.body) && !first.headers['anthropic-beta']);
  check('it sends no sampling parameters', !('temperature' in first.body) && !('top_p' in first.body) && !('top_k' in first.body));
  check('the opening message carries what he remembers', first.body.messages[0].content.includes('m1: Name is Sam'));
  check('it streams', first.body.stream === true);
  check('every tool streams its input', first.body.tools.every((t) => t.eager_input_streaming === true));
  check('the time leads the question', /^\[.+\]/.test(first.body.messages[0].content) && first.body.messages[0].content.endsWith(' remind me to check the oven in 20 minutes'));
  const second = requests[1].body.messages;
  check('the tool result goes back on the next request', second.length === 3 && second[2].content[0].type === 'tool_result' &&
    second[2].content[0].tool_use_id === 'toolu_1');
  check('his full reply is kept, tool call included', second[1].role === 'assistant' && second[1].content.some((b) => b.type === 'tool_use'));

  // The conversation carries on.
  script = [TEXT_TURN];
  await ask('thanks');
  check('the next question carries the conversation', requests[2].body.messages.length === 5);

  // A refusal resets the conversation.
  script = [REFUSAL_TURN];
  events = await ask('something refused');
  check('a refusal is reported', events.some((e) => e.type === 'error' && e.code === 'refusal'));
  script = [TEXT_TURN];
  await ask('hello again');
  check('a refused question is dropped and the rest kept', requests[4].body.messages.length === 7 &&
    requests[4].body.messages[6].content.endsWith('hello again'));

  // A bad key asks for a new one, and leaves the history as it was.
  script = [401];
  events = await ask('are you there');
  check('a refused key asks for a new one', events.some((e) => e.type === 'error' && e.code === 'key'));
  script = [TEXT_TURN];
  await ask('now?');
  check('a failed question is not kept', requests[requests.length - 1].body.messages.length === 9);

  // A 400 says why, in the API's words, and an empty account says so plainly.
  script = ['broke'];
  events = await ask('anyone home');
  const broke = events.find((e) => e.type === 'error');
  check('an account with no credit is named as such', broke && broke.code === 'credit' && /out of credit/.test(broke.message), JSON.stringify(broke));
  script = ['bad'];
  events = await ask('again');
  const bad = events.find((e) => e.type === 'error');
  check('any other 400 shows the API\'s reason', bad && bad.code === 'api' && bad.message.includes('something is wrong'), JSON.stringify(bad));

  // Memory runs here, not in the page.
  oracle.forget();
  toolCalls.length = 0;
  script = [toolTurn('remember', '{"note":"Likes tea"}'), TEXT_TURN];
  await ask('I like tea');
  check('remember keeps a note without the page', notes.some((n) => n.text === 'Likes tea') && toolCalls.length === 0);
  script = [toolTurn('forget_memory', '{"id":"m1"}'), TEXT_TURN];
  await ask('forget my name');
  check('forget_memory removes it', !notes.some((n) => n.id === 'm1'));

  // The engine and model a small model fills in are not what the user asked for.
  script = [toolTurn('project_work', '{"action":"plan","request":"rename the label on the button","engine":"local","model":"opus"}'), TEXT_TURN];
  toolCalls.length = 0;
  await ask('rename the label on the button in my project');
  check('an engine and model the model made up are dropped from a project job', toolCalls[0] && toolCalls[0].name === 'project_work' && !('engine' in toolCalls[0].input) && !('model' in toolCalls[0].input) && toolCalls[0].input.request === 'rename the label on the button', JSON.stringify(toolCalls[0]));
  script = [toolTurn('project_work', '{"action":"plan","request":"rename the label on the button","model":"opus"}'), TEXT_TURN];
  toolCalls.length = 0;
  await ask('rename the label on the button in my project, with opus');
  check('one the user named is kept', toolCalls[0] && toolCalls[0].input.model === 'opus', JSON.stringify(toolCalls[0]));
  script = [toolTurn('project_work', '{"action":"plan","request":"rename the label on the button","engine":"local"}'), TEXT_TURN];
  toolCalls.length = 0;
  await ask('rename the label on the button in my project, free mind please');
  check('there is one coding engine now: even a free mind they ask for is not passed on as one', toolCalls[0] && !('engine' in toolCalls[0].input), JSON.stringify(toolCalls[0]));

  // Secrets are not kept, and one kept before this check is never shown to a mind.
  check('a PIN, a password, a key and a card number look like secrets', ['My pin is 1379', 'the password is hunter2', 'my API key is sk-ant-abc', 'card number 4111 1111 1111 1111', 'ssn 123-45-6789',
    'my recovery code for the account is 123456', 'Wi-Fi passphrase: moon'].every(looksSecret));
  check('a name, a taste, a gate code and a plan do not', ['Name is Sam', 'Likes tea', 'The gate code is 4411', 'Works Fridays', 'Sister is called Anna', 'The demo is Monday'].every((t) => !looksSecret(t)));
  script = [toolTurn('remember', '{"note":"My pin is 1379"}'), TEXT_TURN];
  const before = notes.length;
  await ask('remember my pin is 1379');
  check('remember refuses a secret, and keeps nothing', notes.length === before && !notes.some((n) => /1379/.test(n.text)));
  notes.push({ id: 'old', text: 'My pin is 1379 with the password to hide it' });
  oracle.forget();
  requests.length = 0;
  script = [TEXT_TURN];
  await ask('hello');
  const sentOut = JSON.stringify(requests[0].body.messages);
  check('a secret kept before is not sent to the model, but other notes are', !/1379|password/.test(sentOut) && /What you remember about the user/.test(sentOut) && /Likes tea/.test(sentOut), sentOut.slice(0, 300));
  check('and the model is told to use notes only when they bear on the question', /never recite them/.test(sentOut));
  notes.splice(notes.findIndex((n) => n.id === 'old'), 1);

  // Look: the picture goes back as an image block.
  toolAnswer = { ok: true, result: { seen: 'the screen, attached' }, image: 'data:image/jpeg;base64,QUJD' };
  script = [toolTurn('look_at_screen', '{}'), TEXT_TURN];
  await ask('what is on my screen');
  const sent = requests[requests.length - 1].body.messages.at(-1).content[0];
  const image = Array.isArray(sent.content) && sent.content.find((b) => b.type === 'image');
  check('a picture goes to the model as an image', !!image && image.source.media_type === 'image/jpeg' && image.source.data === 'QUJD');
  toolAnswer = { ok: true, result: {}, image: 'javascript:alert(1)' };
  script = [toolTurn('look_at_screen', '{}'), TEXT_TURN];
  await ask('again');
  const plain = requests[requests.length - 1].body.messages.at(-1).content[0];
  check('anything but an image data URL is not sent as one', typeof plain.content === 'string');

  // ↺ in the middle of an answer leaves a clean conversation behind.
  script = [TEXT_TURN];
  await ask('one');
  script = ['hang'];
  const forgotten = [];
  const pending = new Promise((resolve) => {
    oracle.ask('two', (e) => { forgotten.push(e); });
    setTimeout(resolve, 300);
  });
  await pending;
  oracle.forget();
  script = [TEXT_TURN];
  await ask('three');
  const fresh = requests[requests.length - 1].body.messages;
  check('after ↺ mid-answer the next question starts clean', fresh.length === 1 && !fresh.some((m) => m == null), JSON.stringify(fresh.map((m) => m && m.role)));
  await new Promise((r) => setTimeout(r, 200));
  check('the forgotten answer says nothing more', !forgotten.some((e) => e.type === 'error' || e.type === 'done'), JSON.stringify(forgotten));

  // Hush while a permission question waits: he stops at once, and can be asked again.
  toolAnswer = 'wait';
  script = [toolTurn('look_at_screen', '{}')];
  const requestsBefore = requests.length;
  const hushed = new Promise((resolve) => {
    oracle.ask('look', (e) => { if (e.type === 'error' || e.type === 'done') resolve(e); });
  });
  // Wait for his request to reach the server (on a busy machine that takes a while), then a moment for the question to be asked.
  for (let i = 0; i < 100 && requests.length === requestsBefore; i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 300));
  oracle.stop();
  const ended = await Promise.race([hushed, new Promise((r) => setTimeout(() => r('timeout'), 2000))]);
  check('Hush ends a turn waiting on permission', ended !== 'timeout' && ended.code === 'stopped', JSON.stringify(ended));
  toolAnswer = { ok: true, result: {} };
  script = [TEXT_TURN];
  events = await ask('next');
  check('he can be asked again right after', events.some((e) => e.type === 'done'), JSON.stringify(events).slice(0, 300));
  const after = requests[requests.length - 1].body.messages;
  check('the hushed exchange is not kept', after.length === 3 && after[2].content.endsWith(' next'), String(after.length));
} catch (err) {
  console.error(err);
  failures++;
} finally {
  server.close();
}

// --- Working on himself, with a small mind -------------------------------------------
{
  // "work on still": a repository by name, and what else they said.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check('"work on NAME" gives the name and what else was said', same(workOn('work on still'), { name: 'still', rest: '' }) && same(workOn('can you work on still, add a feature'), { name: 'still', rest: 'add a feature' }) &&
    same(workOn("let's work in my ruinborne repo"), { name: 'ruinborne', rest: '' }) && same(workOn('Please work on still and add a dark mode toggle to the header.'), { name: 'still', rest: 'add a dark mode toggle to the header' }) &&
    same(workOn('I want to change my still app'), { name: 'still', rest: '' }) && same(workOn('hey reaper, work on site: fix the footer'), { name: 'site', rest: 'fix the footer' }));
  check('a quoted name, or one with a full stop after it, is still the name', same(workOn("work on 'still', add a feature"), { name: 'still', rest: 'add a feature' }) && same(workOn('work on "still"'), { name: 'still', rest: '' }) &&
    same(workOn('work on `still`'), { name: 'still', rest: '' }) && same(workOn('work on still.'), { name: 'still', rest: '' }) && same(workOn('work on “still”: fix the footer'), { name: 'still', rest: 'fix the footer' }) &&
    same(workOn("let's work in my 'ruinborne' repo"), { name: 'ruinborne', rest: '' }));
  check('"fix the CI on #25" names the pull request', ciChange('fix the CI on #25') === 25 && ciChange('can you fix the failing checks on pull request 7?') === 7 && ciChange('the build failed on PR #12, please fix it') === 12 && ciChange('fix the tests in pr 3') === 3);
  check('and other talk about CI or fixing is not that', [ciChange('fix the footer on #25'), ciChange('is CI passing on #25?'), ciChange('fix the CI'), ciChange('fix the CI on yourself #3'), ciChange('watch the checks on #25')].every((x) => x === null));
  check('words that are not names are not', ['work on yourself', 'work on it', 'work on my homework', 'work on this', 'work on something', 'what is the weather', 'I work on Fridays', 'tell me about still'].every((t) => workOn(t) === null));
  // A plain request to change the user's project is known, and little else is.
  check('a plain request to change their project is known', projectChange('add a dark mode toggle to my project') === 'add a dark mode toggle to my project' &&
    projectChange('Can you create hello-reaper.js in the hello-world folder?') === 'create hello-reaper.js in the hello-world folder' &&
    projectChange('please fix the crash in the cart code in my repo') === 'fix the crash in the cart code in my repo' && projectChange('remove the old banner from my project') === 'remove the old banner from my project' &&
    projectChange('create a hello world personalized for you, reaper in the hello-world folder') !== null);
  check('questions, GitHub things, and "for me" are not', projectChange('what is in my project folder?') === null && projectChange('create a pull request for my project') === null &&
    projectChange('open an issue in my repo') === null && projectChange('make me a list of the files in my project') === null && projectChange('create a new repo') === null &&
    projectChange('how do I add tests to my project?') === null && projectChange('add a button to your ring') === null && projectChange('open my project') === null);
  check('it needs a project, repo or folder named', projectChange('add a dark mode toggle') === null && projectChange('fix the crash') === null);
  check('a request to change himself still is his own', selfChange('add a button to your ring') !== null && projectChange('add a button to your ring') === null);
  // The tools the free mind is given are shortened, and say the same things.
  const whole = JSON.stringify(TOOL_DEFS).length;
  const short = JSON.stringify(TOOL_DEFS.map((t) => compactTool(t))).length;
  check('the free mind\'s tools are much shorter', short < whole * 0.7, whole + ' -> ' + short);
  check('but keep every tool, its name and its choices', TOOL_DEFS.every((t) => compactTool(t).name === t.name && JSON.stringify(compactTool(t).input_schema.required) === JSON.stringify(t.input_schema.required)) &&
    JSON.stringify(compactTool(TOOL_DEFS.find((t) => t.name === 'project_work')).input_schema.properties.action.enum) === JSON.stringify(['plan', 'start', 'status', 'cancel', 'undo']));
  check('and a short description is left as it is', compactTool({ name: 'x', description: 'Do it.', input_schema: { type: 'object', properties: {} } }).description === 'Do it.');
  check('a plain request to change himself is known', selfChange('can you make your ghosts slower?') === 'make your ghosts slower' &&
    selfChange('remove the soul meter') === 'remove the soul meter' && selfChange('hide the soul meter') === 'hide the soul meter' && selfChange('Can you get rid of the dragon?') === 'get rid of the dragon' && selfChange('move your ring to the left') === 'move your ring to the left' && selfChange('Please make the ghosts bigger.') === 'make the ghosts bigger' &&
    selfChange('give yourself a hat') === 'give yourself a hat' && selfChange('work on yourself: make the ghosts slower') === 'make the ghosts slower');
  check('everyday things are not', ['turn off your music', 'turn your music off', 'what is your name', 'make me a list of your abilities',
    'drop me a note about the dragon', 'give your dragon a snail', 'remind me to fix your code', 'work on yourself'].every((t) => selfChange(t) === null));
  const calls = [];
  const sleepy = { status: () => ({ installed: true }), reset() {}, chat: () => { throw new Error('the model was asked'); } };
  const o = createOracle({ getKey: () => null, getBrain: () => ({ kind: 'free', model: null }), freeMind: sleepy, memory: { list: () => [] },
    runTool: async (name, input) => { calls.push({ name, input }); return { ok: true, result: { branch: 'reaper/make-your-ghosts-slower' } }; } });
  const events = await new Promise((resolve) => { const ev = []; o.ask('can you make your ghosts slower?', (e) => { ev.push(e); if (e.type === 'done' || e.type === 'error') resolve(ev); }); });
  const said = events.filter((e) => e.type === 'delta').map((e) => e.text).join('');
  check('with the free mind, it starts the job itself, not leaving it to the model', calls.length === 1 && calls[0].name === 'work_on_myself' &&
    calls[0].input.request === 'make your ghosts slower' && !('engine' in calls[0].input) && /begun/.test(said) && events.at(-1).type === 'done', JSON.stringify({ calls, said }));
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll oracle checks passed');
process.exit(failures ? 1 : 0);
