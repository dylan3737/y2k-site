// Help with the user's own project, read-only: a folder he is pointed at, and
// three ways to look inside it (list, read, search). Nothing here writes, runs
// anything or follows a link out of the folder.
//
// What it will not show, whatever the model asks: anything outside the folder
// (a path that climbs out, or a symlink that leads out), the .git folder,
// node_modules, and files that usually hold secrets (.env, keys, certificates,
// .npmrc). The folder itself must be a real folder, not the home folder or the
// root of a disk (too broad to be "a project").
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const LIMITS = {
  entries: 200,        // names in one listing
  lines: 400,          // lines in one read
  chars: 24000,        // characters in one read
  fileBytes: 600000,   // a file larger than this is not searched or read whole
  searchFiles: 6000,   // files looked into by one search
  hits: 40,            // matches returned by one search
  searchMs: 3000,      // time one search may take before it stops
  lineChars: 200       // characters of a matching line shown
};

// Folders that are never worth reading or searching.
const SKIPPED_DIRS = new Set(['.git', 'node_modules', '.hg', '.svn', '__pycache__', '.venv', 'venv', '.next', '.cache', 'dist', 'build', 'coverage', 'target']);
// Names that usually hold secrets.
const SECRET = /^(\.env(\..*)?|\.npmrc|\.netrc|\.pypirc|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|.*\.(pem|key|p12|pfx|keystore|jks)|credentials(\..*)?|\.git-credentials|secrets?\.(json|ya?ml|toml))$/i;

const isSecret = (name) => SECRET.test(name);

// Where the user keeps their projects, and how far down to look in each.
export function defaultRoots(home = os.homedir()) {
  return [[home, 2], ...['Documents', 'Developer', 'Projects', 'projects', 'Code', 'code', 'src', 'dev', 'Sites', 'Desktop', 'ReaperProjects'].map((d) => [path.join(home, d), 4])]
    .filter(([dir]) => { try { return fs.statSync(dir).isDirectory(); } catch { return false; } });
}

// The GitHub repositories (owner/name) this folder's git config points at.
function origins(dir) {
  let config = '';
  try { config = fs.readFileSync(path.join(dir, '.git', 'config'), 'utf8'); } catch { return []; }
  return [...config.matchAll(/^\s*url\s*=\s*(.+)$/gim)]
    .map((m) => /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/i.exec(m[1].trim()))
    .filter(Boolean).map((hit) => hit[1]);
}
// Does this folder's git config point at the repository (owner/name, any case)?
const originIs = (dir, want) => origins(dir).some((r) => r.toLowerCase() === want);
// The repository this folder is a copy of, or null.
export const originRepo = (dir) => origins(dir)[0] || null;

// Copies of owner/name already on this computer: git folders whose origin is it,
// the most recently changed first. A bounded look (it stops after a moment), and
// never into a repository, node_modules, the Library or hidden folders.
export function findClones(repo, { roots = defaultRoots(), ms = 2500, most = 5 } = {}) {
  const want = String(repo || '').toLowerCase();
  const found = [];
  const seen = new Map(); // folder -> the most depth it was looked at to (a deeper look later is not skipped)
  const until = Date.now() + ms;
  const skip = new Set(['node_modules', 'Library', 'Applications', 'Movies', 'Music', 'Pictures', 'dist', 'build', 'target', 'venv', '__pycache__']);
  const walk = (dir, left) => {
    if (found.length >= most || Date.now() > until) return;
    let real;
    try { real = fs.realpathSync(dir); } catch { return; }
    if (seen.has(real) && seen.get(real) >= left) return;
    seen.set(real, left);
    let entries = [];
    try { entries = fs.readdirSync(real, { withFileTypes: true }); } catch { return; }
    if (entries.some((e) => e.name === '.git' && e.isDirectory())) { if (originIs(real, want) && !found.includes(real)) found.push(real); return; }
    if (left <= 0) return;
    for (const e of entries) {
      if (e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.') && !skip.has(e.name)) walk(path.join(real, e.name), left - 1);
    }
  };
  for (const [dir, depth] of roots) walk(dir, depth);
  const changed = (d) => { try { return fs.statSync(path.join(d, '.git')).mtimeMs; } catch { return 0; } };
  return found.sort((a, b) => changed(b) - changed(a));
}

// Is this folder one he may be pointed at?
export function checkFolder(folder) {
  if (typeof folder !== 'string' || !path.isAbsolute(folder)) return { ok: false, error: 'The folder must be a full path.' };
  let real;
  try { real = fs.realpathSync(folder); } catch { return { ok: false, error: 'That folder is not there.' }; }
  let st;
  try { st = fs.statSync(real); } catch { return { ok: false, error: 'That folder is not there.' }; }
  if (!st.isDirectory()) return { ok: false, error: 'That is a file, not a folder.' };
  if (real === path.parse(real).root || real === fs.realpathSync(os.homedir())) {
    return { ok: false, error: 'That is too broad to be a project. Choose the project\'s own folder.' };
  }
  return { ok: true, folder: real, name: path.basename(real), git: fs.existsSync(path.join(real, '.git')) };
}

// A path inside the folder (given relative to it), as a real path; or an error.
// Real paths are compared, so a symlink that leads out of the folder is refused.
export function inside(folder, rel = '.') {
  const base = fs.realpathSync(folder);
  const want = path.resolve(base, String(rel || '.'));
  let real;
  try { real = fs.realpathSync(want); } catch { return { ok: false, error: 'There is no ' + JSON.stringify(String(rel)) + ' in the project.' }; }
  if (real !== base && !real.startsWith(base + path.sep)) return { ok: false, error: 'That is outside the project.' };
  const parts = path.relative(base, real).split(path.sep).filter(Boolean);
  if (parts.some((p) => p === '.git' || p === 'node_modules')) return { ok: false, error: 'That folder is not shown.' };
  if (parts.length && parts.some(isSecret)) return { ok: false, error: 'That file is kept private: it may hold secrets.' };
  return { ok: true, real, rel: parts.join('/') || '.' };
}

const looksBinary = (buf) => buf.subarray(0, 8000).includes(0);

export function list(folder, rel = '.') {
  const at = inside(folder, rel);
  if (!at.ok) return at;
  let names;
  try { names = fs.readdirSync(at.real, { withFileTypes: true }); } catch { return { ok: false, error: 'That is not a folder.' }; }
  const out = [];
  for (const e of names.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))) {
    if (e.name === '.git' || SKIPPED_DIRS.has(e.name) || isSecret(e.name)) continue;
    if (e.isDirectory()) out.push(e.name + '/');
    else if (e.isFile()) { let size = 0; try { size = fs.statSync(path.join(at.real, e.name)).size; } catch { /* gone */ } out.push(e.name + '  (' + size + ' bytes)'); }
  }
  const shown = out.slice(0, LIMITS.entries);
  return { ok: true, result: { path: at.rel, entries: shown, ...(out.length > shown.length ? { note: out.length + ' entries; the first ' + shown.length + ' shown.' } : {}) } };
}

export function read(folder, rel, from = 1, to) {
  const at = inside(folder, rel);
  if (!at.ok) return at;
  let st;
  try { st = fs.statSync(at.real); } catch { return { ok: false, error: 'That file is not there.' }; }
  if (!st.isFile()) return { ok: false, error: 'That is a folder: list it instead.' };
  if (st.size > LIMITS.fileBytes * 4) return { ok: false, error: 'That file is too large to read (' + st.size + ' bytes).' };
  const buf = fs.readFileSync(at.real);
  if (looksBinary(buf)) return { ok: false, error: 'That file is not text.' };
  const lines = buf.toString('utf8').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  const start = Math.max(1, Math.floor(Number(from)) || 1);
  const wantEnd = Number.isFinite(Number(to)) && Number(to) >= start ? Math.floor(Number(to)) : start + LIMITS.lines - 1;
  let end = Math.min(lines.length, wantEnd, start + LIMITS.lines - 1);
  let text = '';
  for (let n = start; n <= end; n++) {
    const line = n + ': ' + lines[n - 1] + '\n';
    if (text.length + line.length > LIMITS.chars) { end = n - 1; break; }
    text += line;
  }
  const more = end < lines.length;
  return { ok: true, result: { path: at.rel, lines: lines.length, from: start, to: end, text, ...(more ? { note: 'Lines ' + (end + 1) + ' to ' + lines.length + ' were not shown; ask for them with from and to.' } : {}) } };
}

export function search(folder, query, rel = '.', { ms = LIMITS.searchMs } = {}) {
  const q = String(query || '').trim().slice(0, 200);
  if (!q) return { ok: false, error: 'query must be a non-empty string' };
  const at = inside(folder, rel);
  if (!at.ok) return at;
  const base = fs.realpathSync(folder);
  const want = q.toLowerCase();
  const hits = [];
  let looked = 0;
  let stopped = false;
  const until = Date.now() + ms;
  const stack = [at.real];
  while (stack.length && !stopped) {
    const dir = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name === '.git' || SKIPPED_DIRS.has(e.name) || isSecret(e.name)) continue;
      const full = path.join(dir, e.name);
      // Never follow a link: it might lead out of the folder.
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { stack.push(full); continue; }
      if (!e.isFile()) continue;
      if (++looked > LIMITS.searchFiles || Date.now() > until) { stopped = true; break; }
      let buf;
      try { if (fs.statSync(full).size > LIMITS.fileBytes) continue; buf = fs.readFileSync(full); } catch { continue; }
      if (looksBinary(buf)) continue;
      const lines = buf.toString('utf8').split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (!lines[i].toLowerCase().includes(want)) continue;
        hits.push(path.relative(base, full).split(path.sep).join('/') + ':' + (i + 1) + ': ' + lines[i].trim().slice(0, LIMITS.lineChars));
        if (hits.length >= LIMITS.hits) { stopped = true; break; }
      }
      if (stopped) break;
    }
  }
  return { ok: true, result: { query: q, matches: hits, ...(stopped ? { note: 'Stopped early (' + (hits.length >= LIMITS.hits ? 'enough matches' : 'many files') + '): narrow the search with a path.' } : {}) } };
}
