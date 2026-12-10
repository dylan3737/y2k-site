// The user's own Claude Code sessions in their terminals: where each is, how
// recently it did anything, and how it began. Read-only. Claude Code keeps each
// conversation as a file under ~/.claude/projects/<folder>/<id>.jsonl; only the
// start of a file is read (the folder it ran in and the first thing the user
// typed), and the rest of the conversation is never looked at.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HEAD = 64 * 1024; // how much of a file is read
const ACTIVE_MS = 3 * 60 * 1000; // modified this recently: working now
const RECENT_MS = 14 * 24 * 3600 * 1000;

const ago = (ms) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 48 * 60 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago';
};
const slashes = (p) => String(p).replace(/\\/g, '/');
const tidy = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

// The folder a session ran in and what the user first typed, from the start of its file.
export function readHead(file) {
  let text = '';
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(HEAD);
    text = buf.toString('utf8', 0, fs.readSync(fd, buf, 0, HEAD, 0));
  } catch { return null; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* closed */ } }
  const out = { cwd: null, first: null };
  for (const line of text.split('\n')) {
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    if (!out.cwd && typeof r.cwd === 'string') out.cwd = r.cwd;
    if (!out.first && r.type === 'user' && typeof (r.message && r.message.content) === 'string' && !r.isMeta && !(r.origin && r.origin.kind && r.origin.kind !== 'human')) {
      const c = r.message.content;
      if (!/^<(?:command|local-command|system-reminder)/.test(c)) out.first = c;
    }
    if (out.cwd && out.first) break;
  }
  return out;
}

// The newest sessions, most recent first. `hide` is a test for text that must not
// be shown (a secret); `skip` lists folders that are not the user's own work.
export function list({ root = path.join(os.homedir(), '.claude', 'projects'), now = Date.now(), most = 8, hide = () => false, skip = [] } = {}) {
  let dirs = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { return { ok: true, result: { sessions: [], note: 'No Claude Code sessions found on this computer.' } }; }
  const files = [];
  for (const d of dirs) {
    let names = [];
    try { names = fs.readdirSync(path.join(root, d.name)).filter((f) => f.endsWith('.jsonl')); } catch { continue; }
    for (const f of names) {
      const file = path.join(root, d.name, f);
      let at = 0;
      try { at = fs.statSync(file).mtimeMs; } catch { continue; }
      if (now - at <= RECENT_MS) files.push({ file, at });
    }
  }
  files.sort((a, b) => b.at - a.at);
  const sessions = [];
  for (const { file, at } of files) {
    if (sessions.length >= most) break;
    const head = readHead(file);
    if (!head || !head.cwd || skip.some((s) => slashes(head.cwd) === slashes(s) || slashes(head.cwd).startsWith(slashes(s) + '/'))) continue;
    const first = head.first && !hide(head.first) ? tidy(head.first, 90) : null;
    sessions.push({ folder: slashes(head.cwd.replace(os.homedir(), '~')), ...(first ? { began: first } : {}), lastActive: ago(now - at), working: now - at <= ACTIVE_MS });
  }
  return { ok: true, result: { sessions, working: sessions.filter((s) => s.working).length,
    note: sessions.length ? 'Working means the session wrote something in the last 3 minutes; an open terminal waiting for the user is listed as not working.' : 'No Claude Code sessions in the last two weeks.' } };
}
