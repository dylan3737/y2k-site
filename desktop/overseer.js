// The overseer: what he is watching for the user, and what he says when it
// changes. Three kinds of thing can be watched:
//   pr  : a pull request (its checks, and whether it was merged or closed)
//   run : one CI run (until it completes)
//   job : the job working on himself (it needs you, or it finished)
// Each is read through the readers he is given (GitHub's `read`, the job's
// status), so nothing here talks to the network or the disk itself. A watch is
// dropped once its subject has reached an end (merged, closed, completed,
// finished); the rest are polled by whoever calls tick().
export const MAX_WATCHES = 8;
const KINDS = ['pr', 'run', 'job'];
const FAILING = /^(failure|error|timed_out|cancelled|startup_failure|action_required)$/i;
const PENDING = /^(in_progress|queued|pending|waiting|requested|expected)$/i;

const whole = (n) => (Number.isInteger(n) && n > 0 && n < 1e8 ? n : null);
const named = (s) => /^[\w.-]+\/[\w.-]+$/.test(String(s || '').trim()) ? String(s).trim() : null;

// What the checks on a pull request add up to.
export function checksState(checks) {
  const list = Array.isArray(checks) ? checks : [];
  if (!list.length) return { state: 'none', failed: [] };
  const failed = [...new Set(list.filter((c) => FAILING.test(String(c.result || ''))).map((c) => c.name))];
  if (failed.length) return { state: 'failed', failed };
  if (list.some((c) => !c.result || PENDING.test(String(c.result)))) return { state: 'running', failed: [] };
  return { state: 'passed', failed: [] };
}

export function createOverseer({ github, jobStatus, notify = () => {}, load = () => [], save = () => {}, now = Date.now }) {
  let watches = load().filter((w) => w && KINDS.includes(w.kind)).slice(0, MAX_WATCHES);
  let seq = 0;
  const persist = () => save(watches.map(({ id, kind, repo, number, label, last, text }) => ({ id, kind, repo, number, label, last, text })));

  const labelOf = (w) => w.label;

  // What a watched thing is now: a key that changes when it should be mentioned,
  // a sentence, whether it has ended, and whether it is worth interrupting for.
  async function look(w) {
    if (w.kind === 'job') {
      const out = await jobStatus();
      if (!out.ok) return { error: out.error };
      const r = out.result;
      if (!r.step) return { key: 'none', text: 'There is no job.', ended: true, tell: false };
      const needsYou = /waiting for you/.test(r.step);
      const text = 'The job' + (r.request ? ' (' + r.request + ')' : '') + ': ' + r.step + (r.finished && r.detail ? '. ' + r.detail : '') + '.';
      return { key: r.step, text, ended: !!r.finished, tell: needsYou || !!r.finished, attention: needsYou || /fail|stopped/.test(r.step) };
    }
    const at = { repo: w.repo, number: w.number };
    if (w.kind === 'run') {
      const out = await github.read({ what: 'run', ...at });
      if (!out.ok) return { error: out.error };
      const r = out.result;
      const done = r.status === 'completed';
      const bad = (r.jobs || []).filter((j) => FAILING.test(String(j.result || ''))).map((j) => j.name);
      const text = done
        ? 'CI run ' + (r.title ? '“' + r.title + '” ' : '') + (r.result === 'success' ? 'passed' : (r.result || 'ended')) + (bad.length ? ': ' + bad.join(', ') + ' failed' : '') + '.'
        : 'CI run ' + (r.title ? '“' + r.title + '” ' : '') + 'is ' + String(r.status || 'running').replace(/_/g, ' ') + '.';
      return { key: r.status + ':' + (r.result || ''), text, ended: done, tell: done, attention: done && r.result !== 'success' };
    }
    const out = await github.read({ what: 'pr', ...at });
    if (!out.ok) return { error: out.error };
    const p = out.result;
    const c = checksState(p.checks);
    const title = p.title ? ' “' + String(p.title).slice(0, 50) + '”' : '';
    if (p.state === 'MERGED') return { key: 'merged', text: 'Pull request #' + p.number + title + ' was merged.', ended: true, tell: true };
    if (p.state === 'CLOSED') return { key: 'closed', text: 'Pull request #' + p.number + title + ' was closed without merging.', ended: true, tell: true, attention: true };
    const conflict = p.mergeable === 'CONFLICTING';
    const text = 'Pull request #' + p.number + title + ': ' + ({
      none: 'no checks have run',
      running: 'checks are running',
      passed: 'all checks passed' + (conflict ? '' : p.mergeable === 'MERGEABLE' ? ' and it can be merged' : ''),
      failed: 'checks failed (' + c.failed.slice(0, 3).join(', ') + '); he can try a fix: ask him to fix the CI on #' + p.number
    })[c.state] + (conflict ? (c.state === 'passed' ? ', but' : ' and') + ' it has a merge conflict' : '') + '.';
    // Worth interrupting for: the checks ended, or a conflict appeared.
    return { key: c.state + ':' + (p.mergeable === 'CONFLICTING' ? 'conflict' : ''), text, ended: false, tell: c.state === 'passed' || c.state === 'failed' || p.mergeable === 'CONFLICTING', attention: c.state === 'failed' || p.mergeable === 'CONFLICTING' };
  }

  async function add(input = {}) {
    const kind = String(input.what || '').toLowerCase();
    if (!KINDS.includes(kind)) return { ok: false, error: 'what must be pr, run or job' };
    const repo = input.repo ? named(input.repo) || (/^(own|this|mine)$/i.test(String(input.repo)) ? undefined : null) : undefined;
    if (repo === null) return { ok: false, error: 'repo must be owner/name, or left out for his own repository' };
    const number = kind === 'job' ? undefined : whole(input.number);
    if (kind !== 'job' && !number) return { ok: false, error: 'number must be the ' + (kind === 'pr' ? 'pull request number' : 'run id') };
    if (watches.some((w) => w.kind === kind && w.number === number && w.repo === repo)) return { ok: true, result: { already: true, watching: watches.length } };
    if (watches.length >= MAX_WATCHES) return { ok: false, error: 'He is watching ' + MAX_WATCHES + ' things already: stop one first.' };
    const w = { id: 'w' + now().toString(36) + (++seq), kind, repo, number, last: null, errors: 0,
      label: kind === 'job' ? 'the job' : (kind === 'pr' ? 'PR #' : 'run ') + number + (repo ? ' in ' + repo : '') };
    // The first look says how it stands now. It ends at once if it already has.
    const first = await look(w);
    if (first.error) return { ok: false, error: first.error };
    w.last = first.key;
    w.text = first.text;
    if (!first.ended) { watches.push(w); persist(); }
    return { ok: true, result: { watching: first.ended ? 'nothing more: it has already ended' : labelOf(w), now: first.text, ...(first.ended ? { ended: true } : { count: watches.length }) } };
  }

  function remove(input = {}) {
    const before = watches.length;
    if (input.all) watches = [];
    else {
      const kind = String(input.what || '').toLowerCase();
      const number = whole(input.number);
      watches = watches.filter((w) => !(w.kind === kind && (kind === 'job' || w.number === number)));
    }
    persist();
    return { ok: true, result: { stopped: before - watches.length, watching: watches.length } };
  }

  const list = () => ({ ok: true, result: { watching: watches.map((w) => ({ what: labelOf(w), now: w.text || null })) } });

  // One round: look at everything watched, and say what changed. Returns the
  // events told. A watch that cannot be read three times running is mentioned
  // once, and carried on with.
  async function tick() {
    const told = [];
    for (const w of [...watches]) {
      let seen;
      try { seen = await look(w); } catch (err) { seen = { error: String((err && err.message) || err) }; }
      if (seen.error) {
        w.errors = (w.errors || 0) + 1;
        if (w.errors === 3) { const e = { id: w.id, text: 'He cannot read ' + labelOf(w) + ' just now: ' + String(seen.error).slice(0, 120), level: 'trouble' }; told.push(e); notify(e); }
        continue;
      }
      w.errors = 0;
      w.text = seen.text;
      if (w.last !== seen.key) {
        w.last = seen.key;
        if (seen.tell) { const e = { id: w.id, text: seen.text, level: seen.attention ? 'attention' : 'news' }; told.push(e); notify(e); }
      }
      if (seen.ended) watches = watches.filter((x) => x.id !== w.id);
    }
    persist();
    return told;
  }

  // One answer for "what's running?": the job, what he watches, the pull requests
  // and CI runs of his repository, and what needs the user.
  async function overview(input = {}) {
    const job = await jobStatus();
    const repo = await github.read({ what: 'overview', repo: input.repo });
    const out = { job: job.ok ? job.result : undefined, watching: list().result.watching };
    if (repo.ok) {
      out.repo = repo.result.repo;
      out.openPullRequests = repo.result.openPullRequests;
      out.latestRuns = repo.result.latestRuns;
    } else {
      out.github = repo.error;
    }
    const needs = [];
    if (job.ok && job.result.step && /waiting for you/.test(job.result.step)) needs.push('The job is waiting for you in the Terminal.');
    if (job.ok && job.result.step && /stopped|fail/.test(job.result.step) && job.result.kept) needs.push('The job stopped; its changes are kept (he can carry it on, or cancel it).');
    for (const w of watches) if (/failed|conflict|closed without/.test(w.text || '')) needs.push(w.text);
    for (const r of repo.ok && Array.isArray(repo.result.latestRuns) ? repo.result.latestRuns : []) {
      if (r.conclusion === 'failure') needs.push('A CI run failed on ' + r.headBranch + ': ' + r.displayTitle + '.');
    }
    out.needsYou = needs.length ? needs : 'nothing';
    return { ok: true, result: out };
  }

  return { add, remove, list, tick, overview, count: () => watches.length };
}
