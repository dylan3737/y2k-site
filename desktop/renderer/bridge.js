// The desktop app's API (from preload.cjs), or a stand-in so the page also runs
// in a plain browser tab for development and tests.
import * as rules from '../crypt.js';

function browserStandIn() {
  const KEY = 'reaper-companion';
  const read = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  };
  const write = (patch) => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch })); } catch {}
  };
  const listeners = {};
  const listen = (channel) => (fn) => {
    (listeners[channel] = listeners[channel] || []).push(fn);
    return () => { listeners[channel] = listeners[channel].filter((f) => f !== fn); };
  };
  const emit = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
  const stats = { activeSec: 0, focus: 0, caught: 0, reaped: 0 };
  const freeStatus = () => window.__companion.free || { name: 'Qwen3 4B', bytes: 2497281120, installed: false, downloading: null, loaded: false };
  // The crypt, kept in localStorage here; the app keeps it in the main process.
  const crypt = read().crypt ? rules.clean(read().crypt) : rules.fresh();
  const saveCrypt = () => write({ crypt });

  // In a tab the page gets real mouse events, so the cursor comes from them.
  window.addEventListener('mousemove', (e) => emit('cursor', { x: e.clientX, y: e.clientY }));
  // Tests drive the rest through this.
  window.__companion = { emit, stats, read, on: (channel, fn) => listen(channel)(fn), clipboard: '', shot: null,
    // For tests: forget the hourglass streak, so the next glass is not in one.
    endStreak: () => { crypt.streak = { n: 0, at: 0 }; } };

  return {
    desktop: false,
    async state() {
      const s = read();
      // Counted before it is shown, as the app does when it starts.
      const dug = Math.floor(rules.settle(crypt));
      saveCrypt();
      return {
        soul: s.soul ?? 100, best: s.best ?? 0, wander: s.wander ?? true, chatty: s.chatty ?? true,
        ravens: s.ravens || [], hourglass: s.hourglass || null, muted: !!s.muted, greeted: s.greeted || null, guided: !!s.guided, hiddenKinds: s.hiddenKinds || [], today: stats, hasKey: false, brain: s.brain || 'free',
        minions: s.minions !== false, roam: s.roam !== false, doors: window.__companion.doors || [], crypt: { ...rules.view(crypt), dug },
        keys: { come: 'Ctrl+Alt+R', speak: 'Ctrl+Alt+Space' }, platform: 'browser'
      };
    },
    save: write,
    stat(key, n = 1, worth) {
      if (!(key in stats)) return;
      stats[key] += n;
      const { gained, reached } = rules.deed(crypt, key, Number.isFinite(worth) ? worth : n);
      saveCrypt();
      if (gained) emit('crypt', { crypt: rules.view(crypt), gained, reached });
    },
    // Tests stand in for other monitors with window.__companion.crossTo.
    async cross(through) {
      window.__companion.crossed = (window.__companion.crossed || []).concat([through]);
      return window.__companion.crossTo ? window.__companion.crossTo(through) : null;
    },
    async crypt(action = {}) {
      const { reached, ...out } = rules.act(crypt, action);
      if (out.caught) stats.caught += out.caught;
      saveCrypt();
      emit('crypt', { crypt: rules.view(crypt), reached });
      return { ...out, crypt: rules.view(crypt) };
    },
    interactive() {},
    focus() {},
    notify() {},
    capture: async () => window.__companion.shot || null,
    clipboardRead: async () => window.__companion.clipboard,
    clipboardWrite(text) { window.__companion.clipboard = text; },
    // The web and the computer are the app's; the page records what it was asked to do.
    async webSearch(query) { return (window.__companion.reach || {}).search || { ok: true, result: { query, results: [{ title: 'A page', url: 'https://example.com/', snippet: 'Words.' }] } }; },
    async webRead(url) { return { ok: true, result: { url, title: 'A page', text: 'Words on ' + url } }; },
    async openUrl(url) { (window.__companion.opened ||= []).push(url); return { ok: true, result: { opened: url } }; },
    async openApp(name) { (window.__companion.opened ||= []).push('app:' + name); return { ok: true, result: { opened: name } }; },
    async findFiles(query) { return { ok: true, result: { query, files: [{ path: '~/Documents/' + query + '.txt', kind: 'file', modified: '2026-01-01' }] } }; },
    async github(mode, input) {
      const g = window.__companion.github ||= { done: [] };
      if (mode === 'describe') return input.action && (input.title || input.number || input.branch) ? 'Do ' + input.action + (input.number ? ' #' + input.number : '') + '?' : null;
      if (mode === 'act') { g.done.push(input); return { ok: true, result: { done: input.action } }; }
      return { ok: true, result: { pullRequests: [{ number: 7, title: 'A bone hound', branch: 'reaper/bone-hound' }] } };
    },
    async selfWorkJob(action) {
      const job = window.__companion.job || null;
      (window.__companion.jobCalls ||= []).push(action);
      if (action === 'status') return { ok: true, result: job || { job: 'none: he has not worked on himself yet' } };
      if (!job) return { ok: false, error: 'There is no job to ' + action + '.' };
      return { ok: true, result: action === 'cancel' ? { cancelled: job.branch } : action === 'resume' ? { opened: 'Terminal', branch: job.branch } : { undone: job.branch } };
    },
    async selfWork(input) { (window.__companion.selfWork ||= []).push(input); return { ok: true, result: { opened: 'Terminal', engine: input.engine === 'claude' ? 'Claude Code' : 'OpenCode on Qwen3-Coder 30B', branch: 'reaper/test' } }; },
    async spotify(input) { (window.__companion.spotify ||= []).push(input); return { ok: true, result: input.action === 'pause' ? { paused: true } : { playing: input.query ? input.query + ' by Someone' : 'A song by Someone' } }; },
    // A made-up project, for the page tests: three files, one folder.
    async project(action, input = {}) {
      const p = window.__companion.projectState ||= { folder: null, calls: [] };
      p.calls.push({ action, ...input });
      if (action === 'choose') { p.folder = 'shop'; return { ok: true, result: { project: 'shop', git: true } }; }
      // One of their repositories by name: found on this computer, or not (window.__companion.repos says which).
      if (action === 'find') {
        const has = (window.__companion.repos || { still: ['/Users/me/code/still'] })[input.name];
        if (has === undefined && input.name !== 'newrepo') return { ok: false, error: 'None of your repositories is called "' + input.name + '". Ask me to list your repositories.' };
        const folders = has || [];
        p.found = { repo: 'me/' + input.name, folders };
        return { ok: true, result: { repo: 'me/' + input.name, folders, shown: folders.map((f) => f.replace('/Users/me', '~')), cloneInto: '/Users/me/ReaperProjects/' + input.name, shownInto: '~/ReaperProjects/' + input.name } };
      }
      if (action === 'use') { if (!p.found || !p.found.folders.includes(input.folder)) return { ok: false, error: 'That folder is not one I just found.' }; p.folder = p.found.repo.split('/')[1]; return { ok: true, result: { project: p.folder, git: true, repo: p.found.repo } }; }
      if (action === 'clone') { if (!p.found || input.repo !== p.found.repo) return { ok: false, error: 'Ask for the repository first.' }; p.folder = p.found.repo.split('/')[1]; return { ok: true, result: { project: p.folder, git: true, repo: input.repo, copiedTo: '~/ReaperProjects/' + p.folder } }; }
      if (action === 'clear') { p.folder = null; return { ok: true, result: { cleared: true } }; }
      if (action === 'status') return { ok: true, result: p.folder ? { project: p.folder, git: true } : { project: 'none chosen yet: the user can choose a folder' } };
      if (!p.folder) return { ok: false, error: 'No project folder is chosen yet, or it has gone. Use project with action choose.' };
      if (action === 'list') return { ok: true, result: { path: input.path || '.', entries: ['src/', 'package.json  (18 bytes)'] } };
      if (action === 'read') return { ok: true, result: { path: input.path, lines: 2, from: 1, to: 2, text: '1: export const total = 1;\n2: export const tax = 2;\n' } };
      return { ok: true, result: { query: input.query, matches: ['src/cart.js:2: // TODO: tax'] } };
    },
    // A made-up job on a project, for the page tests: what was asked and what was started.
    async sessions() {
      const st = window.__companion.sessionsState ||= { calls: 0 };
      st.calls++;
      return { ok: true, result: { sessions: [{ folder: '~/code/shop', began: 'add a cart page', lastActive: '2 min ago', working: true }, { folder: '~/code/blog', lastActive: '3 h ago', working: false }], working: 1 } };
    },
    async projectWork(action, input = {}) {
      const w = window.__companion.projectWork ||= { calls: [], job: null };
      w.calls.push({ action, ...input });
      const p = window.__companion.projectState;
      if (action === 'status') return { ok: true, result: w.job || { job: 'none: no job has worked on a project yet' } };
      if (action === 'cancel' || action === 'undo') return w.job ? { ok: true, result: { [action === 'cancel' ? 'cancelled' : 'discarded']: w.job.branch } } : { ok: false, error: 'There is no job to ' + action + '.' };
      if (!p || !p.folder) return { ok: false, error: 'No project folder is chosen yet, or it has gone. Use project with action choose.' };
      const big = /redesign|migrate/.test(input.request || '');
      const pick = input.model === 'opus' || big ? { engine: 'claude', model: 'opus', name: 'Claude Opus 5.5', why: 'a large change', cost: 'uses your Claude usage', rung: 3 }
        : /remove|delete/.test(input.request || '') ? { engine: 'claude', model: 'haiku', name: 'Claude Haiku 5.5', why: 'it removes code, which the free mind has been the least dependable at', cost: 'uses your Claude usage', rung: 1 }
          : { engine: 'local', name: 'the free local mind', why: 'a small change; the free mind is enough', cost: 'free, on this computer', rung: 0 };
      const planned = { project: p.folder, where: '~/code/' + p.folder, kind: 'small', files: 2, checks: ['lint', 'test'], next: 'Claude Haiku 5.5', ...pick, ...(input.ci ? { ci: { repo: 'me/shop', number: input.ci.number, title: 'Cart', branch: 'cart-page', failed: ['checks'] } } : {}) };
      if (action === 'plan') return { ok: true, result: planned };
      w.job = { project: p.folder, request: input.request, step: 'the coding agent is making the change', finished: false, branch: 'reaper/test-1', engine: input.engine, model: input.model };
      return { ok: true, result: { opened: 'Terminal', project: p.folder, engine: pick.name, branch: 'reaper/test-1', checks: ['lint', 'test'], status: 'Started, not done.' } };
    },
    // What he watches, made up for the page tests.
    async overseer(action, input = {}) {
      const o = window.__companion.overseerState ||= { watching: [], calls: [] };
      o.calls.push({ action, ...input });
      if (action === 'watch') {
        if (!['pr', 'run', 'job'].includes(input.what)) return { ok: false, error: 'what must be pr, run or job' };
        o.watching.push({ what: input.what === 'job' ? 'the job' : (input.what === 'pr' ? 'PR #' : 'run ') + input.number, now: 'checks are running.' });
        return { ok: true, result: { watching: o.watching[o.watching.length - 1].what, now: 'checks are running.', count: o.watching.length } };
      }
      if (action === 'unwatch') { const n = o.watching.length; o.watching = []; return { ok: true, result: { stopped: n, watching: 0 } }; }
      if (action === 'watching') return { ok: true, result: { watching: o.watching } };
      return { ok: true, result: { watching: o.watching, repo: 'me/site', openPullRequests: [{ number: 7 }], latestRuns: [], needsYou: 'nothing' } };
    },
    async openFile(file, reveal) { (window.__companion.opened ||= []).push((reveal ? 'show:' : 'file:') + file); return { ok: true, result: { opened: file } }; },
    trash: async (paths) => ({ ok: 0, failed: paths.length }),
    pathForFile: () => '',
    setAbilities() {},
    menu() {},
    speak() {
      // As the app answers with nothing to think with: the free mind, or a key, is missing.
      const free = (read().brain || 'free') === 'free';
      setTimeout(() => emit('speech', free
        ? { type: 'error', code: 'free', message: 'Speak thinks in the desktop app.' }
        : { type: 'error', code: 'key', message: 'Speak works in the desktop app.' }), 50);
    },
    speakStop() {},
    speakForget() {},
    setKey: async () => false,
    // Tests set window.__companion.local to stand for Ollama.
    async brain(patch = {}) {
      if (patch.kind) write({ brain: patch.kind });
      const kind = read().brain || 'free';
      const local = kind === 'ollama' ? window.__companion.local || { running: false, models: [], using: null } : null;
      emit('settings', { brain: kind, hasKey: false });
      return { kind, model: null, hasKey: false, local, free: freeStatus() };
    },
    // The free mind's download, pretended: tests set window.__companion.free.
    async freeFetch() {
      const total = 2497281120;
      for (const done of [0.25, 0.6, 1]) {
        await new Promise((r) => setTimeout(r, 40));
        emit('free-progress', { done: done * total, total });
      }
      window.__companion.free = { ...freeStatus(), installed: true };
      emit('free-progress', { finished: true, installed: true });
      return { ok: true, free: freeStatus() };
    },
    freeCancel() {},
    toolResult(id, outcome) { emit('tool-result', { id, outcome }); },
    onCursor: listen('cursor'),
    onAway: listen('away'),
    onCommand: listen('command'),
    onSettings: listen('settings'),
    onCrypt: listen('crypt'),
    onOverseer: listen('overseer'),
    onDoors: listen('doors'),
    onWindows: listen('windows'),
    windowsWanted: (on, fast) => { window.__companion.windowsWanted = on === true; window.__companion.windowsFast = fast === true; },
    onFreeProgress: listen('free-progress'),
    onSpeech: listen('speech'),
    onToolCall: listen('tool-call'),
    onToolCancel: listen('tool-cancel')
  };
}

export const companion = window.companion || browserStandIn();
