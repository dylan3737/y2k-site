// Where the windows are (windows.js) and where a ladybug may crawl (renderer/perch.js).
import * as win from '../windows.js';
import * as perch from '../renderer/perch.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + String(detail).slice(0, 300) + ')' : ''}`);
  if (!ok) failures++;
}

// --- Reading
check('a list is read as whole-numbered windows', JSON.stringify(win.parse('[{"id":5,"pid":9,"x":10.4,"y":40,"w":800,"h":600}]')) === '[{"id":5,"pid":9,"x":10,"y":40,"w":800,"h":600}]');
check('rubbish is no windows', win.parse('nope').length === 0 && win.parse('{"a":1}').length === 0 && win.parse('').length === 0 && win.parse('[1,"x",null,{"id":"a"}]').length === 0);
check('an empty or negative size is dropped', win.parse('[{"id":1,"x":0,"y":0,"w":0,"h":5},{"id":2,"x":0,"y":0,"w":5,"h":-1}]').length === 0);

const area = { x: 0, y: 25, width: 1440, height: 875 }; // under a menu bar
const raw = [
  { id: 1, pid: 100, x: 100, y: 200, w: 900, h: 600 },   // a normal window
  { id: 2, pid: 999, x: 300, y: 300, w: 500, h: 400 },   // his own
  { id: 3, pid: 101, x: 0, y: 25, w: 1440, h: 875 },     // maximised: its top is the top of the screen
  { id: 4, pid: 102, x: 200, y: 500, w: 100, h: 60 },    // too small
  { id: 5, pid: 103, x: 1400, y: 300, w: 400, h: 300 },  // all but off the right
  { id: 6, pid: 104, x: 50, y: 880, w: 600, h: 300 },    // its top is at the very bottom
  { id: 7, pid: 105, x: 600, y: 150, w: 700, h: 500 }
];
const use = win.usable(raw, { area, ownPids: [999] });
check('his own windows, tiny ones, maximised ones and ones at the very bottom are left out', JSON.stringify(use.map((w) => w.id)) === '[1,7]', JSON.stringify(use));
check('positions are relative to the overlay', use[0].x === 100 && use[0].y === 175 && use[1].y === 125, JSON.stringify(use));
check('a window all but off the screen is left out', !use.some((w) => w.id === 5));
check('a scaling function is applied (Windows pixels to DIPs)', win.usable([{ id: 1, pid: 1, x: 200, y: 400, w: 1800, h: 1200 }], { area, toDip: (r) => ({ x: r.x / 2, y: r.y / 2, width: r.width / 2, height: r.height / 2 }) })[0].w === 900);
check('at most a dozen', win.usable(Array.from({ length: 30 }, (_, i) => ({ id: i, pid: 1, x: 100, y: 200, w: 500, h: 400 })), { area }).length === win.MOST);
check('the macOS script asks for outlines only, never titles', !/kCGWindowName/.test(win.MAC_SCRIPT) && /kCGWindowBounds/.test(win.MAC_SCRIPT));
check('the Windows script asks for outlines only, never titles', !/GetWindowText/.test(win.WIN_SCRIPT));
let ran = null;
const got = await win.read({ platform: 'darwin', run: (cmd, args, o, cb) => { ran = cmd; cb(null, '[{"id":1,"pid":2,"x":0,"y":0,"w":10,"h":10}]'); } });
check('on macOS it asks osascript', ran === 'osascript' && got.length === 1);
check('a failing script is no windows', (await win.read({ platform: 'darwin', run: (c, a, o, cb) => cb(new Error('x')) })).length === 0);
check('on Linux there is nothing to ask', (await win.read({ platform: 'linux' })).length === 0);
const real = process.platform === 'darwin' ? await win.read() : [];
check('on this Mac the real list is whole windows', process.platform !== 'darwin' || real.every((w) => Number.isInteger(w.id) && w.w > 0), JSON.stringify(real).slice(0, 120));

// --- Where a ladybug may crawl
const A = { id: 1, x: 100, y: 200, w: 600, h: 400 };
const B = { id: 2, x: 400, y: 300, w: 500, h: 300 };
let e = perch.edges([A]);
check('a lone window has its top edge, off its corners', e.length === 1 && e[0].y === 200 && e[0].x0 === 100 + perch.EDGE_PAD && e[0].x1 === 700 - perch.EDGE_PAD, JSON.stringify(e));
e = perch.edges([A, B]);
check('a window in front does not hide a window it does not cover', e.filter((x) => x.id === 1).length === 1 && e.filter((x) => x.id === 2).length === 1);
e = perch.edges([B, A]); // B in front of A: B's top (y 300) is inside A's rows? A is behind, so A's edge at 200 is above B: visible; B's edge at 300 lies inside A (behind): visible
check('the order is front to back', e.length === 2);
e = perch.edges([{ id: 1, x: 400, y: 150, w: 500, h: 500 }, { id: 2, x: 100, y: 300, w: 600, h: 300 }]); // 1 in front, covering 2's top edge from x 400 on
const hidden = e.filter((x) => x.id === 2);
check('a window in front hides the part of the edge it covers', hidden.length === 1 && hidden[0].x0 === 114 && hidden[0].x1 === 400, JSON.stringify(hidden));
e = perch.edges([{ id: 1, x: 300, y: 150, w: 100, h: 500 }, { id: 2, x: 100, y: 300, w: 600, h: 300 }]); // a narrow one in front splits it
check('a narrow window in front splits the edge in two', e.filter((x) => x.id === 2).length === 2, JSON.stringify(e.filter((x) => x.id === 2)));
e = perch.edges([{ id: 1, x: 90, y: 100, w: 700, h: 600 }, { id: 2, x: 100, y: 300, w: 600, h: 300 }]);
check('a window that covers it all hides it', e.filter((x) => x.id === 2).length === 0);
check('a stretch that is too short is not worth walking', perch.edges([{ id: 1, x: 0, y: 200, w: 80, h: 100 }]).length === 0);
check('stillOn: a spot on its window\'s edge is, one in front of it is not', perch.stillOn([A], 1, 200) && !perch.stillOn([A], 1, 690) && !perch.stillOn([A], 9, 200) && !perch.stillOn([{ id: 3, x: 150, y: 100, w: 200, h: 500 }, A], 1, 200));

console.log(failures ? failures + ' check(s) failed' : 'All windows checks passed');
process.exit(failures ? 1 : 0);
