// The free mind: a small model that runs on this computer. No key, no account,
// and nothing leaves the machine. The model is downloaded once (from Hugging
// Face) into the app's data folder.
//
// It runs in llama.cpp's llama-server, a separate program shipped with the app,
// not inside Electron: Electron's memory allocator refuses the single large
// block a model of a few GB needs, and crashed the app. The server is started
// when Speak first needs it and stopped after a while unused, so the reaper
// costs no memory while he is quiet. The app talks to it over its local,
// OpenAI-style chat API.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { textCall } from './freetools.js';

// The model, picked with tools/bench-models.mjs (the desktop README has the
// numbers). Qwen3 4B Instruct was the quickest to a finished answer and the
// only fast one that never used an ability when asked a plain question; the
// Qwen3.5 models answered sums by casting spells.
export const MODEL = {
  name: 'Qwen3 4B',
  file: 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
  bytes: 2497281120,
  url: 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
  // Qwen's own settings for this model. Without them llama-server samples at
  // its defaults (temperature 0.8, top-k 40), which wander more.
  sampling: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0 }
};

// Tokens it keeps in view. His tools and instructions alone take about 6,300
// (the tool descriptions are shortened for it: see compactTool), so this leaves
// room for a conversation and a web page read. Its working memory is kept at 8
// bits (below), about 1.2 GB at this length. At 12,288 it had 2,200 tokens of
// chat before it was wiped; with every tool described in full, 480.
const CONTEXT = 16384;
const IDLE_MS = 10 * 60 * 1000; // unused this long, the server is stopped
const MAX_ANSWER = 1200;        // tokens in one answer
const MAX_TOOL_TURNS = 6;
// Said in place of a claim, when he would not make the call that would make it true.
const NOT_DONE = 'I have not done that. The words came, the deed did not. Ask me again, another way.';
const START_MS = 180000;        // a slow disk can take a while to load 2.5 GB

// Where the server ships: next to the app when packaged, in vendor/ when run
// from source (tools/fetch-llama-server.mjs puts it there).
export function serverPath({ packaged, resources, here, platform = process.platform, arch = process.arch }) {
  const exe = platform === 'win32' ? 'llama-server.exe' : 'llama-server';
  return packaged ? path.join(resources, 'llama', exe) : path.join(here, 'vendor', 'llama', platform + '-' + arch, exe);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lastError = (text) => text.trim().split('\n').filter((l) => /error|fail/i.test(l)).pop() || '';

// `model` and `idleMs` are for the tests: a tiny pretend model, a short idle.
// The conversation, cut down to make room: the system prompt and the last few
// exchanges (each user message with everything that followed it), each long
// message shortened. What was said just now is kept; what came before is let go.
export function trimConversation(messages, keep = 2) {
  const users = messages.reduce((at, m, i) => (m.role === 'user' ? [...at, i] : at), []);
  const from = users.length > keep ? users[users.length - keep] : (users[0] ?? messages.length);
  const shorten = (m) => {
    if (m.role === 'tool' && typeof m.content === 'string' && m.content.length > 500) return { ...m, content: m.content.slice(0, 500) + '…' };
    if (m.role !== 'tool' && typeof m.content === 'string' && m.content.length > 1200) return { ...m, content: m.content.slice(0, 1200) + '…' };
    return m;
  };
  return [messages[0], ...messages.slice(from).map(shorten)];
}

export function createFreeMind({ dir, system, tools, server, model = MODEL, idleMs = IDLE_MS }) {
  let proc = null;
  let port = 0;
  let starting = null;
  let stderr = '';
  let idleTimer = null;
  let download = null;     // { done, total, cancel, promise } while downloading
  let messages = [{ role: 'system', content: system }];
  let used = 0;            // tokens the last request took up
  let floor = Infinity;    // the fewest any request took: his instructions and tools, and little else

  const file = () => path.join(dir, model.file);
  const installed = () => {
    try { return fs.statSync(file()).size === model.bytes; } catch { return false; }
  };
  const hasEngine = () => !!server && fs.existsSync(server);

  function status() {
    return {
      name: model.name,
      bytes: model.bytes,
      installed: installed(),
      engine: hasEngine(),
      downloading: download ? { done: download.done, total: download.total } : null,
      loaded: !!proc
    };
  }

  // --- The download ---------------------------------------------------------------
  // Into a .part file, picked up where it stopped if it was cut off. onProgress
  // gets { done, total } in bytes. Resolves true once the model is in place,
  // false if it was stopped.
  function fetchModel(onProgress = () => {}) {
    if (installed()) return Promise.resolve(true);
    if (download) return download.promise;
    const controller = new AbortController();
    download = { done: 0, total: model.bytes, cancel: () => controller.abort() };
    download.promise = (async () => {
      fs.mkdirSync(dir, { recursive: true });
      const part = file() + '.part';
      let have = 0;
      try { have = fs.statSync(part).size; } catch {}
      if (have >= model.bytes) have = 0;
      const res = await fetch(model.url, { headers: have ? { range: 'bytes=' + have + '-' } : {}, signal: controller.signal });
      if (res.status === 200) have = 0; // the server sent it all again
      else if (res.status !== 206) throw new Error('the download server answered ' + res.status);
      const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
      download.done = have;
      onProgress({ done: have, total: model.bytes });
      try {
        for await (const chunk of res.body) {
          if (!out.write(chunk)) await once(out, 'drain');
          download.done += chunk.length;
          onProgress({ done: download.done, total: model.bytes });
        }
      } finally {
        out.end();
        await once(out, 'close');
      }
      const size = fs.statSync(part).size;
      if (size !== model.bytes) throw new Error('the download came out the wrong size (' + size + ' of ' + model.bytes + ' bytes)');
      fs.renameSync(part, file());
      return true;
    })().catch((err) => {
      if (controller.signal.aborted) return false;
      throw err;
    }).finally(() => { download = null; });
    return download.promise;
  }

  function cancelDownload() {
    if (download) download.cancel();
  }

  // --- The server -------------------------------------------------------------------
  function rest() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(stop, idleMs);
  }

  function stop() {
    clearTimeout(idleTimer);
    const p = proc;
    proc = null;
    if (p && p.exitCode === null) p.kill();
  }

  async function start() {
    if (proc) return;
    if (starting) return starting;
    starting = (async () => {
      if (!hasEngine()) throw new Error('my engine is missing from this install');
      port = await freePort();
      const args = [
        '-m', file(), '--host', '127.0.0.1', '--port', String(port),
        // The model's own chat template, which is what knows its tool calls.
        '--jinja', '-c', String(CONTEXT), '-np', '1',
        '-fa', 'on', '--cache-type-k', 'q8_0', '--cache-type-v', 'q8_0',
        // As much as fits on the graphics card, if there is one.
        '-ngl', '99',
        '--no-webui'
      ];
      const libs = path.dirname(server);
      const env = {
        ...process.env,
        LD_LIBRARY_PATH: libs + (process.env.LD_LIBRARY_PATH ? path.delimiter + process.env.LD_LIBRARY_PATH : ''),
        DYLD_LIBRARY_PATH: libs + (process.env.DYLD_LIBRARY_PATH ? path.delimiter + process.env.DYLD_LIBRARY_PATH : '')
      };
      stderr = '';
      const p = spawn(server, args, { env, cwd: libs, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      p.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
      let exited = null;
      p.on('exit', (code, signal) => {
        exited = { code, signal };
        if (proc === p) proc = null;
      });
      p.on('error', (err) => { exited = { error: err.message }; });
      proc = p;
      // Ready once it answers /health; it says 503 while the model loads.
      const until = Date.now() + START_MS;
      for (;;) {
        if (exited) {
          proc = null;
          const why = exited.error || lastError(stderr) || 'it stopped (' + (exited.signal || exited.code) + ')';
          throw new Error('my engine would not start: ' + why);
        }
        try {
          const res = await fetch('http://127.0.0.1:' + port + '/health', { signal: AbortSignal.timeout(2000) });
          if (res.ok) return;
        } catch {}
        if (Date.now() > until) {
          stop();
          throw new Error('my engine took too long to start');
        }
        await wait(250);
      }
    })().finally(() => { starting = null; });
    return starting;
  }

  // --- A turn ---------------------------------------------------------------------
  const asFunction = (t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } });
  const byName = new Map(tools.map((t) => [t.name, asFunction(t)]));
  const allTools = tools.map((t) => byName.get(t.name));
  // The tools for one question: those named, in the order named, or all of them.
  const toolsFor = (names) => (Array.isArray(names) ? names.map((n) => byName.get(n)).filter(Boolean) : allTools);

  // One request, streamed. Calls onText with his words as they come; resolves
  // to { content, calls: [{ id, name, args }] }.
  // aside: messages for this request only, not kept in the conversation.
  async function complete(signal, onText, toolList, choice, aside = []) {
    const res = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: aside.length ? messages.concat(aside) : messages, tools: toolList, stream: true, max_tokens: MAX_ANSWER,
        ...(choice ? { tool_choice: choice } : {}),
        ...(model.sampling || {}),
        stream_options: { include_usage: true }
      }),
      signal
    });
    if (!res.ok) {
      let reason = '';
      try { reason = (await res.json()).error.message; } catch {}
      throw new Error(reason || 'my engine answered ' + res.status);
    }
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    const calls = [];
    const read = (line) => {
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return;
      let part;
      try { part = JSON.parse(data); } catch { return; }
      if (part.usage && Number.isFinite(part.usage.prompt_tokens)) {
        used = part.usage.prompt_tokens + (part.usage.completion_tokens || 0);
        floor = Math.min(floor, part.usage.prompt_tokens);
      }
      const delta = part.choices && part.choices[0] && part.choices[0].delta;
      if (!delta) return;
      if (typeof delta.content === 'string' && delta.content) {
        content += delta.content;
        onText(delta.content);
      }
      for (const tc of delta.tool_calls || []) {
        const i = Number.isInteger(tc.index) ? tc.index : calls.length;
        const call = calls[i] || (calls[i] = { id: tc.id || 'call_' + i, name: '', args: '' });
        if (tc.id) call.id = tc.id;
        if (tc.function && tc.function.name) call.name += tc.function.name;
        if (tc.function && typeof tc.function.arguments === 'string') call.args += tc.function.arguments;
      }
    };
    for await (const chunk of res.body) {
      buffer += decoder.decode(chunk, { stream: true });
      let cut;
      while ((cut = buffer.indexOf('\n')) >= 0) {
        read(buffer.slice(0, cut).trim());
        buffer = buffer.slice(cut + 1);
      }
    }
    read(buffer.trim());
    return { content, calls: calls.filter(Boolean) };
  }

  // One question. onText gets his words as they come; use runs his tools and
  // resolves to their outcome ({ ok, result } or { ok: false, error }). tools
  // names the tools this question gets (freetools.js picks them); left out, it
  // gets every one. force names a tool the first step must call (where the
  // words leave no doubt, freetools.js routeFor): that step is sent only it,
  // and must call it. given is that call's whole input, when the words say it all:
  // then the call is made without asking the model for it. A reply that is only a call written out as text, to one
  // of its tools, is taken as that call (recover: false turns this off); then
  // onRetract is told, so the words already shown can be taken back.
  // owed(said) names the tool he says he used and did not (freetools.js owedTool):
  // the words are taken back and he must call it; if he still does not, he says that
  // nothing was done.
  // Resolves to { text, full } where full means the conversation had grown too
  // long for the model and was started afresh first.
  async function ask(text, { onText, use, signal, tools: names, force = null, given = null, owed = () => null, recover = true, onRetract = () => {} }) {
    clearTimeout(idleTimer);
    await start();
    let full = false;
    if (used > CONTEXT * 0.7) {
      // Make room, keeping the last exchanges; if even those are too much (a long page
      // read), only his instructions.
      messages = trimConversation(messages);
      const kept = messages.slice(1).reduce((n, m) => n + String(m.content || '').length, 0);
      used = (Number.isFinite(floor) ? floor : CONTEXT * 0.3) + Math.round(kept / 3);
      if (used > CONTEXT * 0.5) { messages = messages.slice(0, 1); used = 0; }
      full = true;
    }
    const before = messages.slice();
    const toolList = toolsFor(names);
    const forced = force && byName.get(force);
    messages.push({ role: 'user', content: text });
    let said = '';
    let ran = false;
    let owing = null;
    try {
      for (let turn = 0; turn < MAX_TOOL_TURNS; turn++) {
        const only = turn === 0 ? forced : owing && byName.get(owing);
        const before = said;
        const say = (piece) => { said += piece; onText(piece); };
        let { content, calls } = turn === 0 && forced && given
          ? { content: '', calls: [{ id: 'call_given', name: force, args: JSON.stringify(given) }] }
          : await complete(signal, say, only ? [only] : toolList, only ? 'required' : undefined,
            owing ? [{ role: 'user', content: '[No tool was called, so nothing has been done. Call ' + owing + ' now.]' }] : []);
        if (!calls.length && recover) {
          const written = textCall(content, toolList.map((t) => t.function.name).concat(only ? [only.function.name] : []));
          if (written) {
            calls = [{ id: 'call_text_' + turn, name: written.name, args: written.args }];
            content = '';
            said = before;
            onRetract();
          }
        }
        // He says it is done, and no tool ran.
        if (!calls.length && !ran && !(signal && signal.aborted)) {
          const debt = owed(content);
          if (owing || (debt && byName.has(debt))) {
            if (owing && !debt) { owing = null; } else {
              said = before;
              onRetract();
              if (!owing) { owing = debt; continue; }
              content = NOT_DONE;
              say(content);
            }
          }
        }
        owing = null;
        if (calls.length) ran = true;
        const reply = { role: 'assistant', content };
        if (calls.length) reply.tool_calls = calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.args || '{}' } }));
        messages.push(reply);
        if (!calls.length) break;
        for (const c of calls) {
          let outcome;
          try {
            const input = c.args ? JSON.parse(c.args) : {};
            outcome = await use(c.name, input && typeof input === 'object' ? input : {});
          } catch (err) {
            outcome = { ok: false, error: err instanceof SyntaxError ? 'the arguments were not valid JSON' : String(err.message || err) };
          }
          if (signal && signal.aborted) break;
          messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(outcome.ok ? outcome.result : { error: outcome.error }) });
        }
        if (signal && signal.aborted) break;
      }
      // Hushed: the half-finished exchange is not kept.
      if (signal && signal.aborted) messages = before;
      return { text: said, full };
    } catch (err) {
      messages = before;
      if (signal && signal.aborted) return { text: said, full };
      throw err;
    } finally {
      rest();
    }
  }

  // A command done without the model (oracle.js's quick path) still belongs
  // in its conversation, so it can be asked about later.
  function record(text, reply) {
    messages.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
  }

  return {
    status,
    fetchModel,
    cancelDownload,
    ask,
    record,
    unload: stop,
    // ↺: a new conversation.
    reset() {
      messages = messages.slice(0, 1);
      used = 0;
    }
  };
}
