// The user's own Claude Code sessions (sessions.js): read-only, only the start of
// each file, never a secret, never his own jobs' temporary folders.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as sessions from '../sessions.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + String(detail).slice(0, 300) + ')' : ''}`);
  if (!ok) failures++;
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-sessions-'));
const NOW = Date.now();
const line = (o) => JSON.stringify(o) + '\n';
function session(folderDir, id, cwd, first, ageMin, extra = '') {
  const dir = path.join(root, folderDir);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, id + '.jsonl');
  fs.writeFileSync(file, line({ type: 'mode', mode: 'normal' }) + line({ type: 'user', message: { role: 'user', content: first }, cwd, origin: { kind: 'human' } }) + extra);
  const t = new Date(NOW - ageMin * 60000);
  fs.utimesSync(file, t, t);
}
session('-a', 's1', path.join(os.homedir(), 'code/shop'), 'add a cart page to the shop', 1);
session('-b', 's2', path.join(os.homedir(), 'code/blog'), 'why is the build slow?', 200);
session('-c', 's3', path.join(os.homedir(), 'code/vault'), 'my password is hunter2, use it', 5);
session('-d', 's4', '/private/var/folders/xx/T/reaper-esc-1', 'a job of his own', 2);
session('-e', 's5', path.join(os.homedir(), 'code/old'), 'a month ago', 60 * 24 * 40);
// A session whose first record is a command, then the real prompt; and a big tail that must not be read.
session('-f', 's6', path.join(os.homedir(), 'code/tool'), 'real first prompt', 30, line({ type: 'user', message: { role: 'user', content: 'x'.repeat(200000) } }));

const out = sessions.list({ root, now: NOW, hide: (t) => /password/i.test(t), skip: ['/private/var/folders'] });
const names = out.result.sessions.map((s) => s.folder);
check('sessions are listed newest first, with ~ for the home folder', JSON.stringify(names) === JSON.stringify(['~/code/shop', '~/code/vault', '~/code/tool', '~/code/blog']), JSON.stringify(names));
check('one that wrote in the last 3 minutes is working, one that did not is not', out.result.sessions[0].working && !out.result.sessions[3].working && out.result.working === 1, JSON.stringify(out.result.sessions));
check('how each began is shown, cut short', out.result.sessions[0].began === 'add a cart page to the shop');
check('a beginning that looks like a secret is left out, the session still listed', out.result.sessions[1].folder === '~/code/vault' && !('began' in out.result.sessions[1]) && !JSON.stringify(out).includes('hunter2'));
check('his own jobs\' temporary folders are not listed', !names.some((n) => /reaper-esc/.test(n)));
check('sessions older than two weeks are not listed', !names.includes('~/code/old'));
check('the times are said in words', out.result.sessions[0].lastActive === '1 min ago' && out.result.sessions[3].lastActive === '3 h ago', JSON.stringify(out.result.sessions.map((s) => s.lastActive)));
check('the whole conversation is never in the answer', !JSON.stringify(out).includes('xxxxxxxx'));
check('at most `most` are returned', sessions.list({ root, now: NOW, most: 2 }).result.sessions.length === 2);
check('no sessions folder is an empty answer, not an error', sessions.list({ root: path.join(root, 'nope') }).result.sessions.length === 0);
const before = fs.readdirSync(path.join(root, '-a')).map((f) => fs.statSync(path.join(root, '-a', f)).mtimeMs).join();
sessions.list({ root, now: NOW });
check('reading changes nothing', fs.readdirSync(path.join(root, '-a')).map((f) => fs.statSync(path.join(root, '-a', f)).mtimeMs).join() === before);

fs.rmSync(root, { recursive: true, force: true });
console.log(failures ? failures + ' check(s) failed' : 'All sessions checks passed');
process.exit(failures ? 1 : 0);
