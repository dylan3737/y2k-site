// Working on a project (projectwork.js): which engine a job gets, and the job
// itself, run for real in bash against a throwaway git repository with a fake
// `claude`. What matters most: the user's own branch and files are never lost.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import * as pw from '../projectwork.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + String(detail).slice(0, 300) + ')' : ''}`);
  if (!ok) failures++;
}

// --- What kind of job
const kinds = [
  ['fix the crash when the cart is empty', 'debug'], ['the login is broken', 'debug'], ['remove the old banner', 'removal'], ['hide the footer', 'removal'],
  ['refactor the payment code', 'refactor'], ['migrate to TypeScript', 'large'], ['redesign the whole checkout', 'large'], ['fix the typo in the readme', 'small'],
  ['rename the label on the button', 'small'], ['add a dark mode toggle to the settings page with a saved preference', 'feature'], ['add a ping', 'feature'], ['tidy it', 'small']
];
for (const [text, want] of kinds) check('"' + text + '" is a ' + want, pw.kindOf(text) === want, pw.kindOf(text));

// --- Which Claude model (Claude Code does every job: there is no local coding model)
const found = (n) => () => ({ ok: true, result: { matches: Array.from({ length: n }, (_, i) => 'src/f' + i + '.js:1: x') } });
const both = { claude: true };
const pick = (req, o = {}) => pw.plan(req, { folder: undefined, have: both, ...o });
const withFiles = (req, n, o = {}) => pw.plan(req, { folder: os.tmpdir(), find: found(n), have: both, ...o });
let p = withFiles('rename the label on the button', 1);
check('a small change gets Haiku, the bottom rung', p.ok && p.engine === 'claude' && p.model === 'haiku' && p.rung === 0 && /Claude usage/.test(p.cost), JSON.stringify(p));
check('and nothing is offered as free or local', !/free|local/.test(JSON.stringify(p)), JSON.stringify(p));
p = withFiles('add a caching layer for the product list', 2);
check('a feature in a few files gets Haiku', p.model === 'haiku' && /few places/.test(p.why));
p = withFiles('add a caching layer for the product list', 9);
check('a feature across many files gets Haiku', p.engine === 'claude' && p.model === 'haiku' && /usage/.test(p.cost), JSON.stringify(p));
p = withFiles('remove the old banner', 1);
check('removing code gets Haiku, saying why', p.model === 'haiku' && /removes code/.test(p.why), p.why);
p = withFiles('fix the crash when the cart is empty', 2);
check('a bug in few files gets Haiku', p.model === 'haiku');
p = withFiles('fix the crash when the cart is empty', 12);
check('a bug in many files gets Sonnet', p.model === 'sonnet');
p = withFiles('refactor the payment code', 5);
check('a refactor of a few files gets Haiku', p.model === 'haiku');
p = withFiles('refactor the payment code', 20);
check('a refactor of many gets Sonnet', p.model === 'sonnet');
p = withFiles('redesign the whole checkout flow', 3);
check('a large change gets Opus, and says it costs the most', p.model === 'opus' && /most/.test(p.why), JSON.stringify(p));
check('the next rung up is named', withFiles('rename the label', 1).next === 'Claude Sonnet 5.5' && p.next === null);
check('the ladder is the three Claude models', JSON.stringify(pw.LADDER.map((r) => r.model)) === '["haiku","sonnet","opus"]');
// Learning
const v = pw.LADDER_VERSION;
const failedTwice = [{ kind: 'removal', rung: 0, ok: false, v }, { kind: 'removal', rung: 0, ok: false, v }, { kind: 'removal', rung: 0, ok: true, v }];
p = withFiles('remove the old banner', 1, { history: failedTwice });
check('a rung that failed twice of the last three starts one higher', p.model === 'sonnet' && /failed on jobs like this/.test(p.why), JSON.stringify(p));
p = withFiles('remove the old banner', 1, { history: [{ kind: 'small', rung: 0, ok: false, v }, { kind: 'small', rung: 0, ok: false, v }] });
check('and only for the same kind', p.model === 'haiku');
p = withFiles('remove the old banner', 1, { history: [{ kind: 'removal', rung: 0, ok: false }, { kind: 'removal', rung: 0, ok: false }] });
check('a history from before the free mind left the ladder is not learned from', p.model === 'haiku', JSON.stringify(p));
check('outcomes are recorded with the ladder they were on', pw.record([], { kind: 'small', rung: 0, ok: true }).at(-1).v === v);
check('outcomes are kept, at most 30', pw.record(Array.from({ length: 40 }, () => ({ kind: 'a', rung: 0, ok: true })), { kind: 'b', rung: 1, ok: false }).length === 30);
// What the user names wins
p = withFiles('rename the label on the button', 1, { ask: { model: 'opus' } });
check('a named model wins', p.model === 'opus' && /you asked for/.test(p.why));
p = withFiles('redesign the whole checkout flow', 3, { ask: { engine: 'local' } });
check('an engine from an older habit changes nothing', p.model === 'opus', JSON.stringify(p));
// What is installed
p = withFiles('remove the old banner', 1, { have: { claude: false } });
check('without Claude Code there is nothing to do the work, and it says so', !p.ok && /Claude Code is not installed/.test(p.error), JSON.stringify(p));
check('an empty request is refused', !pick('  ').ok);
for (const v of ['add a feature', 'make it better', 'fix it', 'improve the project', 'fix the bug', 'do something', 'please add a new feature']) check('"' + v + '" says nothing to change, and asks what', pw.vague(v) && !pick(v).ok && /does not say what to change/.test(pick(v).error));
for (const v of ['add a dark mode toggle', 'refactor the payment code', 'remove the old banner', 'add tests for the cart', 'add a search box to the header', 'fix the crash when the cart is empty']) check('"' + v + '" is a request', !pw.vague(v));

// --- Checks
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-pw-')));
const proj = (name, scripts) => {
  const dir = path.join(root, name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, scripts }));
  return dir;
};
const ok = 'node -e "process.exit(0)"';
check('checks are the lint, typecheck and test scripts, quick ones first',
  pw.detectChecks(proj('a', { test: ok, lint: ok, tsc: ok })).map((c) => c.name).join() === 'lint,typecheck,test');
check('npm\'s empty test script is not a check', pw.detectChecks(proj('b', { test: 'echo "Error: no test specified" && exit 1' })).length === 0);
check('no package.json, no checks', pw.detectChecks(path.join(root, 'nothing')).length === 0);
check('a script name with shell in it is not run', pw.detectChecks(proj('c', { 'lint;rm -rf ~': ok })).length === 0);

// --- The script is valid bash, in every shape
const base = { folder: '/p', name: 'shop', branch: 'reaper/x-1', promptFile: '/p.txt', logs: '/l', statusFile: '/s', kind: 'small', rung: 0 };
for (const checks of [[], [{ name: 'lint', cmd: 'npm run lint --silent', fast: true }, { name: 'test', cmd: 'npm test --silent', fast: false }]]) {
  const file = path.join(root, 'shape.sh');
  fs.writeFileSync(file, pw.script({ ...base, claudeModel: 'sonnet', checks }));
  let valid = true;
  try { execFileSync('bash', ['-n', file]); } catch { valid = false; }
  check('the script is valid bash' + (checks.length ? ' with checks' : ' without'), valid);
}
const text = pw.script({ ...base, claudeModel: 'haiku', checks: [{ name: 'lint', cmd: 'npm run lint --silent', fast: true }] });
check('it refuses a project with uncommitted changes', /git status --porcelain/.test(text) && /changes that are not committed/.test(text));
check('it works on a branch of its own and never pushes, merges or resets', /git switch -q -c "\$BRANCH"/.test(text) && !/git push|git merge|reset --hard|clean -f/.test(text));
check('Claude Code does the job, and nothing of a local coding model is left', /claude --model haiku "\$1"/.test(text) && !/opencode|llama-server|Qwen3-Coder|SERVER_PID|coding mind/i.test(text));
check('failed checks go back to the agent only when the user says so', /ask "The checks fail\. Hand them back to the agent to fix\?"/.test(text));
check('the request never enters the script itself', !pw.script({ ...base, checks: [] }).includes('$(rm'));

// --- The job, in real bash
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
function makeRepo(name, { scripts = { lint: ok, test: ok }, dirty = false } = {}) {
  const dir = proj(name, scripts);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'T'); git(dir, 'config', 'user.email', 't@t');
  fs.writeFileSync(path.join(dir, 'app.js'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'base');
  if (dirty) fs.writeFileSync(path.join(dir, 'mine.txt'), 'my own unsaved work\n');
  return dir;
}
// A fake claude: what it does on each call is a shell snippet per call.
function fakeClaude(calls) {
  const bin = fs.mkdtempSync(path.join(root, 'bin-'));
  const counter = path.join(bin, 'n');
  fs.writeFileSync(counter, '0');
  fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/bash\nn=$(( $(cat "' + counter + '") + 1 )); echo $n > "' + counter + '"\ncase $n in\n' +
    calls.map((c, i) => (i + 1) + ') ' + c + ' ;;').join('\n') + '\n*) ;;\nesac\n', { mode: 0o755 });
  return bin;
}
async function job(dir, calls, answers, request = 'add a second constant', from) {
  const bin = fakeClaude(calls);
  const dataDir = fs.mkdtempSync(path.join(root, 'data-'));
  let script = null;
  const out = await pw.start({ request, folder: dir, model: 'haiku', kind: 'feature', rung: 1, dataDir, from, open: async (f) => { script = f; return { ok: true }; } });
  if (!out.ok) return { out, dataDir };
  const ran = spawnSync('bash', [script], { cwd: dir, input: answers, encoding: 'utf8', env: { ...process.env, PATH: bin + ':' + process.env.PATH_BEFORE, GIT_TERMINAL_PROMPT: '0' } });
  const statusFile = path.join(dataDir, 'project-work', fs.readdirSync(path.join(dataDir, 'project-work')).find((f) => f.endsWith('.status')));
  const status = Object.fromEntries(fs.readFileSync(statusFile, 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  return { out, dataDir, ran, status, bin, branch: out.result.branch };
}
process.env.PATH_BEFORE = process.env.PATH;

// 1. The happy path.
let dir = makeRepo('happy');
let r = await job(dir, ['echo "export const b = 2;" >> app.js'], '\n\n\n');
check('a job: the user is back on their own branch', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main', r.ran && r.ran.stdout.slice(-300));
check('and the change is on the job\'s branch, one commit past theirs', git(dir, 'rev-list', '--count', 'main..' + r.branch) === '1' && /second|export const b/.test(git(dir, 'show', r.branch + ':app.js')), git(dir, 'branch'));
check('and not on theirs', !/export const b/.test(fs.readFileSync(path.join(dir, 'app.js'), 'utf8')));
check('its status says kept, with the branch\'s tip', r.status.step === 'kept' && r.status.head === git(dir, 'rev-parse', r.branch) && r.status.orig === 'main', JSON.stringify(r.status));
check('and the checks ran', r.ran.stdout.includes('Checking the work (lint, test)'), r.ran.stdout.slice(-400));

// Undo throws the branch away; their own work is untouched.
let undone = await pw.undoJob(r.dataDir);
check('undoing deletes the job\'s branch', undone.ok && !git(dir, 'branch', '--list', r.branch), JSON.stringify(undone));
check('and nothing of theirs changed', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && git(dir, 'status', '--porcelain') === '');
undone = await pw.undoJob(r.dataDir);
check('undoing twice says so', !undone.ok && /already/.test(undone.error));

// Undo leaves a branch that has someone else's commits on it.
dir = makeRepo('careful');
r = await job(dir, ['echo "export const b = 2;" >> app.js'], '\n\n\n');
git(dir, 'checkout', '-q', r.branch); fs.writeFileSync(path.join(dir, 'extra.txt'), 'mine'); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'my own commit'); git(dir, 'checkout', '-q', 'main');
undone = await pw.undoJob(r.dataDir);
check('undo never deletes a branch that has his own commits on it', !undone.ok && /not his/.test(undone.error) && !!git(dir, 'branch', '--list', r.branch), JSON.stringify(undone));

// 2. A project with uncommitted changes is left exactly as it is.
dir = makeRepo('dirty', { dirty: true });
r = await job(dir, ['echo "export const b = 2;" >> app.js'], '\n\n');
check('a dirty project is refused, and left exactly as it was', r.status.step === 'failed' && /not committed/.test(r.status.detail) && git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' &&
  fs.readFileSync(path.join(dir, 'mine.txt'), 'utf8') === 'my own unsaved work\n' && !git(dir, 'branch', '--list', 'reaper/*'), JSON.stringify(r.status));

// 3. An agent that changes nothing.
dir = makeRepo('nothing');
r = await job(dir, [':'], '\n\n');
check('no changes: the branch is removed and the user is back', r.status.step === 'nothing' && git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && !git(dir, 'branch', '--list', 'reaper/*'), JSON.stringify(r.status));

// 4. Failing checks, handed back to the agent, which fixes them.
dir = makeRepo('fixes', { scripts: { lint: 'node -e "process.exit(require(\'fs\').readFileSync(\'app.js\',\'utf8\').includes(\'BROKEN\') ? 1 : 0)"', test: ok } });
r = await job(dir, ['echo "BROKEN" >> app.js', 'sed -i.bak "/BROKEN/d" app.js; rm -f app.js.bak; echo "export const b = 2;" >> app.js'], 'y\n\n\n');
check('failed checks go back to the agent, and it fixes them', r.status.step === 'kept' && /Handed back|handing|hand/i.test(r.ran.stdout + r.ran.stderr) && !/BROKEN/.test(git(dir, 'show', r.branch + ':app.js')), JSON.stringify(r.status) + r.ran.stdout.slice(-300));
check('and the user is back on their branch', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main');

// 5. Failing checks, and the user says no: the work is kept, nothing is lost.
dir = makeRepo('nofix', { scripts: { lint: 'node -e "process.exit(1)"', test: ok } });
r = await job(dir, ['echo "export const b = 2;" >> app.js'], 'n\n\n\n');
check('checks still failing: kept on its branch, not merged, and the user is back', r.status.step === 'failed' && git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && /export const b/.test(git(dir, 'show', r.branch + ':app.js')), JSON.stringify(r.status));

// 6. The job is stopped part-way (the Terminal closes): what exists is saved, and the user is put back.
dir = makeRepo('stopped');
r = await job(dir, ['echo "export const b = 2;" >> app.js; kill -TERM $PPID; sleep 5'], '\n\n');
check('a job that is stopped keeps its work on its branch', r.status.step === 'stopped' && /export const b/.test(git(dir, 'show', r.branch + ':app.js')), JSON.stringify(r.status));
check('and the user is back on their own branch, with a clean tree', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && git(dir, 'status', '--porcelain') === '');
const status = await pw.jobStatus(r.dataDir);
check('its status says what happened', status.ok && status.result.finished && /kept on its branch/.test(status.result.step) && status.result.yourBranch === 'main', JSON.stringify(status));

// 7. Cancelling a running job keeps the work and puts the user back.
dir = makeRepo('cancel');
const dataDir = fs.mkdtempSync(path.join(root, 'data-'));
const bin2 = fakeClaude(['echo "export const b = 2;" >> app.js; sleep 30']);
let scriptFile = null;
await pw.start({ request: 'add a constant', folder: dir, model: 'haiku', dataDir, open: async (f) => { scriptFile = f; return { ok: true }; } });
const child = (await import('node:child_process')).spawn('bash', [scriptFile], { cwd: dir, env: { ...process.env, PATH: bin2 + ':' + process.env.PATH_BEFORE }, stdio: ['pipe', 'ignore', 'ignore'] });
for (let i = 0; i < 100 && !/export const b/.test(fs.readFileSync(path.join(dir, 'app.js'), 'utf8')); i++) await new Promise((res) => setTimeout(res, 100));
check('a running job is running', pw.running(dataDir));
const second = await pw.start({ request: 'another', folder: dir, model: 'haiku', dataDir, open: async () => ({ ok: true }) });
check('and a second job is refused while it runs', !second.ok && /already/.test(second.error), JSON.stringify(second));
const cancelled = await pw.cancelJob(dataDir);
await new Promise((res) => setTimeout(res, 500));
check('cancelling stops it, keeps the work, and says where it is', cancelled.ok && /kept on reaper\//.test(cancelled.result.note), JSON.stringify(cancelled));
check('and the user is back on their own branch', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && git(dir, 'status', '--porcelain') === '', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'));
check('the work is on the branch', /export const b/.test(git(dir, 'show', git(dir, 'branch', '--list', 'reaper/*').replace('*', '').trim() + ':app.js')));
child.kill('SIGKILL');
check('a finished job can be cancelled no more', !(await pw.cancelJob(dataDir)).ok);

// --- Hardening: what real repositories do
// A hook that always fails, and signing that cannot work: his snapshot commits skip both,
// so the work is saved and nothing is carried onto the user's branch.
dir = makeRepo('hooks');
fs.writeFileSync(path.join(dir, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\necho "no commits today"; exit 1\n', { mode: 0o755 });
git(dir, 'config', 'commit.gpgsign', 'true'); git(dir, 'config', 'gpg.program', '/usr/bin/false');
r = await job(dir, ['echo "export const b = 2;" >> app.js'], '\n\n\n');
check('a failing hook and failing signing do not stop the work being saved on its branch', r.status.step === 'kept' && /export const b/.test(git(dir, 'show', r.branch + ':app.js')), JSON.stringify(r.status));
check('and the user is back on their branch, with nothing carried onto it', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && git(dir, 'status', '--porcelain') === '' && !/export const b/.test(fs.readFileSync(path.join(dir, 'app.js'), 'utf8')));

// An agent that switches to the user's branch itself, then edits: he moves back before saving anything.
dir = makeRepo('switcher');
r = await job(dir, ['git checkout -q main; echo "export const b = 2;" >> app.js'], '\n\n\n');
check('an agent that switched branches is moved back, and its change is saved on the job\'s branch', r.status.step === 'kept' && /export const b/.test(git(dir, 'show', r.branch + ':app.js')) &&
  git(dir, 'rev-list', '--count', 'main') === '1' && /moved to another branch/.test(r.ran.stdout), JSON.stringify(r.status));
check('and the user\'s branch has no commit of his', git(dir, 'log', '--format=%s', 'main').trim() === 'base');

// An agent that commits on the user's branch: nothing can undo that, so he says so.
dir = makeRepo('committer');
r = await job(dir, ['git checkout -q main; echo "export const b = 2;" >> app.js; git commit -qam "by the agent"'], '\n\n\n');
check('an agent that commits on the user\'s branch is named in a warning', /Warning: main moved/.test(r.ran.stdout), r.ran.stdout.slice(-400));

// A project folder with a space and an apostrophe in its name.
dir = makeRepo("it's a project");
r = await job(dir, ['echo "export const b = 2;" >> app.js'], '\n\n\n');
check('a folder named with a space and an apostrophe works', r.status.step === 'kept' && git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && /export const b/.test(git(dir, 'show', r.branch + ':app.js')), JSON.stringify(r.status));

// The user was on a detached HEAD: they are put back there.
dir = makeRepo('detached');
const sha = git(dir, 'rev-parse', 'HEAD');
git(dir, 'checkout', '-q', '--detach');
r = await job(dir, ['echo "export const b = 2;" >> app.js'], '\n\n\n');
check('from a detached HEAD, the user is put back on the same commit', r.status.step === 'kept' && git(dir, 'rev-parse', 'HEAD') === sha && git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'HEAD', JSON.stringify(r.status));

// Claude Code's own session files are kept out of the commit.
dir = makeRepo('sessions');
r = await job(dir, ['mkdir -p .claude; echo x > .claude/settings.local.json; echo "export const b = 2;" >> app.js'], '\n\n\n');
check('Claude Code\'s session files are not in the change', !/settings\.local/.test(git(dir, 'show', '--stat', '--format=', r.branch)) && /\.claude\/settings\.local\.json/.test(fs.readFileSync(path.join(dir, '.git', 'info', 'exclude'), 'utf8')), git(dir, 'show', '--stat', '--format=', r.branch));

// A stopped job records where its branch ended, so undo can tell if someone added to it.
dir = makeRepo('stopundo');
r = await job(dir, ['echo "export const b = 2;" >> app.js; kill -TERM $PPID; sleep 5'], '\n\n');
check('a stopped job records its branch\'s tip', r.status.step === 'stopped' && r.status.head === git(dir, 'rev-parse', r.branch), JSON.stringify(r.status));
git(dir, 'checkout', '-q', r.branch); fs.writeFileSync(path.join(dir, 'later.txt'), 'mine'); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'mine'); git(dir, 'checkout', '-q', 'main');
undone = await pw.undoJob(r.dataDir);
check('undo leaves a stopped job\'s branch that has his own commits on it', !undone.ok && /not his/.test(undone.error), JSON.stringify(undone));

// --- A search stops when its time is up
const bigDir = path.join(root, 'big');
fs.mkdirSync(bigDir);
for (let i = 0; i < 30; i++) fs.writeFileSync(path.join(bigDir, 'f' + i + '.txt'), 'needle here\n');
const timed = (await import('../project.js')).search(bigDir, 'needle', '.', { ms: -1 });
check('a search that is out of time stops, and says so', timed.ok && /Stopped early/.test(timed.result.note) && timed.result.matches.length < 30, JSON.stringify(timed.result));

// --- Learning from outcomes, once
const ds = fs.mkdtempSync(path.join(root, 'data-'));
fs.mkdirSync(path.join(ds, 'project-work'));
fs.writeFileSync(path.join(ds, 'project-work', '1.status'), 'step=failed\npid=1\nplan_kind=removal\nplan_rung=1\n');
check('a finished job\'s outcome is told once, for the plan to learn from', JSON.stringify(pw.settleOutcome(ds)) === '{"kind":"removal","rung":1,"ok":false}' && pw.settleOutcome(ds) === null);

// --- Fixing CI: the job starts on a copy of the pull request's branch
const gh = (extra = {}) => ({
  read: async (i) => {
    if (i.what === 'pr') return { ok: true, result: { number: i.number, title: 'Cart page', state: 'OPEN', from: 'cart-page', checks: [{ name: 'checks', result: 'FAILURE' }, { name: 'windows', result: 'SUCCESS' }], ...extra.pr } };
    if (i.what === 'runs') return { ok: true, result: { runs: [{ id: 9, branch: 'cart-page', result: 'failure' }] } };
    if (i.what === 'run') return { ok: true, result: { failedLogTail: 'AssertionError: cart total is 0, expected 5' } };
    return { ok: false, error: 'unknown' };
  }
});
dir = makeRepo('cifix');
const origin = path.join(root, 'origin.git');
git(root, 'init', '-q', '--bare', '-b', 'main', origin);
git(dir, 'remote', 'add', 'origin', origin);
git(dir, 'push', '-q', 'origin', 'main');
git(dir, 'checkout', '-q', '-b', 'cart-page');
fs.writeFileSync(path.join(dir, 'cart.js'), 'export const total = 0;\n');
git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'cart page'); git(dir, 'push', '-q', 'origin', 'cart-page');
git(dir, 'checkout', '-q', 'main'); git(dir, 'branch', '-q', '-D', 'cart-page');
r = await job(dir, ['echo "export const total = 5;" > cart.js'], '\n\n\n', 'Fix the failing CI checks on pull request #7', 'cart-page');
check('a CI fix starts from the pull request\'s branch: its commit is under the job\'s, and the change is on top', r.status && r.status.step === 'kept' && git(dir, 'rev-list', '--count', 'main..' + r.branch) === '2' && /total = 5/.test(git(dir, 'show', r.branch + ':cart.js')), JSON.stringify(r.status) + (r.ran && r.ran.stdout.slice(-300)));
check('and the user is back on their own branch, with nothing of the pull request on it', git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && !fs.existsSync(path.join(dir, 'cart.js')));
undone = await pw.undoJob(r.dataDir);
check('undoing a CI fix deletes only the job\'s branch', undone.ok && !git(dir, 'branch', '--list', r.branch) && !!git(dir, 'rev-parse', 'origin/cart-page'), JSON.stringify(undone));
r = await job(dir, ['echo x >> app.js'], '\n\n', 'Fix the failing CI checks', 'no-such-branch');
check('a branch that is not on GitHub fails clearly, and leaves the user where they were', r.status.step === 'failed' && /Could not fetch/.test(r.status.detail) && git(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === 'main' && !git(dir, 'branch', '--list', 'reaper/*'), JSON.stringify(r.status));
check('a branch name with shell characters is never put in the script', !pw.script({ ...base, checks: [], from: "x';rm -rf ~;'" }).includes('rm -rf'));

// What is read from GitHub for a fix
fs.writeFileSync(path.join(dir, '.git', 'config'), fs.readFileSync(path.join(dir, '.git', 'config'), 'utf8') + '[remote "gh"]\n\turl = git@github.com:me/shop.git\n');
let fix = await pw.ciFix(gh(), dir, { number: 7 });
check('a fix is read from the pull request: its branch, what failed and the log', fix.ok && fix.from === 'cart-page' && /pull request #7/.test(fix.request) && /failed: checks/.test(fix.request) && /cart total is 0/.test(fix.request) && fix.info.repo === 'me/shop', JSON.stringify(fix).slice(0, 300));
check('it says not to change the checks to hide the failure', /do not change the checks/.test(fix.request));
fix = await pw.ciFix(gh(), dir, { number: 7, repo: 'someone/else' });
check('a pull request of another repository than the chosen project is refused', !fix.ok && /copy of me\/shop/.test(fix.error), JSON.stringify(fix));
fix = await pw.ciFix(gh({ pr: { state: 'MERGED' } }), dir, { number: 7 });
check('a merged pull request has nothing to fix', !fix.ok && /merged/.test(fix.error));
fix = await pw.ciFix(gh({ pr: { checks: [{ name: 'checks', result: 'SUCCESS' }] } }), dir, { number: 7 });
check('checks that are not failing have nothing to fix', !fix.ok && /No check is failing/.test(fix.error));
fix = await pw.ciFix(gh({ pr: { from: 'x;rm -rf /' } }), dir, { number: 7 });
check('an odd branch name is refused', !fix.ok && /branch name/.test(fix.error));
fix = await pw.ciFix(gh(), makeRepo('noorigin'), { number: 7 });
check('a project that is not on GitHub cannot be fixed this way', !fix.ok && /not a GitHub repository/.test(fix.error));
check('a job request is cut to fit', pw.ciRequest({ number: 1, branch: 'b', log: 'x'.repeat(5000) }).length <= 1900);

// --- Refusals
check('a folder that is not a git repository is refused', !(await pw.start({ request: 'x', folder: proj('plain', {}), dataDir: ds, open: async () => ({ ok: true }) })).ok);
check('the home folder is refused', !(await pw.start({ request: 'x', folder: os.homedir(), dataDir: ds, open: async () => ({ ok: true }) })).ok);

fs.rmSync(root, { recursive: true, force: true });
console.log(failures ? failures + ' check(s) failed' : 'All project-work checks passed');
process.exit(failures ? 1 : 0);
