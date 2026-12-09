// Help with the user's project (project.js): the folder he is pointed at, and
// reading it. What it refuses matters most: anything outside the folder, secrets,
// and the folders that are not the project.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as project from '../project.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures++;
}

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-project-')));
const dir = path.join(root, 'shop');
const outside = path.join(root, 'outside');
fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
fs.mkdirSync(path.join(dir, '.git'));
fs.mkdirSync(path.join(dir, 'node_modules', 'left-pad'), { recursive: true });
fs.mkdirSync(outside);
fs.writeFileSync(path.join(dir, 'package.json'), '{ "name": "shop" }\n');
fs.writeFileSync(path.join(dir, 'src', 'cart.js'), 'export function total(items) {\n  return items.reduce((a, b) => a + b.price, 0);\n}\n\n// TODO: tax\n');
fs.writeFileSync(path.join(dir, 'src', 'pay.js'), 'import { total } from "./cart.js";\nexport const pay = (items) => total(items) * 1.2;\n');
fs.writeFileSync(path.join(dir, '.env'), 'API_KEY=hunter2\n');
fs.writeFileSync(path.join(dir, 'server.pem'), '-----BEGIN-----\n');
fs.writeFileSync(path.join(dir, 'logo.png'), Buffer.from([0x89, 0x50, 0, 0, 1, 2, 3]));
fs.writeFileSync(path.join(dir, '.git', 'config'), '[core]\n');
fs.writeFileSync(path.join(dir, 'node_modules', 'left-pad', 'index.js'), 'module.exports = 1; // TODO: tax\n');
fs.writeFileSync(path.join(outside, 'diary.txt'), 'dear diary, TODO: tax\n');
// Windows lets only some users make symlinks: where it cannot, those checks are skipped.
let links = true;
try {
  fs.symlinkSync(outside, path.join(dir, 'link-out'));
  fs.symlinkSync(path.join(outside, 'diary.txt'), path.join(dir, 'diary-link.txt'));
} catch { links = false; }

// The folder itself.
let out = project.checkFolder(dir);
check('a real project folder is accepted, and it is known to be git', out.ok && out.name === 'shop' && out.git === true, JSON.stringify(out));
check('the home folder is too broad', !project.checkFolder(os.homedir()).ok);
check('the root of a disk is too broad', !project.checkFolder(path.parse(root).root).ok);
check('a file is not a folder', !project.checkFolder(path.join(dir, 'package.json')).ok);
check('a missing folder is refused', !project.checkFolder(path.join(root, 'nope')).ok);
check('a relative path is refused', !project.checkFolder('shop').ok);

// Listing.
out = project.list(dir);
const names = out.ok ? out.result.entries.join('|') : '';
check('a listing shows the project, folders first', out.ok && out.result.entries[0] === 'src/' && /package\.json/.test(names), names);
check('and not .git, node_modules, secrets or what the folder is for', !/\.git|node_modules|\.env|\.pem/.test(names), names);
out = project.list(dir, 'src');
check('a subfolder lists its files', out.ok && out.result.entries.some((e) => e.startsWith('cart.js')));

// Reading.
out = project.read(dir, 'src/cart.js');
check('a file is read with line numbers', out.ok && out.result.text.startsWith('1: export function total') && out.result.lines === 5, JSON.stringify(out));
out = project.read(dir, 'src/cart.js', 2, 3);
check('a range is read', out.ok && out.result.from === 2 && out.result.to === 3 && out.result.text.split('\n').length === 3, JSON.stringify(out));
check('reading a secret is refused', !project.read(dir, '.env').ok && !project.read(dir, 'server.pem').ok);
check('reading inside .git or node_modules is refused', !project.read(dir, '.git/config').ok && !project.read(dir, 'node_modules/left-pad/index.js').ok);
check('a binary file is not read', !project.read(dir, 'logo.png').ok && /not text/.test(project.read(dir, 'logo.png').error));
check('a path that climbs out is refused', !project.read(dir, '../outside/diary.txt').ok && /outside/.test(project.read(dir, '../outside/diary.txt').error));
check('an absolute path outside is refused', !project.read(dir, path.join(outside, 'diary.txt')).ok);
if (links) check('a symlinked file that leads out is refused', !project.read(dir, 'diary-link.txt').ok && /outside/.test(project.read(dir, 'diary-link.txt').error));
if (links) check('a symlinked folder that leads out is refused', !project.list(dir, 'link-out').ok && !project.read(dir, 'link-out/diary.txt').ok);
check('a missing file says so', !project.read(dir, 'src/none.js').ok);
check('a folder is not read', !project.read(dir, 'src').ok);
// A long file is cut, and says where.
fs.writeFileSync(path.join(dir, 'long.txt'), Array.from({ length: 1000 }, (_, i) => 'row ' + i).join('\n') + '\n');
out = project.read(dir, 'long.txt');
check('a long file is cut at a limit, and says what remains', out.ok && out.result.to === project.LIMITS.lines && /Lines 401 to 1000/.test(out.result.note), JSON.stringify(out.result && out.result.note));
out = project.read(dir, 'long.txt', 990);
check('and the rest can be asked for', out.ok && out.result.from === 990 && out.result.to === 1000 && !out.result.note);

// Search.
out = project.search(dir, 'tax');
check('a search finds matches with file and line', out.ok && out.result.matches.includes('src/cart.js:5: // TODO: tax'), JSON.stringify(out.result));
check('and never looks into node_modules, secrets or outside the folder', out.ok && out.result.matches.every((m) => /^(src\/|long\.txt)/.test(m) || !/node_modules|diary|\.env/.test(m)) && !out.result.matches.some((m) => /node_modules|diary/.test(m)), JSON.stringify(out.result));
out = project.search(dir, 'API_KEY');
check('a secret\'s contents are not found', out.ok && out.result.matches.length === 0, JSON.stringify(out.result));
out = project.search(dir, 'total', 'src');
check('a search can be narrowed to a folder, and ignores case', out.ok && out.result.matches.length >= 2 && project.search(dir, 'TOTAL', 'src').result.matches.length === out.result.matches.length);
check('an empty search is refused', !project.search(dir, '  ').ok);
fs.writeFileSync(path.join(dir, 'many.txt'), Array.from({ length: 200 }, () => 'needle').join('\n') + '\n');
out = project.search(dir, 'needle');
check('a search with too many matches stops, and says so', out.ok && out.result.matches.length === project.LIMITS.hits && /Stopped early/.test(out.result.note), JSON.stringify(out.result.note));

// --- Finding a repository's copy on this computer
const home = path.join(root, 'home');
const gitRepo = (where, url) => { fs.mkdirSync(path.join(where, '.git'), { recursive: true }); fs.writeFileSync(path.join(where, '.git', 'config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = ' + url + '\n'); };
gitRepo(path.join(home, 'Documents', 'code', 'still'), 'https://github.com/Me/Still.git');
gitRepo(path.join(home, 'Developer', 'still-ssh'), 'git@github.com:me/still.git');
gitRepo(path.join(home, 'Documents', 'code', 'other'), 'https://github.com/me/other.git');
gitRepo(path.join(home, 'Documents', 'code', 'stiller'), 'https://github.com/me/stiller.git');
gitRepo(path.join(home, 'Documents', 'code', 'fork'), 'https://github.com/someone/still.git');
gitRepo(path.join(home, 'Documents', 'node_modules', 'dep', 'still'), 'https://github.com/me/still.git');
gitRepo(path.join(home, 'Library', 'Caches', 'still'), 'https://github.com/me/still.git');
gitRepo(path.join(home, 'Documents', 'code', 'still', 'vendor', 'inner'), 'https://github.com/me/still.git');
gitRepo(path.join(home, 'Documents', 'a', 'b', 'c', 'd', 'e', 'deep'), 'https://github.com/me/still.git');
fs.utimesSync(path.join(home, 'Documents', 'code', 'still', '.git'), new Date(1e9), new Date(1e9));
const roots = [[home, 2], [path.join(home, 'Documents'), 4], [path.join(home, 'Developer'), 4]];
const clones = project.findClones('me/still', { roots });
const copies = clones.map((c) => path.relative(home, c));
check('a repository\'s copies are found by their origin, https or ssh, whatever the case', copies.length === 2 && copies.includes(path.join('Documents', 'code', 'still')) && copies.includes(path.join('Developer', 'still-ssh')), copies.join());
check('the most recently changed comes first', copies[0] === path.join('Developer', 'still-ssh'), copies.join());
check('a similar name, another owner\'s fork and another repository are not it', !copies.some((n) => /stiller|fork|other/.test(n)));
check('node_modules, the Library, folders inside a repository and folders too deep are not looked into', !copies.some((n) => /node_modules|Library|vendor|deep/.test(n)));
check('nothing found is an empty list', project.findClones('me/never', { roots }).length === 0 && project.findClones('', { roots }).length === 0);
check('a look that is out of time stops', project.findClones('me/still', { roots, ms: -1 }).length === 0);
if (links) {
  fs.symlinkSync(path.join(home, 'Documents'), path.join(home, 'Documents', 'loop'));
  check('a link back up the tree does not loop', project.findClones('me/still', { roots }).length === 2);
}

fs.rmSync(root, { recursive: true, force: true });
console.log(failures ? failures + ' check(s) failed' : 'All project checks passed');
process.exit(failures ? 1 : 0);
