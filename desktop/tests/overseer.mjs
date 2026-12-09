// The overseer (overseer.js): what he watches and when he speaks, against a
// fake GitHub and a fake job. Plain Node; nothing goes out.
import { createOverseer, checksState, MAX_WATCHES } from '../overseer.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

// --- What checks add up to
check('no checks', checksState([]).state === 'none');
check('all passed', checksState([{ name: 'a', result: 'SUCCESS' }, { name: 'b', result: 'SUCCESS' }]).state === 'passed');
check('one running means running', checksState([{ name: 'a', result: 'SUCCESS' }, { name: 'b', result: 'IN_PROGRESS' }]).state === 'running');
check('a check with no result yet is running', checksState([{ name: 'a', result: '' }]).state === 'running');
const bad = checksState([{ name: 'win', result: 'FAILURE' }, { name: 'win', result: 'SUCCESS' }, { name: 'ci', result: 'IN_PROGRESS' }]);
check('a failure beats a running one, and names the check once', bad.state === 'failed' && bad.failed.join() === 'win', JSON.stringify(bad));

// --- Fakes
const world = {
  pr: { number: 22, title: 'Streaks', state: 'OPEN', mergeable: 'MERGEABLE', checks: [{ name: 'checks', result: 'IN_PROGRESS' }] },
  run: { id: 9, title: 'Checks', status: 'in_progress', result: null, jobs: [{ name: 'windows', result: 'in_progress' }] },
  job: { ok: true, result: { request: 'make the ghosts slower', step: 'the coding agent is making the change', finished: false } },
  fail: false
};
const github = {
  async read(input) {
    if (world.fail) return { ok: false, error: 'GitHub did not answer' };
    if (input.what === 'pr') return { ok: true, result: world.pr };
    if (input.what === 'run') return { ok: true, result: world.run };
    if (input.what === 'overview') return { ok: true, result: { repo: 'me/site', openPullRequests: [{ number: 22 }], latestRuns: [{ conclusion: 'failure', headBranch: 'main', displayTitle: 'Checks' }] } };
    return { ok: false, error: 'no' };
  }
};
const jobStatus = async () => world.job;
const heard = [];
let saved = [];
const make = (load = []) => createOverseer({ github, jobStatus, notify: (e) => heard.push(e), load: () => load, save: (w) => { saved = w; }, now: () => 1e12 });

// --- A pull request
let o = make();
let out = await o.add({ what: 'pr', number: 22 });
check('a pull request is watched, and says how it stands now', out.ok && /checks are running/.test(out.result.now) && o.count() === 1, JSON.stringify(out));
check('a watch is saved', saved.length === 1 && saved[0].kind === 'pr' && saved[0].number === 22);
out = await o.add({ what: 'pr', number: 22 });
check('the same one twice is one', out.ok && out.result.already && o.count() === 1);
let told = await o.tick();
check('no change, nothing said', told.length === 0 && heard.length === 0);
world.pr = { ...world.pr, checks: [{ name: 'checks', result: 'SUCCESS' }, { name: 'windows', result: 'FAILURE' }] };
told = await o.tick();
check('a failing check is told, naming it', told.length === 1 && told[0].level === 'attention' && /checks failed \(windows\)/.test(told[0].text), JSON.stringify(told));
check('and he still watches it', o.count() === 1);
told = await o.tick();
check('the same state is not told twice', told.length === 0);
world.pr = { ...world.pr, checks: [{ name: 'checks', result: 'SUCCESS' }, { name: 'windows', result: 'SUCCESS' }] };
told = await o.tick();
check('green is told, and says it can be merged', told.length === 1 && told[0].level === 'news' && /can be merged/.test(told[0].text), JSON.stringify(told));
world.pr = { ...world.pr, state: 'MERGED' };
told = await o.tick();
check('merged is told, and the watch ends', told.length === 1 && /was merged/.test(told[0].text) && o.count() === 0 && saved.length === 0, JSON.stringify(told));

// A conflict is worth interrupting for.
world.pr = { number: 23, title: 'X', state: 'OPEN', mergeable: 'MERGEABLE', checks: [{ name: 'c', result: 'IN_PROGRESS' }] };
o = make(); await o.add({ what: 'pr', number: 23 });
world.pr = { ...world.pr, mergeable: 'CONFLICTING' };
told = await o.tick();
check('a merge conflict is told', told.length === 1 && told[0].level === 'attention' && /conflict/.test(told[0].text), JSON.stringify(told));

// Already ended when asked.
world.pr = { number: 5, title: 'Old', state: 'MERGED', checks: [] };
o = make();
out = await o.add({ what: 'pr', number: 5 });
check('one that has already ended is not kept', out.ok && out.result.ended && o.count() === 0 && /was merged/.test(out.result.now), JSON.stringify(out));

// --- A CI run
o = make();
world.run = { id: 9, title: 'Checks', status: 'in_progress', result: null, jobs: [{ name: 'windows', result: 'in_progress' }] };
await o.add({ what: 'run', number: 9 });
world.run = { ...world.run, status: 'completed', result: 'failure', jobs: [{ name: 'windows', result: 'failure' }, { name: 'desktop', result: 'success' }] };
told = await o.tick();
check('a finished run is told, with the jobs that failed', told.length === 1 && /failed/.test(told[0].text) && /windows failed/.test(told[0].text) && told[0].level === 'attention' && o.count() === 0, JSON.stringify(told));
o = make();
world.run = { ...world.run, status: 'in_progress', result: null, jobs: [] };
await o.add({ what: 'run', number: 9 });
world.run = { ...world.run, status: 'completed', result: 'success' };
told = await o.tick();
check('a run that passes is news, not a warning', told.length === 1 && told[0].level === 'news' && /passed/.test(told[0].text));

// --- The job
o = make();
world.job = { ok: true, result: { request: 'make the ghosts slower', step: 'the coding agent is making the change', finished: false } };
await o.add({ what: 'job' });
world.job = { ok: true, result: { request: 'make the ghosts slower', step: 'checking the work', finished: false } };
told = await o.tick();
check('the job moving between steps is not worth a word', told.length === 0);
world.job = { ok: true, result: { request: 'make the ghosts slower', step: 'waiting for you in the Terminal', finished: false } };
told = await o.tick();
check('the job waiting for you is told', told.length === 1 && told[0].level === 'attention' && /waiting for you/.test(told[0].text), JSON.stringify(told));
world.job = { ok: true, result: { request: 'make the ghosts slower', step: 'done, and reinstalled', finished: true } };
told = await o.tick();
check('the job finishing is told, and the watch ends', told.length === 1 && /reinstalled/.test(told[0].text) && o.count() === 0);
world.job = { ok: true, result: { request: 'x', step: 'stopped: it failed', finished: true, detail: 'The checks still fail' } };
o = make(); out = await o.add({ what: 'job' });
check('a job that has failed is already over', out.ok && out.result.ended && /checks still fail/.test(out.result.now), JSON.stringify(out));

// --- Refusals
o = make();
check('an unknown kind is refused', !(await o.add({ what: 'repo' })).ok);
check('a pull request needs a number', !(await o.add({ what: 'pr' })).ok && !(await o.add({ what: 'pr', number: -3 })).ok && !(await o.add({ what: 'pr', number: 1.5 })).ok);
check('a repository must be owner/name', !(await o.add({ what: 'pr', number: 1, repo: 'rm -rf /' })).ok);
world.pr = { number: 1, title: 'T', state: 'OPEN', checks: [{ name: 'c', result: 'IN_PROGRESS' }] };
check('another repository is accepted as owner/name', (await o.add({ what: 'pr', number: 1, repo: 'octo/cat' })).ok);
for (let n = 2; n <= MAX_WATCHES; n++) await o.add({ what: 'pr', number: n });
out = await o.add({ what: 'pr', number: 99 });
check('there is a limit to what he watches', !out.ok && /already/.test(out.error) && o.count() === MAX_WATCHES, JSON.stringify(out));
world.fail = true;
o = make();
out = await o.add({ what: 'pr', number: 7 });
check('when GitHub cannot be read, nothing is watched, and it says why', !out.ok && /did not answer/.test(out.error) && o.count() === 0);
world.fail = false;

// --- Trouble while watching: said once
world.pr = { number: 30, title: 'T', state: 'OPEN', mergeable: 'MERGEABLE', checks: [{ name: 'c', result: 'IN_PROGRESS' }] };
o = make(); await o.add({ what: 'pr', number: 30 });
world.fail = true;
const spoken = [];
for (let i = 0; i < 5; i++) spoken.push(...await o.tick());
check('a watch that cannot be read is mentioned once, after three tries', spoken.length === 1 && spoken[0].level === 'trouble', JSON.stringify(spoken));
world.fail = false;
world.pr = { ...world.pr, checks: [{ name: 'c', result: 'SUCCESS' }] };
told = await o.tick();
check('and carries on when it can be read again', told.length === 1 && /all checks passed/.test(told[0].text));

// --- Stopping, listing, remembering
o = make();
world.pr = { number: 40, title: 'T', state: 'OPEN', checks: [{ name: 'c', result: 'IN_PROGRESS' }] };
world.job = { ok: true, result: { request: 'x', step: 'checking the work', finished: false } };
await o.add({ what: 'pr', number: 40 }); await o.add({ what: 'job' });
check('he lists what he watches', o.list().result.watching.length === 2 && o.list().result.watching[0].what === 'PR #40');
check('one can be stopped', o.remove({ what: 'pr', number: 40 }).result.stopped === 1 && o.count() === 1);
check('and all of them', o.remove({ all: true }).result.watching === 0 && saved.length === 0);
const again = make([{ id: 'w1', kind: 'pr', number: 41, label: 'PR #41', last: 'running:', text: 'x' }, { id: 'w2', kind: 'nonsense' }]);
check('what he watched is picked up again after a restart, and junk is not', again.count() === 1);

// --- The overview
world.job = { ok: true, result: { request: 'make the ghosts slower', step: 'waiting for you in the Terminal', finished: false } };
world.pr = { number: 50, title: 'Z', state: 'OPEN', mergeable: 'MERGEABLE', checks: [{ name: 'windows', result: 'FAILURE' }] };
o = make(); await o.add({ what: 'pr', number: 50 }); await o.tick();
out = await o.overview();
check('the overview gathers the job, the watches and his repository', out.ok && out.result.job.step.includes('waiting') && out.result.watching.length === 1 && out.result.repo === 'me/site' && out.result.openPullRequests.length === 1);
check('and says what needs the user', Array.isArray(out.result.needsYou) && out.result.needsYou.some((x) => /waiting for you/.test(x)) && out.result.needsYou.some((x) => /checks failed/.test(x)) && out.result.needsYou.some((x) => /CI run failed on main/.test(x)), JSON.stringify(out.result.needsYou));
world.job = { ok: true, result: { job: 'none: he has not worked on himself yet' } };
o = make();
out = await o.overview();
check('the CI failure on his repository still shows with no job', out.ok && out.result.needsYou.length === 1 && /CI run failed on main/.test(out.result.needsYou[0]), JSON.stringify(out.result.needsYou));
const quiet = createOverseer({ github: { read: async () => ({ ok: true, result: { repo: 'me/site', openPullRequests: [], latestRuns: [] } }) }, jobStatus });
out = await quiet.overview();
check('with nothing wrong, it says nothing needs them', out.ok && out.result.needsYou === 'nothing', JSON.stringify(out.result.needsYou));

console.log(failures ? failures + ' check(s) failed' : 'All overseer checks passed');
process.exit(failures ? 1 : 0);
