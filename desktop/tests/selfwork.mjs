// The reaper working on himself (selfwork.js): the script he hands Terminal,
// checked for syntax and quoting, and the files he writes. Nothing is run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import * as selfwork from '../selfwork.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

check('a branch name from the request', selfwork.slug('Make the ghosts slower!') === 'make-the-ghosts-slower' && selfwork.slug('???') === 'work' &&
  selfwork.slug('x'.repeat(80)).length === 32);
const b = selfwork.brief('Give the lantern a blue flame');
check('the brief says to search, then read small parts, never whole long files', /grep -n/.test(b) && /offset and limit/.test(b) &&
  /Never read a whole file/.test(b) && /function openRing/.test(b) && /git diff --stat/.test(b));
const trimmed = selfwork.opencodeConfig(8791);
check('OpenCode keeps the tools a change needs, and drops the rest', trimmed.tools && trimmed.tools.webfetch === false && trimmed.tools.task === false &&
  !['read', 'edit', 'write', 'bash', 'grep', 'glob', 'list'].some((n) => n in trimmed.tools));
check('the brief says to delete only the line that draws, not the function', /only the line that touches it, never the function around it/.test(b));
check('the brief says to fix the app, not the test', /FIX THE APP, NOT THE TEST/.test(b) && /never leave a file that does not parse/i.test(b) && !/update them/.test(b));
check('the brief tells him to take away only what is seen, and to act', /take away only what the user sees/.test(b) && /call the edit tool/.test(b) && /soul meter/.test(b));
check('the brief carries the request, and the rules', b.includes('The user asked for this:\nGive the lantern a blue flame\n') && /Do not push/.test(b) &&
  /Do not run the test suites yourself/.test(b) && /already there/.test(b));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-self-'));
const repo = path.join(tmp, "my repo's folder");
fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
const server = path.join(tmp, 'llama-server');
fs.writeFileSync(server, '');
const info = { commit: 'abc1234', repo };
const opened = [];
const open = async (file) => { opened.push(file); return { ok: true }; };

for (const engine of ['local', 'claude']) {
  opened.length = 0;
  const evil = 'make it $(rm -rf ~) `whoami` "quoted" \'single\'';
  const out = await selfwork.start({ request: evil, engine, info, dataDir: path.join(tmp, 'data'), server, appPath: '/Applications/Reaper.app', open,
    now: Date.UTC(2026, 10, 22, 14, 5), workRoot: path.join(tmp, 'work') });
  check(engine + ': it opens a script in Terminal, for a branch of its own', out.ok && opened.length === 1 && opened[0].endsWith('.command') &&
    /^reaper\/make-it-rm-rf-whoami-[a-z-]+-202611221405$/.test(out.result.branch) && out.result.folder.startsWith(path.join(tmp, 'work')), JSON.stringify(out));
  const text = fs.readFileSync(opened[0], 'utf8');
  check(engine + ': the script is valid bash', (() => { try { execFileSync('bash', ['-n', opened[0]]); return true; } catch { return false; } })());
  check(engine + ': no changes is said plainly, never taken as done', /Nothing changed: the agent made no edits/.test(text));
  check(engine + ': only a local job is offered to Claude when it changes nothing',
    /OpenCode made no changes/.test(text) === (engine === 'local') && /Hand the job to Claude Code/.test(text) === (engine === 'local'));
  check(engine + ': the request never enters the script itself', !text.includes('$(rm') && !text.includes('`whoami`') && !text.includes('"quoted"'));
  check(engine + ': paths with quotes are quoted safely', text.includes("REPO='" + repo.replace(/'/g, "'\\''") + "'"));
  check(engine + ': it is executable', (fs.statSync(opened[0]).mode & 0o111) !== 0);
  const prompt = fs.readFileSync(text.match(/PROMPT_FILE='([^']+)'/)[1], 'utf8');
  check(engine + ': the request is in its own file', prompt.includes(evil));
  check(engine + ': the right agent', engine === 'local' ? /opencode run -m reaper\/qwen3-coder "\$1"/.test(text) && !/--prompt/.test(text) && /llama-server|"\$SERVER" -m "\$MODEL"/.test(text) : /claude --model haiku "\$1"/.test(text) && !text.includes('opencode'));
  check(engine + ': it starts from the commit he was built from, on a new worktree', text.includes("BASE='abc1234'") && text.includes('git worktree add -q -b "$BRANCH" "$WORK" "$BASE"'));
  check(engine + ': an empty run is nudged before it is given up on', engine === 'local' ? /opencode run -c -m reaper\/qwen3-coder/.test(text) && /try \$nudge of 2/.test(text) : !/opencode run -c/.test(text));
  check(engine + ': failed checks go back to a free engine by themselves, and ask first for Claude', engine === 'local' ? /Handing them back to his coding mind/.test(text) && !/Hand them back to the agent to fix\?/.test(text) : /ask "The checks fail\. Hand them back/.test(text));
  check(engine + ': only a local job offers Claude early, when his coding mind has broken the page', /His coding mind broke the page/.test(text) === (engine === 'local'));
  check(engine + ': it asks before reinstalling', /ask "Rebuild and reinstall him now\?"/.test(text) && !/git push/.test(text));
}
// The model for a big job: Haiku unless another is chosen; nothing else gets into the script.
for (const [asked, want] of [[undefined, 'haiku'], ['opus', 'opus'], ['sonnet', 'sonnet'], ['gpt; rm -rf ~', 'haiku']]) {
  opened.length = 0;
  const out = await selfwork.start({ request: 'x', engine: 'claude', claudeModel: asked, info, dataDir: path.join(tmp, 'data'), server, open, workRoot: path.join(tmp, 'work') });
  const text = fs.readFileSync(opened[0], 'utf8');
  check('big jobs on ' + want + (asked && asked !== want ? ' (for "' + asked + '")' : ''), out.ok && text.includes('claude --model ' + want + ' "$1"') &&
    !text.includes('rm -rf') && out.result.engine === 'Claude Code on ' + selfwork.CLAUDE_MODELS[want], out.result.engine);
}
const cfg = JSON.parse(fs.readFileSync(path.join(tmp, 'data', 'self-work', 'opencode.json'), 'utf8'));
check('OpenCode is pointed at his own engine', cfg.provider.reaper.options.baseURL === 'http://127.0.0.1:8791/v1' && cfg.model === 'reaper/qwen3-coder' && cfg.share === 'disabled');

opened.length = 0;
const plain = await selfwork.start({ request: 'make the ghosts slower', info, dataDir: path.join(tmp, 'data'), server, appPath: '/Applications/Reaper.app', open,
  now: Date.UTC(2026, 10, 22, 15, 5), workRoot: path.join(tmp, 'work') });
check('with no engine named, Claude Code does the job', plain.ok && /Claude Code/.test(plain.result.engine) && /claude --model/.test(fs.readFileSync(opened[0], 'utf8')), JSON.stringify(plain));
let out = await selfwork.start({ request: 'x', engine: 'local', info: null, dataDir: tmp, server, open, workRoot: tmp });
check('without knowing his source, he says so', !out.ok && /source/.test(out.error));
out = await selfwork.start({ request: '  ', engine: 'local', info, dataDir: tmp, server, open });
check('an empty request is refused', !out.ok);
out = await selfwork.start({ request: 'x', engine: 'gpt', info, dataDir: tmp, server, open });
check('only the two engines', !out.ok);
out = await selfwork.start({ request: 'x', engine: 'local', info: { commit: 'a', repo: path.join(tmp, 'gone') }, dataDir: tmp, server, open });
check('a source folder that is gone is said so', !out.ok && /not there/.test(out.error));
check('build info is read only when whole', selfwork.readBuildInfo(path.join(tmp, 'none.json')) === null);

// --- The job, from the app: how it goes, cancelling it, undoing it ------------------------
{
  const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' }).toString().trim();
  const repo = path.join(tmp, 'repo');
  fs.mkdirSync(repo);
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'one');
  const base = git('rev-parse', 'HEAD');
  const data = path.join(tmp, 'jobs');
  fs.mkdirSync(path.join(data, 'self-work'), { recursive: true });
  check('with no job yet, the status says so', /none/.test((await selfwork.jobStatus(data)).result.job));
  const work = path.join(tmp, 'work', 'reaper-ghosts-1');
  const branch = 'reaper/ghosts-1';
  git('worktree', 'add', '-q', '-b', branch, work, base);
  fs.writeFileSync(path.join(work, 'a.txt'), 'two\n');
  // A running job: a script with a child of its own (the agent).
  const job = spawn('/bin/sh', ['-c', 'sleep 60 & wait'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 300));
  const at = Math.floor(Date.now() / 1000) - 180;
  const statusFile = path.join(data, 'self-work', '202611291500.status');
  fs.writeFileSync(path.join(data, 'self-work', '202611291500.prompt.txt'), 'x\nThe user asked for this:\nmake the ghosts slower\n\nmore');
  fs.writeFileSync(statusFile, ['step=coding', 'started=' + at, 'at=' + at, 'pid=' + job.pid, 'branch=' + branch, 'work=' + work, 'base=' + base, 'detail=The coding agent is making the change.'].join('\n') + '\n');
  let st = (await selfwork.jobStatus(data)).result;
  check('how the job goes: its request, its step, how long, what it has changed', st.request === 'make the ghosts slower' && /coding agent/.test(st.step) &&
    st.minutes === 3 && !st.finished && Array.isArray(st.changed) && st.changed.some((l) => /a\.txt/.test(l)), JSON.stringify(st));
  check('undo is refused while it runs', /still running/.test((await selfwork.undoJob(data, repo, '/nowhere', {})).error));
  const sleeper = Number(execFileSync('pgrep', ['-P', String(job.pid)]).toString().trim().split('\n')[0]);
  const out = await selfwork.cancelJob(data, repo);
  await new Promise((r) => setTimeout(r, 300));
  const gone = (pid) => { try { process.kill(pid, 0); return false; } catch { return true; } };
  check('cancelled: the job and its agent are stopped', out.ok && gone(job.pid) && gone(sleeper), JSON.stringify(out));
  check('and its copy and branch are gone, the user\'s own checkout untouched', !fs.existsSync(work) && !git('branch', '--list', branch) &&
    fs.readFileSync(path.join(repo, 'a.txt'), 'utf8') === 'one\n');
  check('the status says cancelled', /cancelled/.test((await selfwork.jobStatus(data)).result.step));
  check('it cannot be cancelled twice', !(await selfwork.cancelJob(data, repo)).ok);
  // A job that closed without a word (the Terminal shut) reads as stopped.
  fs.writeFileSync(path.join(data, 'self-work', '202611291600.status'), ['step=checks', 'started=' + at, 'pid=999999', 'branch=b', 'work=/none', 'base=' + base].join('\n') + '\n');
  check('a job whose script is gone reads as stopped', /stopped/.test((await selfwork.jobStatus(data)).result.step));
  // A stopped job that had already changed files says its work is kept.
  const work2 = path.join(tmp, 'stopped-copy');
  git('worktree', 'add', '-b', 'reaper/stopped-1', work2, base);
  fs.writeFileSync(path.join(work2, 'a.txt'), 'two\n');
  fs.writeFileSync(path.join(data, 'self-work', '202611291700.status'), ['step=coding', 'started=' + at, 'pid=999998', 'branch=reaper/stopped-1', 'work=' + work2, 'base=' + base].join('\n') + '\n');
  const kept = (await selfwork.jobStatus(data)).result;
  check('a stopped job with changes says they are kept, and what cancelling does', /stopped/.test(kept.step) && /still in/.test(kept.kept || '') && /resume/.test(kept.kept) && /throw them away/.test(kept.kept), JSON.stringify(kept));
  // A job whose checks failed says so, and is not offered a resume.
  fs.writeFileSync(path.join(data, 'self-work', '202611291710.status'), ['step=failed', 'started=' + at, 'pid=999997', 'branch=reaper/stopped-1', 'work=' + work2, 'base=' + base].join('\n') + '\n');
  const failedJob = (await selfwork.jobStatus(data)).result;
  check('a failed job says its checks failed, and that it cannot be carried on', /still fail/.test(failedJob.kept || '') && /cannot be carried on/.test(failedJob.kept) && !/\(resume\)/.test(failedJob.kept), JSON.stringify(failedJob.kept));
  fs.rmSync(path.join(data, 'self-work', '202611291710.status'));
  // Resume: the same copy and branch, its changes kept, in a new Terminal window.
  fs.writeFileSync(path.join(data, 'self-work', '202611291700.prompt.txt'), 'x\nThe user asked for this:\nmake the ghosts slower\n\nmore');
  const reopened = [];
  const resumeOpts = { engine: 'local', info: { commit: base, repo }, server: path.join(tmp, 'llama-server'), appPath: '/Applications/Reaper.app',
    open: async (f) => { reopened.push(f); return { ok: true }; }, now: Date.UTC(2026, 10, 29, 18, 0), workRoot: path.join(tmp, 'work') };
  fs.writeFileSync(path.join(tmp, 'llama-server'), '');
  const res = await selfwork.resumeJob(data, resumeOpts);
  const rsh = reopened[0] ? fs.readFileSync(reopened[0], 'utf8') : '';
  check('resume opens a new Terminal on the same copy and branch', res.ok && reopened.length === 1 && res.result.branch === 'reaper/stopped-1' && res.result.folder === work2, JSON.stringify(res));
  check('resume: valid bash, no new copy, no reinstall of what is there', (() => { try { execFileSync('bash', ['-n', reopened[0]]); return true; } catch { return false; } })() &&
    !/git worktree add/.test(rsh) && /Going back to his copy/.test(rsh) && /\[ ! -d node_modules \]/.test(rsh) && /ask "Rebuild and reinstall him now\?"/.test(rsh));
  const rprompt = fs.readFileSync(reopened[0].replace(/\.command$/, '.prompt.txt'), 'utf8');
  check('resume: the agent is told some of it is done, with the first request unchanged', /The user asked for this:\nmake the ghosts slower\n/.test(rprompt) && /STOPPED PART-WAY/.test(rprompt));
  check('resume: the stall guard compares with how it began, not with a clean copy', /SNAP0=/.test(rsh) && !/\[ -n "\$\(git -C "\$WORK" status --porcelain\)" \]/.test(rsh));
  check('resume: the new job reads as the newest, on the old branch', (await selfwork.jobStatus(data)).result.branch === 'reaper/stopped-1');
  // Not a job to carry on: one that runs, or one that is finished.
  const live = spawn('/bin/sh', ['-c', 'sleep 30'], { stdio: 'ignore' });
  fs.writeFileSync(path.join(data, 'self-work', '202611291800.status'), ['step=coding', 'started=' + at, 'pid=' + live.pid, 'branch=reaper/stopped-1', 'work=' + work2, 'base=' + base].join('\n') + '\n');
  check('resume is refused while it runs', /still running/.test((await selfwork.resumeJob(data, resumeOpts)).error));
  live.kill();
  fs.writeFileSync(path.join(data, 'self-work', '202611291800.status'), ['step=kept', 'started=' + at, 'pid=999999', 'branch=reaper/stopped-1', 'work=' + work2, 'base=' + base].join('\n') + '\n');
  check('resume is refused for a finished job', /not stopped part-way/.test((await selfwork.resumeJob(data, resumeOpts)).error));
  fs.writeFileSync(path.join(data, 'self-work', '202611291800.status'), ['step=stopped', 'started=' + at, 'pid=999999', 'branch=gone', 'work=/none', 'base=' + base].join('\n') + '\n');
  check('resume is refused when its copy is gone', /copy is gone/.test((await selfwork.resumeJob(data, resumeOpts)).error));
  for (const f of fs.readdirSync(path.join(data, 'self-work'))) if (/^2026112917|^2026112918|^20261129(17|18)/.test(f) || /^202611291[89]/.test(f)) fs.rmSync(path.join(data, 'self-work', f), { force: true });
  // Reinstalled: undo puts the one before back, after he quits.
  const before = path.join(tmp, 'Reaper-before.app');
  fs.mkdirSync(before);
  fs.writeFileSync(path.join(data, 'self-work', '202611291700.status'), ['step=reinstalled', 'started=' + at, 'pid=999999', 'branch=b2', 'work=/none', 'base=' + base, 'detail=' + before].join('\n') + '\n');
  check('a reinstalled job says it can be undone, and cannot be cancelled', (await selfwork.jobStatus(data)).result.canUndo && /undo it/.test((await selfwork.cancelJob(data, repo)).error));
  let script = null; let quit = false;
  const undone = await selfwork.undoJob(data, repo, '/Applications/Reaper.app', { spawnDetached: (sh) => { script = sh; }, quit: () => { quit = true; } });
  await new Promise((r) => setTimeout(r, 1700));
  check('undone: the one before goes back in place, and he quits to let it', undone.ok && script.includes("mv '" + before + "' '/Applications/Reaper.app'") && script.includes('open') && quit, script);
}

{
  const sh = selfwork.script({ engine: 'local', claudeModel: 'haiku', repo: '/r', base: 'b', branch: 'reaper/x-1', work: '/w', promptFile: '/p', configFile: '/c',
    appPath: '/Applications/Reaper.app', port: 8791, statusFile: '/s/1.status', server: '/srv', model: '/m' });
  check('the script reports each step for the app, and what it put in the Trash', ['step copying', 'step coding', 'step checks', 'step waiting', 'step building', 'status reinstalled "$BEFORE"', 'status stopped'].every((x) => sh.includes(x)) &&
    sh.includes("STATUS='/s/1.status'"));
  check('the quick checks run before the long page tests', sh.indexOf('test:quick') < sh.indexOf('node tests/desktop.mjs'));
  check('and a page that will not start fails in seconds, before any of them', sh.indexOf('npm run lint') < sh.indexOf('node tests/boot.mjs') && sh.indexOf('node tests/boot.mjs') < sh.indexOf('test:quick'));
  check('and with the free engine, a plain summary of the change', sh.includes('summary.txt') && sh.includes('127.0.0.1:8791/v1/chat/completions'));
}

// The early offer, run for real in bash: stubs for the Terminal's helpers, a fake
// `claude`, and a staged change that took out a lot and put in little.
{
  const run = (stage, round, added, deleted, hasClaude = true) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-esc-'));
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    if (hasClaude) { fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\necho "FAKE-CLAUDE $*" | cut -c1-60\n'); fs.chmodSync(path.join(bin, 'claude'), 0o755); }
    fs.mkdirSync(path.join(dir, 'logs'));
    fs.writeFileSync(path.join(dir, 'logs', 'stage'), stage + '\n');
    fs.writeFileSync(path.join(dir, 'logs', 'checks.log'), 'it broke\n');
    fs.writeFileSync(path.join(dir, 'prompt.txt'), 'hide the thing\n');
    const repoDir = path.join(dir, 'repo');
    fs.mkdirSync(repoDir);
    const git = (...a) => execFileSync('git', ['-C', repoDir, ...a], { stdio: 'pipe' });
    git('init', '-q');
    fs.writeFileSync(path.join(repoDir, 'f.js'), Array.from({ length: deleted + 5 }, (_, i) => 'line ' + i).join('\n') + '\n');
    git('add', '-A'); git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'base');
    fs.writeFileSync(path.join(repoDir, 'f.js'), Array.from({ length: 5 }, (_, i) => 'line ' + i).join('\n') + '\n' +
      Array.from({ length: added }, (_, i) => 'new ' + i).join('\n') + (added ? '\n' : ''));
    git('add', '-A');
    const sh = `cd '${repoDir}'
LOGS='${path.join(dir, 'logs')}'; PROMPT_FILE='${path.join(dir, 'prompt.txt')}'; SERVER_PID=99999999
say() { echo "SAY $*"; }; step() { :; }; ask() { echo "ASKED $1"; return 0; }; agent() { echo "FIRST-AGENT"; }
for round in ${round}; do
${selfwork.escalateBlock('haiku')}
  echo "NO-OFFER"
done
`;
    const out = execFileSync('bash', ['-c', sh], { env: { ...process.env, PATH: bin + ':/usr/bin:/bin' }, encoding: 'utf8' });
    fs.rmSync(dir, { recursive: true, force: true });
    return out;
  };
  let out = run('boot', 1, 0, 40);
  check('early offer: a page that will not start after a change that mostly deletes is offered to Claude at once', /ASKED Hand the job to Claude Code \(/.test(out) && !/NO-OFFER/.test(out), out);
  check('and Claude Code, not the first mind, is the one that runs', /FAKE-CLAUDE --model haiku A smaller coding model/.test(out) && !/FIRST-AGENT/.test(out), out);
  check('and it says how much came out and what failed', /took out 40 lines and put in 0, and the boot check fails/.test(out), out);
  out = run('lint', 1, 30, 20);
  check('early offer: a small, balanced change is not, the first time', /NO-OFFER/.test(out) && !/ASKED/.test(out), out);
  out = run('lint', 2, 30, 20);
  check('early offer: the same failure twice is', /ASKED/.test(out), out);
  out = run('quick', 2, 0, 40);
  check('early offer: a failure in the later checks is left to the usual rounds', /NO-OFFER/.test(out), out);
  out = run('boot', 1, 0, 40, false);
  check('early offer: without Claude Code installed there is nothing to offer', /NO-OFFER/.test(out), out);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} check(s) failed` : '\nAll self-work checks passed');
process.exit(failures ? 1 : 0);
