// How the reaper looks: a small hooded figure in black and gold, drawn live on
// a canvas. Every shape is an outline whose points are moved a little each
// frame (the cloak ripples, the hood sways, the tail streams), so there are no
// sprite sheets: one state blends into the next, a robe or a blade is only a
// set of colours, and he is sharp on any screen.
//
// paint() draws one pose; createLook() at the end of the file runs him on the
// page: it reads his state from the classes app.js puts on #reaper.

// --- Colours -----------------------------------------------------------------
// o outline, c cloth (light, middle, dark), tail and edge the cloak's lining,
// sh shade, hi highlight, rim the light on his back, n the night inside the
// cloak, g1 g2 trim, e1 e2 and glow the eyes, void the dark in the hood.
const OWN = { o: '#08080a', c: ['#4a4a55', '#2a2a32', '#131318'], tail: '#3d3526', edge: '#57503c', sh: '#08080b', hi: '#a9a9b8', rim: '#ffc75a',
  n: ['#0b0a10', '#241d2c', '#6b4a1e'], star: '#ffe9a8', void: '#171006', glow: '#ffb020', e1: '#ffe28a', e2: '#ffab1a', g1: '#d99a2b', g2: '#ffd978',
  w: ['#2c211a', '#5e4630', '#a5845a'] };
const ROBES = {
  crimson: OWN,
  bone: { ...OWN, o: '#1c1712', c: ['#f6efe0', '#d5c9b2', '#94866f'], tail: '#bfae90', edge: '#f3ead6', sh: '#4a3e30', hi: '#ffffff', rim: '#fff2cf',
    n: ['#1a130f', '#3a2a22', '#8a6238'], g1: '#b98532', g2: '#ffdf94' },
  moss: { ...OWN, o: '#08110a', c: ['#5f8f52', '#355e36', '#17301d'], tail: '#3c5a2c', edge: '#7a9a58', sh: '#0a180d', hi: '#cdeebb', rim: '#d6f08a',
    n: ['#08110b', '#1a3324', '#4c6a2a'], star: '#efffc2', void: '#0a1408' },
  gold: { ...OWN, o: '#1d1204', c: ['#ffdc7c', '#dc9f33', '#8a5615'], tail: '#b57a20', edge: '#ffe6a0', sh: '#4c2c08', hi: '#fff8dc', rim: '#fff0b8',
    n: ['#140c08', '#38200f', '#8a4e16'], g1: '#3b2a1c', g2: '#8a6a3c' },
  void: { ...OWN, o: '#040206', c: ['#2c1f42', '#150d24', '#07040e'], tail: '#2a1646', edge: '#4a2a78', sh: '#030106', hi: '#9a7ad0', rim: '#c08aff',
    n: ['#050209', '#1c0c34', '#5a2c9c'], star: '#e2ccff', void: '#0d0618', glow: '#a050ff', e1: '#ecd8ff', e2: '#b070ff', g1: '#8a5ad0', g2: '#d8b8ff' },
  // These dress his own iron scythe to match, too (a bought blade keeps its colours).
  // (Moonlit keeps the id of the Midnight robe it took over from: saves hold it.)
  midnight: { o: '#060a14', c: ['#4d648c', '#26395c', '#101b33'], tail: '#5f7fa8', edge: '#8ea6c8', sh: '#070d1b', hi: '#c4d6f0', rim: '#dfeaff',
    n: ['#070b18', '#16264a', '#4a78a8'], star: '#ffffff', void: '#0b1428', glow: '#bcd6ff', e1: '#f4f8ff', e2: '#c3d8fa', g1: '#aab8cf', g2: '#f4f8ff',
    w: ['#1a2233', '#3d4d6b', '#8397b8'],
    iron: { b: ['#ffffff', '#dbe4f2', '#7f90ad'], trim: '#aab8cf', trim2: '#f4f8ff', glow: 'rgba(188, 214, 255, 0.4)', gem: ['#ffffff', '#f4f8ff', '#c3d8fa'], trail: '222, 234, 255' } },
  twilight: { o: '#14070a', c: ['#c8623e', '#8a2f4a', '#3b1630'], tail: '#e88a3e', edge: '#f0a860', sh: '#1d0a1a', hi: '#ffc9a0', rim: '#ffb25c',
    n: ['#160a22', '#4a1f4c', '#e07a3a'], star: '#fff0c8', void: '#220c14', glow: '#ffab3d', e1: '#ffe7a0', e2: '#ffae2e', g1: '#e0a53a', g2: '#ffe3a0',
    w: ['#2b1a1c', '#5c3b38', '#a87e6c'],
    iron: { b: ['#ffffff', '#e8dde0', '#97838c'], trim: '#e0a53a', trim2: '#ffe3a0', glow: 'rgba(255, 171, 61, 0.4)', gem: ['#ffffff', '#ffe7a0', '#ffae2e'], trail: '255, 190, 110' } },
  rose: { o: '#150a16', c: ['#d27a9c', '#8f4470', '#46213f'], tail: '#a3527d', edge: '#e59ab4', sh: '#2a1029', hi: '#ffd6e2', rim: '#ffa9c8',
    n: ['#1a0f2c', '#3e2258', '#b0568a'], star: '#fff0d8', void: '#1d0b1f', glow: '#ff7fb4', e1: '#ffd0e2', e2: '#ff6fa8', g1: '#d9b27a', g2: '#fff0c4',
    w: ['#30202e', '#66465e', '#b08aa2'],
    iron: { b: ['#ffffff', '#e6dcee', '#9a88ae'], trim: '#d9b27a', trim2: '#fff0c4', glow: 'rgba(255, 127, 180, 0.4)', gem: ['#fff4f8', '#ffd0e2', '#ff6fa8'], trail: '255, 170, 204' } },
  frostbite: { o: '#0a1220', c: ['#eaf3fb', '#a9c2da', '#5d7a9c'], tail: '#8db6d8', edge: '#ffffff', sh: '#2f4766', hi: '#ffffff', rim: '#9fe6ff',
    n: ['#0c1734', '#1d3a70', '#4c9ad0'], star: '#ffffff', void: '#06152a', glow: '#3fb8ff', e1: '#bdeeff', e2: '#2f9bff', g1: '#7f95b5', g2: '#e3efff',
    w: ['#22304a', '#4a6284', '#9bb4d2'],
    iron: { b: ['#ffffff', '#d3e4f2', '#7899bb'], trim: '#7f95b5', trim2: '#e3efff', glow: 'rgba(63, 184, 255, 0.4)', gem: ['#ffffff', '#bdeeff', '#2f9bff'], trail: '176, 226, 255' } },
  bloodmoon: { o: '#0d0508', c: ['#8e2a38', '#571626', '#260c18'], tail: '#7a1c2c', edge: '#a53a42', sh: '#14060d', hi: '#ee9a92', rim: '#ff6a55',
    n: ['#0d0810', '#2a1020', '#7a2430'], star: '#ffd9b0', void: '#1c070b', glow: '#ff3b2f', e1: '#ffb08a', e2: '#ff4a30', g1: '#b9bdc9', g2: '#f3f5fb',
    w: ['#2a1a20', '#5a3c42', '#a07a7c'],
    iron: { b: ['#ffffff', '#d5d9e4', '#7f8598'], trim: '#b9bdc9', trim2: '#f3f5fb', glow: 'rgba(255, 59, 47, 0.4)', gem: ['#fff0e6', '#ffb08a', '#ff4a30'], trail: '255, 140, 116' } }
};
// The scythe: b the blade, d its dark back, line and trim along it, edge the
// cutting edge, glow around it, gem in its collar.
const BLADES = {
  iron: { b: ['#ffffff', '#dcdde3', '#868893'], d: ['#777b8e', '#3f4250', '#22242e'], line: '#a6aabc', edge: '#ffffff', trim: '#d99a2b', trim2: '#ffd978', glow: 'rgba(255, 176, 32, 0.35)', gem: ['#fff6d8', '#ffe28a', '#ffab1a'], trail: '255, 214, 120' },
  bone: { b: ['#fffdf4', '#ece2cc', '#a89a80'], d: ['#cbbfa6', '#94876e', '#5c5140'], line: '#f4ecd8', edge: '#ffffff', trim: '#8a6a3c', trim2: '#e2c894', glow: 'rgba(240, 232, 220, 0.5)', gem: ['#ffffff', '#f4e8d0', '#c0a878'], trail: '244, 236, 216' },
  frost: { b: ['#ffffff', '#c4ecff', '#5aa8dc'], d: ['#6aa2cc', '#2e5f92', '#163458'], line: '#c8f0ff', edge: '#ffffff', trim: '#8fd8ff', trim2: '#e4f8ff', glow: 'rgba(120, 210, 255, 0.7)', gem: ['#ffffff', '#c8f2ff', '#4cb8ff'], trail: '160, 226, 255' },
  ember: { b: ['#fff4d0', '#ffb45c', '#d4421a'], d: ['#8a3a22', '#571c12', '#2c0c0a'], line: '#ff9a4a', edge: '#fff2c4', trim: '#ff7a2e', trim2: '#ffd08a', glow: 'rgba(255, 110, 40, 0.7)', gem: ['#fff2c4', '#ffa04a', '#ff4a1a'], trail: '255, 140, 64' },
  gilded: { b: ['#fffbe2', '#ffd766', '#c08420'], d: ['#c4892c', '#855414', '#4a2c0a'], line: '#ffe9a4', edge: '#fffdf0', trim: '#fff0b4', trim2: '#ffffff', glow: 'rgba(255, 206, 84, 0.65)', gem: ['#ffffff', '#ffe28a', '#ffab1a'], trail: '255, 222, 120' },
  wraithbane: { b: ['#e6ffe2', '#7cf09a', '#1f7a52'], d: ['#3c2456', '#1e0f30', '#0c0616'], line: '#7a4ab8', edge: '#eaffe8', trim: '#a05cf0', trim2: '#dcb8ff', glow: 'rgba(110, 255, 150, 0.7)', gem: ['#f0ffec', '#96ffb0', '#28c868'], trail: '140, 255, 170' }
};

// --- Shapes ------------------------------------------------------------------
// In the drawing's own units: about 600 from the top of the hood to the hem.
const CLOAK = 'M178 476 C162 540 172 598 130 652 C174 646 206 624 228 602 C238 636 264 664 302 684 C296 652 304 628 320 614 C342 650 392 674 448 668 C420 648 412 628 420 608 C466 632 528 624 564 586 C590 556 584 512 550 506 C562 530 540 550 512 540 C470 526 444 496 434 460Z';
const CAPE = 'M206 378 C168 404 146 442 138 488 C166 506 206 502 240 514 C264 523 282 534 298 550 C314 533 338 519 366 512 C400 504 438 508 472 490 C466 444 450 406 424 380 C372 426 258 426 206 378Z';
const HOOD = 'M170 402 C134 330 144 240 200 182 C246 134 308 104 364 86 C396 76 416 88 418 114 C421 150 442 174 460 210 C486 268 482 346 444 402 C400 432 344 444 298 456 C246 444 198 426 170 402Z';
const FACE = 'M205 384 C182 302 206 234 268 204 C284 196 302 196 318 204 C382 236 412 302 391 380 C350 400 246 402 205 384Z';
const TRIM = 'M205 384 C182 302 206 234 268 204 C284 196 302 196 318 204 C382 236 412 302 391 380';
const COWL = 'M168 380 C202 344 254 366 298 372 C344 366 396 340 446 374 C452 398 410 430 298 458 C210 438 164 412 168 380Z';
const EYES = [[252, 294], [337, 294]];
const STARS = [[300, 540, 3], [326, 566, 2], [292, 590, 2.4], [340, 602, 2], [318, 630, 2.2], [366, 628, 2.8], [380, 650, 2], [348, 530, 2]];
const MOTES = [[598, 470, 5], [576, 430, 3], [620, 520, 3.4], [606, 400, 2.4], [500, 650, 3]];
const BLADE = 'M44 -74 C-52 0 -126 110 -142 220 C-152 296 -138 358 -98 424 C-113 344 -108 272 -90 202 C-68 122 -20 50 44 -74Z';
const SHAFT = 'M90 130 C78 262 122 420 112 776';

// An outline as numbers: [op, x, y, ...], every point absolute.
const outlines = new Map();
function outline(d) {
  let list = outlines.get(d);
  if (list) return list;
  list = [];
  for (const [, op, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    list.push([op, ...(rest.match(/-?[\d.]+/g) || []).map(Number)]);
  }
  outlines.set(d, list);
  return list;
}

const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const soft = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// --- How cloth moves -----------------------------------------------------------
// Where a point of him is in this pose. One field moves every shape, so the
// layers never come apart. The answer is left in `at`.
const at = { x: 0, y: 0 };
const NECK = { x: 298, y: 452 };

function bend(x, y, pose) {
  const { sway, ripple, stream, sleep } = pose;
  let nx = x;
  let ny = y;
  const hem = soft((y - 496) / 180);
  const tail = soft((x - 430) / 140) * soft((y - 470) / 50);
  const tip = soft((225 - y) / 140) * soft((x - 210) / 130);
  if (hem > 0) {
    // Moving, the hem swings out behind him, the tail least (it is there already).
    const a = stream * 0.52 * hem * (1 - 0.4 * tail);
    if (a) {
      const rx = nx - NECK.x;
      const ry = ny - 480;
      const wide = 1 + 0.16 * stream * tail;
      nx = NECK.x + (rx * Math.cos(a) + ry * Math.sin(a)) * wide;
      ny = 480 - rx * Math.sin(a) + ry * Math.cos(a);
    }
    const s = Math.sin(sway - y * 0.012 + x * 0.006);
    nx += hem * (1 - 0.5 * tail) * ripple * s;
    ny += hem * ripple * 0.5 * Math.sin(sway - x * 0.021);
    // Asleep, it settles and spreads.
    nx += (x - NECK.x) * 0.13 * sleep * hem;
    ny -= 16 * sleep * hem;
  }
  if (tail > 0) {
    ny += tail * ripple * 1.5 * Math.sin(sway - x * 0.014 + 0.6) + tail * sleep * 34;
    nx += tail * ripple * 0.5 * Math.cos(sway - 0.4);
  }
  if (tip > 0) {
    nx += tip * (ripple * 0.75 * Math.sin(sway - 1.2) + stream * 44 + sleep * 26);
    ny += tip * (ripple * 0.3 * Math.cos(sway - 1.2) + stream * 20 + sleep * 40);
  }
  // Breath: his shoulders and head rise a little.
  ny -= pose.breath * soft((640 - y) / 260);
  const head = soft((478 - y) / 60);
  if (head > 0 && pose.nod) {
    const a = pose.nod * head;
    const rx = nx - NECK.x;
    const ry = ny - NECK.y;
    nx = NECK.x + rx * Math.cos(a) - ry * Math.sin(a);
    ny = NECK.y + rx * Math.sin(a) + ry * Math.cos(a);
  }
  at.x = nx;
  at.y = ny;
}

// Lays an outline down as the canvas's path, bent by the pose (or not).
function trace(g, d, pose) {
  g.beginPath();
  for (const p of outline(d)) {
    if (p[0] === 'Z') { g.closePath(); continue; }
    if (!pose) {
      if (p[0] === 'M') g.moveTo(p[1], p[2]);
      else if (p[0] === 'L') g.lineTo(p[1], p[2]);
      else for (let i = 1; i < p.length; i += 6) g.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
      continue;
    }
    if (p[0] === 'C') {
      for (let i = 1; i < p.length; i += 6) {
        bend(p[i], p[i + 1], pose);
        const ax = at.x, ay = at.y;
        bend(p[i + 2], p[i + 3], pose);
        const bx = at.x, by = at.y;
        bend(p[i + 4], p[i + 5], pose);
        g.bezierCurveTo(ax, ay, bx, by, at.x, at.y);
      }
    } else {
      bend(p[1], p[2], pose);
      if (p[0] === 'M') g.moveTo(at.x, at.y);
      else g.lineTo(at.x, at.y);
    }
  }
}

const straight = (g, x1, y1, x2, y2, ...stops) => {
  const fill = g.createLinearGradient(x1, y1, x2, y2);
  for (const [o, c] of stops) fill.addColorStop(o, c);
  return fill;
};

// --- The parts that never bend: drawn once, kept as pictures ---------------------
function sheet(w, h) {
  const node = document.createElement('canvas');
  node.width = Math.ceil(w);
  node.height = Math.ceil(h);
  return node;
}

// The scythe, standing upright with its blade to the left: `k` pixels a unit.
const SC = { x: -176, y: -110, w: 330, h: 980 };
function scythePicture(robe, blade, k) {
  const node = sheet(SC.w * k, SC.h * k);
  const g = node.getContext('2d');
  g.scale(k, k);
  g.translate(-SC.x, -SC.y);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const O = robe.o;
  const line = (d, c, w, a = 1) => { g.globalAlpha = a; trace(g, d); g.strokeStyle = c; g.lineWidth = w; g.stroke(); g.globalAlpha = 1; };
  const area = (d, c, a = 1) => { g.globalAlpha = a; trace(g, d); g.fillStyle = c; g.fill(); g.globalAlpha = 1; };
  // Where the shaft is at a height.
  const sx = (y) => {
    let l = 0, h = 1;
    const curve = (t, a, b, c, d) => { const q = 1 - t; return q ** 3 * a + 3 * q * q * t * b + 3 * q * t * t * c + t ** 3 * d; };
    for (let i = 0; i < 24; i++) { const t = (l + h) / 2; if (curve(t, 130, 262, 420, 776) < y) l = t; else h = t; }
    return curve(l, 90, 78, 122, 112);
  };
  line(SHAFT, O, 22);
  line(SHAFT, straight(g, 84, 150, 112, 690, [0, robe.w[1]], [1, robe.w[0]]), 13);
  line('M87 130 C75 262 119 420 109 770', robe.w[2], 3, 0.75);
  for (const y0 of [250, 560]) {
    for (let i = 0; i < 7; i++) { const y = y0 + i * 11, x = sx(y); line(`M${x - 7} ${y + 4} L${x + 7} ${y - 4}`, OWN.c[2], 6); }
  }
  for (const y of [238, 334, 548, 728]) {
    line(`M${sx(y) - 8} ${y} L${sx(y) + 8} ${y}`, O, 12);
    line(`M${sx(y) - 7} ${y} L${sx(y) + 7} ${y}`, blade.trim, 6);
  }
  const spike = 'M101 760 L125 760 L121 786 L113 822 L104 786Z';
  area(spike, blade.trim);
  line(spike, O, 7);
  line('M108 766 L112 804', blade.trim2, 4);
  const steel = straight(g, 20, -20, -150, 300, [0, blade.d[0]], [0.45, blade.d[1]], [1, blade.d[2]]);
  const arm = 'M-56 46 C-10 62 40 92 86 104 L90 136 C40 124 -20 102 -78 82Z';
  area(arm, steel);
  line(arm, O, 8);
  line('M-56 62 C-4 76 42 102 86 113', blade.line, 7);
  line('M-6 74 L8 100', blade.trim, 6);
  line('M36 98 L46 122', blade.trim, 6);
  g.save();
  g.shadowColor = blade.glow;
  g.shadowBlur = 18 * k;
  area(BLADE, straight(g, 40, 20, -90, 380, [0, blade.b[0]], [0.4, blade.b[1]], [1, blade.b[2]]));
  g.restore();
  line(BLADE, O, 8);
  g.save();
  trace(g, BLADE);
  g.clip();
  area('M44 -74 C-52 0 -126 110 -142 220 C-152 296 -138 358 -98 424 C-130 350 -134 284 -121 212 C-100 126 -40 36 44 -74Z', steel);
  area('M-140 70 L-116 70 L-84 330 L-112 330Z', '#fff', 0.16);
  line('M44 -74 C-52 0 -126 110 -142 220 C-152 296 -138 358 -98 424', blade.line, 11);
  line('M44 -74 C-40 36 -100 126 -121 212 C-134 284 -130 350 -99 420', blade.trim, 4.5);
  line('M44 -74 C-20 50 -68 122 -90 202 C-108 272 -113 344 -98 424', blade.edge, 11);
  g.restore();
  const collar = 'M72 88 C86 78 106 78 120 88 C130 104 130 134 120 150 C106 160 88 160 74 150 C64 134 62 106 72 88Z';
  area(collar, blade.trim);
  line(collar, O, 8);
  line('M80 92 C92 86 102 86 112 92', blade.trim2, 5);
  line('M80 146 C92 152 104 152 114 146', 'rgba(60, 30, 0, 0.5)', 5);
  const gem = 'M97 96 L111 118 L97 142 L83 118Z';
  area(gem, straight(g, 0, 96, 0, 142, [0, blade.gem[0]], [0.45, blade.gem[1]], [1, blade.gem[2]]));
  line(gem, O, 5);
  line('M97 104 L91 118', '#fff', 3);
  return node;
}

// An eye, wide open, with its glow.
const EYE = { rx: 22.5, ry: 30, pad: 34 };
function eyePicture(robe, k) {
  const w = (EYE.rx + EYE.pad) * 2;
  const h = (EYE.ry + EYE.pad) * 2;
  const node = sheet(w * k, h * k);
  const g = node.getContext('2d');
  g.scale(k, k);
  g.translate(w / 2, h / 2);
  g.scale(1, EYE.ry / EYE.rx);
  const fill = g.createRadialGradient(0, -3.6, 0, 0, -3.6, EYE.rx * 1.16);
  fill.addColorStop(0, '#fffbe9');
  fill.addColorStop(0.45, robe.e1);
  fill.addColorStop(1, robe.e2);
  g.fillStyle = fill;
  g.shadowColor = robe.glow;
  g.shadowBlur = 18 * k;
  g.beginPath();
  g.arc(0, 0, EYE.rx, 0, TAU);
  g.fill();
  return node;
}

// --- One pose, drawn -------------------------------------------------------------
// The scythe on his back: the point (100, 420) of its shaft behind his spine,
// blade down and to the front.
const SLUNG = { x: 306, y: 376, turn: -142, grip: 420, roll: -1 };

export const REST_POSE = { sway: 0, ripple: 0, stream: 0, sleep: 0, breath: 0, nod: 0, lean: 0, x: 0, y: 0, open: 1, dim: 0, time: 0, face: 1, reach: 0, scythe: SLUNG, front: false, trail: null };

export function paint(g, pose, kit) {
  const P = kit.robe;
  const O = P.o;
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // The whole of him leans about his middle, and drifts.
  g.translate(298 + pose.x, 560 + pose.y);
  g.rotate(pose.lean);
  g.translate(-298, -560);

  const area = (d, c, a = 1) => { g.globalAlpha = a; trace(g, d, pose); g.fillStyle = c; g.fill(); g.globalAlpha = 1; };
  const line = (d, c, w, a = 1) => { g.globalAlpha = a; trace(g, d, pose); g.strokeStyle = c; g.lineWidth = w; g.stroke(); g.globalAlpha = 1; };
  const within = (d, draw) => { g.save(); trace(g, d, pose); g.clip(); draw(); g.restore(); };
  const F = kit.fills || (kit.fills = fillsFor(g, P));

  const scythe = () => {
    const s = pose.scythe;
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.turn * Math.PI / 180);
    g.scale(Math.abs(s.roll) < 0.16 ? 0.16 : s.roll, 1);
    g.translate(-100, -s.grip);
    g.drawImage(kit.scythe, SC.x, SC.y, SC.w, SC.h);
    g.restore();
  };
  if (!pose.front) scythe();

  // A faint light around him: wide, thin strokes, which cost far less than a blur.
  const halo = 1 - 0.6 * pose.dim;
  for (const [w, a] of [[58, 0.022], [44, 0.034], [31, 0.048], [19, 0.07]]) line(CLOAK + HOOD, P.glow, w, a * halo);

  // The cloak, with the night inside it.
  area(CLOAK, F.cloak);
  line(CLOAK, O, 8);
  within(CLOAK, () => {
    area('M262 470 C246 540 258 610 302 684 L318 612 C342 648 390 670 446 668 C396 612 360 548 354 470Z', F.night);
    g.fillStyle = P.star;
    STARS.forEach(([x, y, r], i) => {
      bend(x, y, pose);
      const R = r * (1 + 0.35 * Math.sin(pose.time * 1.7 + i * 2.1)) * (1 - 0.4 * pose.dim);
      spark(g, at.x, at.y, R * 2.2, R * 0.6);
    });
    area('M354 470 C362 548 398 614 448 670 L470 660 C420 604 388 540 382 470Z', P.edge, 0.9);
    area('M262 470 C246 540 256 606 296 676 L280 672 C240 612 228 544 240 470Z', P.edge, 0.9);
    line('M354 470 C362 548 398 614 448 670', P.g1, 3);
    line('M262 470 C246 540 256 606 300 680', P.g1, 3);
    area('M150 470 L470 470 L474 508 C438 528 400 522 366 532 C338 540 314 552 298 570 C282 554 264 542 240 534 C206 522 166 526 150 510Z', P.sh, 0.65);
    area('M216 500 C214 540 214 566 204 610 C196 580 198 540 200 510Z', P.sh, 0.6);
    area('M410 490 C432 540 476 576 536 580 C480 600 430 570 404 520Z', P.sh, 0.5);
    area('M470 520 C510 556 560 550 562 516 C584 544 556 588 500 600 C548 580 560 556 548 548 C526 560 494 548 470 520Z', P.rim, 0.7);
  });

  // His sleeves, out from under the cape when he holds the scythe.
  if (pose.reach > 0.02) for (const h of hands(pose)) sleeve(g, h, pose.reach, P);

  // The shoulder cape.
  area(CAPE, F.cape);
  line(CAPE, O, 8);
  within(CAPE, () => {
    area('M196 372 C250 436 380 438 436 374 L450 400 C384 470 246 466 178 408Z', P.sh, 0.8);
    area('M176 430 C188 464 220 486 262 500 C216 498 174 484 158 462Z M452 428 C434 466 396 490 346 502 C400 504 446 492 464 468Z M262 452 C270 486 284 512 298 534 C296 506 288 478 278 456Z M340 454 C332 480 320 506 304 528 C322 512 346 490 358 456Z', P.sh, 0.6);
    area('M178 412 C160 436 150 460 146 482 L158 488 C162 462 174 438 192 420Z', P.hi, 0.5);
    line('M138 480 C166 498 206 494 240 506 C264 515 282 526 298 541 C314 525 338 511 366 504 C400 496 438 500 472 482', P.g1, 5);
    line('M138 472 C166 490 206 486 240 498 C264 507 282 518 298 533 C314 517 338 503 366 496 C400 488 438 492 472 474', P.sh, 3, 0.8);
  });

  // The hood.
  area(HOOD, F.hood);
  line(HOOD, O, 8);
  within(HOOD, () => {
    area('M400 84 C414 88 418 100 418 114 C421 150 442 174 460 210 C486 268 482 346 444 402 L392 420 C438 340 424 252 372 196 C378 156 388 116 400 84Z', P.sh, 0.6);
    area('M396 96 C350 124 318 150 304 188 C336 150 366 128 396 96Z M404 104 C390 146 390 184 408 228 C406 178 408 142 404 104Z M186 222 C210 220 230 228 244 240 C226 214 206 206 192 208Z M160 306 C178 306 190 314 196 326 C194 302 182 290 164 284Z M432 262 C446 300 446 344 430 380 C434 340 436 302 432 262Z', P.sh, 0.8);
    area('M156 306 C154 250 182 204 222 170 C266 134 318 112 366 98 C316 126 258 152 226 194 C194 234 176 270 176 312Z', P.hi, 0.5);
    line('M416 104 C418 150 440 174 458 212 C484 268 480 346 442 402', P.rim, 7, 0.85);
  });

  // The dark in it, and his eyes.
  area(FACE, F.face);
  within(FACE, () => {
    bend(296, 374, pose);
    g.save();
    g.translate(at.x, at.y);
    g.scale(1, 0.44);
    g.globalAlpha = 0.34 * (1 - 0.55 * pose.dim);
    g.fillStyle = F.breath;
    g.fillRect(-120, -130, 240, 260);
    g.restore();
    line(TRIM, '#000', 34, 0.55);
  });
  for (const [x, y] of EYES) eye(g, x, y, pose, kit);
  line(TRIM, O, 13);
  line(TRIM, P.g1, 6);

  // The wrap over the lower half of his face, and its clasp.
  area(COWL, F.cowl);
  line(COWL, O, 7);
  within(COWL, () => {
    area('M160 392 C214 420 256 426 300 424 C356 424 410 408 452 378 L452 470 L160 470Z', P.sh, 0.45);
    line('M178 398 C224 424 268 436 298 436 M206 384 C240 404 276 410 306 408 M438 384 C410 410 366 426 318 434 M400 382 C376 398 352 406 330 408', P.sh, 7, 0.75);
    line('M176 382 C200 368 232 374 262 384', P.hi, 7, 0.5);
    line('M372 380 C396 366 420 368 434 380', P.hi, 5, 0.3);
  });
  bend(298, 454, pose);
  g.save();
  g.translate(at.x, at.y);
  g.scale(1.12, 1.12);
  g.globalAlpha = 0.18;
  g.fillStyle = P.g2;
  g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.fill();
  g.globalAlpha = 1;
  g.beginPath(); g.arc(0, 0, 19, 0, TAU);
  g.fillStyle = P.void; g.fill();
  g.strokeStyle = P.g1; g.lineWidth = 6; g.stroke();
  trace(g, 'M6 -11 C-9 -11 -12 7 2 11 C-19 14 -19 -15 6 -11Z');
  g.fillStyle = P.g2; g.fill();
  g.restore();

  // Sparks of gold off his tail, drifting back as he goes.
  g.fillStyle = P.e1;
  MOTES.forEach(([x, y, r], i) => {
    const life = (pose.time * (0.16 + 0.05 * (i % 3)) + i * 0.37) % 1;
    const a = Math.sin(life * Math.PI) * (1 - 0.7 * pose.dim);
    const mx = x - 20 + life * (18 + 60 * pose.stream);
    const my = y + 30 - life * 60 - 30 * pose.stream;
    g.globalAlpha = 0.25 * a;
    diamond(g, mx, my, r * 2.4);
    g.globalAlpha = a;
    diamond(g, mx, my, r * 1.15);
  });
  g.globalAlpha = 1;

  // The slash itself, then the scythe and the hands on it, over everything.
  if (pose.trail) slash(g, pose.trail, kit.blade);
  if (pose.front) scythe();
  if (pose.reach > 0.02) for (const h of hands(pose)) hand(g, h, pose.reach, P);

  // Asleep, he is darker.
  if (pose.dim > 0.01) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.3 * pose.dim;
    g.fillStyle = '#05050a';
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  }
  g.restore();
}

function fillsFor(g, P) {
  const cloth = (...a) => straight(g, ...a, [0, P.c[0]], [0.6, P.c[1]], [1, P.c[2]]);
  const breath = g.createRadialGradient(0, 0, 0, 0, 0, 118);
  breath.addColorStop(0, P.glow);
  breath.addColorStop(0.45, P.glow + 'c0');
  breath.addColorStop(1, P.glow + '00');
  return {
    hood: straight(g, 210, 130, 450, 400, [0, P.c[0]], [0.5, P.c[1]], [1, P.c[2]]),
    cloak: straight(g, 200, 470, 540, 650, [0, P.c[2]], [0.4, P.c[1]], [1, P.tail]),
    night: straight(g, 300, 480, 360, 670, [0, P.n[0]], [0.6, P.n[1]], [1, P.n[2]]),
    cape: straight(g, 190, 390, 440, 510, [0, P.c[0]], [0.55, P.c[1]], [1, P.c[2]]),
    cowl: cloth(180, 370, 420, 450),
    face: straight(g, 290, 190, 290, 386, [0, '#020203'], [0.6, '#050508'], [1, P.void]),
    breath
  };
}

// A four-pointed star, and a small diamond.
function spark(g, x, y, R, r) {
  g.beginPath();
  g.moveTo(x, y - R); g.lineTo(x + r, y - r); g.lineTo(x + R, y); g.lineTo(x + r, y + r);
  g.lineTo(x, y + R); g.lineTo(x - r, y + r); g.lineTo(x - R, y); g.lineTo(x - r, y - r);
  g.fill();
}
function diamond(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y - r * 1.6); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.6); g.lineTo(x - r, y);
  g.fill();
}

// Round and glowing; it closes to a soft curve of light when he blinks or sleeps.
function eye(g, x, y, pose, kit) {
  bend(x, y, pose);
  const open = pose.open;
  g.save();
  g.translate(at.x, at.y + 5 * (1 - clamp01(open)));
  g.rotate(pose.nod);
  const lid = clamp01((open - 0.1) / 0.16);
  if (lid > 0) {
    const w = (EYE.rx + EYE.pad) * 2;
    const h = (EYE.ry + EYE.pad) * 2;
    g.globalAlpha = lid * (1 - 0.35 * pose.dim);
    g.scale(1 + 0.06 * (1 - Math.min(1, open)), open);
    g.drawImage(kit.eye, -w / 2, -h / 2, w, h);
    g.scale(1, 1 / open);
  }
  if (lid < 1) {
    const a = (1 - lid) * (1 - 0.4 * pose.dim);
    for (const [w, k, c] of [[17, 0.22, kit.robe.glow], [6.5, 1, kit.robe.e2]]) {
      g.globalAlpha = a * k;
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(-20, 0);
      g.quadraticCurveTo(0, 13, 20, 0);
      g.stroke();
    }
  }
  g.restore();
}

// His hands on the shaft: where each is, and the shoulder it comes from.
function hands(pose) {
  const s = pose.scythe;
  const a = s.turn * Math.PI / 180;
  return [[-62, 214, 452], [66, 372, 470]].map(([along, sx, sy]) => ({ x: s.x - Math.sin(a) * along, y: s.y + Math.cos(a) * along, sx, sy }));
}

function sleeve(g, h, reach, P) {
  const x = mix(h.sx, h.x, reach);
  const y = mix(h.sy, h.y, reach);
  const a = Math.atan2(y - h.sy, x - h.sx);
  const len = Math.max(10, Math.hypot(x - h.sx, y - h.sy) - 16);
  g.save();
  g.translate(h.sx, h.sy);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, -24);
  g.quadraticCurveTo(len * 0.6, -26, len, -31);
  g.quadraticCurveTo(len + 9, 0, len, 31);
  g.quadraticCurveTo(len * 0.5, 40, 0, 26);
  g.closePath();
  g.fillStyle = P.c[1];
  g.fill();
  g.strokeStyle = P.o;
  g.lineWidth = 8;
  g.stroke();
  g.beginPath();
  g.moveTo(len - 9, -27);
  g.quadraticCurveTo(len, 0, len - 9, 28);
  g.strokeStyle = P.g1;
  g.lineWidth = 5;
  g.stroke();
  g.restore();
}

function hand(g, h, reach, P) {
  g.save();
  g.globalAlpha = clamp01(reach * 2);
  g.translate(mix(h.sx, h.x, reach), mix(h.sy, h.y, reach));
  g.beginPath();
  g.arc(0, 0, 19, 0, TAU);
  g.fillStyle = P.c[2];
  g.fill();
  g.strokeStyle = P.o;
  g.lineWidth = 7;
  g.stroke();
  g.beginPath();
  g.arc(-3, -3, 10, Math.PI * 0.95, Math.PI * 1.6);
  g.strokeStyle = P.hi;
  g.lineWidth = 4;
  g.globalAlpha *= 0.6;
  g.stroke();
  g.restore();
}

// The light the blade leaves: a crescent, bright at the blade and gone behind it.
function slash(g, t, blade) {
  const long = Math.min(t.from - t.to, TAU * 0.95);
  if (long <= 0) return;
  const start = t.to - Math.PI / 2;
  const fade = (rgb, a) => {
    const fill = g.createConicGradient(start, 0, 0);
    for (const k of [0, 0.25, 0.5, 0.75, 1]) fill.addColorStop(k * long / TAU, `rgba(${rgb}, ${a * t.a * (1 - k) ** 1.5})`);
    fill.addColorStop(1, `rgba(${rgb}, 0)`);
    return fill;
  };
  g.save();
  g.translate(t.x, t.y);
  for (const [deep, rgb, a] of [[210, blade.trail, 0.5], [70, '255, 255, 255', 0.7]]) {
    g.beginPath();
    g.arc(0, 0, t.r, start, start + long);
    for (let i = 24; i >= 0; i--) {
      const k = i / 24;
      const r = t.r - deep * (1 - k) ** 0.8 * soft(k * 2.4 + 0.05);
      g.lineTo(Math.cos(start + long * k) * r, Math.sin(start + long * k) * r);
    }
    g.closePath();
    g.fillStyle = fade(rgb, a);
    g.fill();
  }
  g.restore();
}

// --- The reaping -----------------------------------------------------------------
// Off his back, round behind him and up; down across the front; and back.
export const REAP_MS = 1150;
export const HIT_MS = 370;
const easeIn = (t) => t * t * t;
const easeOut = (t) => 1 - (1 - t) ** 3;

// `low` (0 to 1): near the ground, so the cut ends level with it, not below.
export function reaping(ms, pose, low = 0) {
  const part = (a, b) => clamp01((ms - a) / (b - a));
  const pull = soft(part(0, 250));
  const strike = part(285, 415);
  const settle = easeOut(part(415, 640));
  const stow = soft(part(700, REAP_MS));
  // Its angle only ever goes one way round: behind and up, then over and down.
  const cut = strike < 1 ? easeIn(strike) * 0.35 + strike * 0.65 : 1;
  let turn = mix(SLUNG.turn, -300, pull);
  turn = mix(turn, mix(-466, -444, low), cut) - mix(12, 6, low) * settle * (1 - stow);
  turn = mix(turn, SLUNG.turn - 360, stow);
  const held = pull * (1 - stow);
  pose.scythe = {
    x: mix(SLUNG.x, mix(196, 150, cut), held),
    y: mix(SLUNG.y, mix(548, 566, cut), held),
    turn,
    grip: mix(SLUNG.grip, 610, held),
    roll: mix(-1, 1, soft(part(60, 230)) * (1 - soft(part(760, 960))))
  };
  // Behind him as it comes up, so his eyes stay clear; across the front once it is past his face.
  pose.front = turn < -342 && ms < 865;
  pose.reach = soft(part(90, 240)) * (1 - soft(part(760, 960)));
  // He leans back as it rises, and into the cut.
  pose.lean += 0.13 * pull * (1 - cut) - 0.24 * cut * (1 - soft(part(560, 960)));
  pose.x += 16 * pull * (1 - cut) - 34 * cut * (1 - soft(part(560, 960)));
  pose.y -= 26 * pull * (1 - cut);
  pose.stream = Math.max(pose.stream, 0.95 * cut * (1 - soft(part(520, 1050))));
  pose.open *= 1 + 0.1 * held;
  const fade = 1 - part(415, 640);
  if (strike > 0 && fade > 0) {
    const swept = Math.min(turn + 160, -296);
    pose.trail = { x: pose.scythe.x, y: pose.scythe.y, r: 640, to: (turn - 4) * Math.PI / 180, from: swept * Math.PI / 180, a: fade };
  }
}

// --- What he does, as poses ----------------------------------------------------------
// `state` says how much of each thing he is doing (0 to 1), eased by the page;
// `t` is seconds. The waves run on the state's own clock (`sway`), so a change
// of pace never makes the cloth jump.
export function poseAt(state, t) {
  const { move = 0, sleep = 0, rest = 0, sway = t * 1.65, open = 1 } = state;
  const down = Math.max(sleep, rest * 0.55);
  const calm = 1 - down;
  const bob = Math.sin(t * 1.65);
  return {
    ...REST_POSE,
    time: t,
    sway,
    ripple: mix(13, 21, move) * (1 - 0.72 * sleep),
    stream: move,
    sleep: down,
    breath: mix(4 + 4 * Math.sin(t * 1.65 - 0.9), 5 + 7 * Math.sin(t * 1.25), sleep),
    nod: -0.17 * down + 0.014 * Math.sin(t * 0.83) * calm - 0.05 * move,
    lean: -0.2 * move * calm + (0.022 * Math.sin(t * 0.82) - 0.004) * calm * (1 - move) - 0.05 * rest,
    x: -8 * move,
    y: -25 + mix(25, 10, move) * -bob * calm + 25 * down + 42 * down,
    open,
    dim: sleep,
    scythe: { ...SLUNG, turn: SLUNG.turn + 1.4 * Math.sin(t * 1.65 - 0.7) * calm - 3 * move + 9 * down, y: SLUNG.y - 14 * down }
  };
}

export function kitFor(robe, blade, k) {
  const R = ROBES[robe] || OWN;
  const own = !BLADES[blade] || blade === 'iron';
  const B = own ? { ...BLADES.iron, ...R.iron } : BLADES[blade];
  return { robe: R, blade: B, scythe: scythePicture(R, B, k), eye: eyePicture(R, k), fills: null };
}

// --- On the page -----------------------------------------------------------------------
// The drawing is wider than his box (92 by 114, which takes the clicks): the
// scythe and the tail reach past it. SCALE is pixels a unit; the box's bottom
// is the hem of his cloak. While he reaps, the canvas grows for the swing.
const SCALE = 0.2;
const BOX = { w: 92, h: 114, midX: 298, top: 114 };
const ROOM = { calm: { side: 106, top: 40, bottom: 38 }, reap: { side: 190, top: 76, bottom: 134 } };

export function createLook({ canvas, reaper, pos, reducedMotion }) {
  const g = canvas.getContext('2d');
  const is = (name) => reaper.classList.contains('is-' + name);
  const now = { move: 0, sleep: 0, rest: 0, open: 1, sway: 0 };
  let time = Math.random() * 60;
  let face = is('left') ? 1 : -1; // the drawing looks left
  let last = 0;
  let drawn = 0;
  let seen = { x: pos.x, y: pos.y };
  let speed = 0;
  let kit = null;
  let kitKey = '';
  let room = '';
  let reapAt = 0;
  let reapLow = 0;
  let stillKey = '';
  const lids = { next: 2, at: -1, kind: 'blink' };

  function fit(name, dpr) {
    const key = name + dpr;
    if (key === room) return;
    room = key;
    const r = ROOM[name];
    canvas.width = Math.round(r.side * 2 * dpr);
    canvas.height = Math.round((r.top + BOX.h + r.bottom) * dpr);
    canvas.style.width = r.side * 2 + 'px';
    canvas.style.height = r.top + BOX.h + r.bottom + 'px';
    canvas.style.left = BOX.w / 2 - r.side + 'px';
    canvas.style.top = -r.top + 'px';
  }

  // Blinks now and then, sometimes twice, sometimes only narrowing for a moment.
  function blink(dt) {
    if (lids.at < 0) {
      lids.next -= dt;
      if (lids.next > 0) return 1;
      const roll = Math.random();
      lids.kind = roll < 0.18 ? 'narrow' : roll < 0.38 ? 'twice' : 'blink';
      lids.at = 0;
    }
    lids.at += dt;
    const shut = (t) => (t < 0 || t > 0.2 ? 1 : t < 0.08 ? 1 - t / 0.08 : t < 0.11 ? 0 : (t - 0.11) / 0.09);
    const long = { narrow: 1.1, twice: 0.5, blink: 0.2 }[lids.kind];
    if (lids.at >= long) {
      lids.at = -1;
      lids.next = 2.2 + Math.random() * 5;
      return 1;
    }
    if (lids.kind === 'narrow') return 1 - 0.32 * soft(lids.at / 0.15) * soft((long - lids.at) / 0.2);
    return Math.min(shut(lids.at), lids.kind === 'twice' ? shut(lids.at - 0.29) : 1);
  }

  function draw(pose) {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const k = SCALE * dpr;
    const key = [reaper.dataset.robe, document.body.dataset.blade, dpr].join();
    if (key !== kitKey) {
      kitKey = key;
      kit = kitFor(reaper.dataset.robe, document.body.dataset.blade, k * 1.5);
    }
    const name = reapAt ? 'reap' : 'calm';
    fit(name, dpr);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    const turned = Math.sign(face || 1) * Math.max(0.14, Math.abs(face));
    g.setTransform(k * turned, 0, 0, k, canvas.width / 2 - BOX.midX * k * turned, ROOM[name].top * dpr - BOX.top * k);
    g.imageSmoothingQuality = 'medium';
    paint(g, pose, kit);
  }

  // Called every frame of the page; draws only as often as the moment needs.
  function tick(ms) {
    const reapMs = reapAt ? ms - reapAt : -1;
    if (reducedMotion) {
      const key = ['left', 'sleeping', 'resting', 'hungry'].map(is).join() + reaper.dataset.robe + document.body.dataset.blade + !!reapAt + window.devicePixelRatio;
      if (reapMs > 450) { reapAt = 0; return; }
      if (key === stillKey) return;
      stillKey = key;
      face = is('left') ? 1 : -1;
      const pose = poseAt({ sleep: is('sleeping') ? 1 : 0, rest: is('resting') ? 1 : 0, sway: 0, open: is('sleeping') ? 0 : is('resting') ? 0.68 : 1 }, 0);
      if (reapAt) { reaping(400, pose, reapLow); pose.trail = null; }
      draw(pose);
      return;
    }
    const asleep = is('sleeping');
    const wantFace = is('left') ? 1 : -1;
    // He is on screen all day, so he is drawn no more often than shows: every
    // frame for a swing or a turn, 30 a second on the move, 24 floating, 12 asleep.
    const changing = now.move > 0.02 || lids.at >= 0 || is('moving') || is('hungry') || Math.abs(now.sleep - (asleep ? 1 : 0)) > 0.02 || Math.abs(now.rest - (is('resting') ? 1 : 0)) > 0.02;
    const every = reapAt || face !== wantFace ? 0 : changing ? 33 : asleep ? 83 : 41;
    if (ms - drawn < every - 4) return;
    const dt = Math.min(0.1, (ms - (last || ms)) / 1000);
    last = ms;
    drawn = ms;

    // How fast he goes, smoothed: a stroll, a fling, or hanging from the cursor.
    if (dt > 0) speed = mix(speed, Math.min(3, Math.hypot(pos.x - seen.x, pos.y - seen.y) / (dt * 1000)), 1 - Math.exp(-dt * 8));
    seen = { x: pos.x, y: pos.y };
    const going = is('moving') ? 0.3 + 0.48 * clamp01(speed / 0.035) + 0.3 * clamp01(speed / 0.8) : 0;
    const toward = (v, to, rate) => { const n = mix(v, to, 1 - Math.exp(-dt * rate)); return Math.abs(n - to) < 0.002 ? to : n; };
    now.move = toward(now.move, going, 5);
    now.sleep = toward(now.sleep, asleep ? 1 : 0, 2.6);
    now.rest = toward(now.rest, is('resting') ? 1 : 0, 6);
    time += dt * (1 - 0.2 * now.sleep);
    now.sway = (now.sway + dt * mix(1.65, 6.4, clamp01(now.move)) * (1 - 0.45 * now.sleep)) % (TAU * 1000);
    if (face !== wantFace) face = wantFace > face ? Math.min(wantFace, face + dt * 9) : Math.max(wantFace, face - dt * 9);

    const lid = asleep ? 1 : blink(dt);
    const mood = asleep ? 0 : is('hungry') ? 1.16 : is('resting') ? 0.68 : is('moving') && speed > 0.25 ? 1.08 : 1;
    now.open = toward(now.open, mood, asleep ? 3 : 9);
    const pose = poseAt({ move: now.move, sleep: now.sleep, rest: now.rest, sway: now.sway, open: now.open * lid }, time);
    if (reapAt) {
      if (reapMs >= REAP_MS) reapAt = 0;
      else reaping(reapMs, pose, reapLow);
    }
    draw(pose);
  }

  // Pulls the scythe off his back and swings it; done when the blade lands.
  function reap() {
    reapAt = performance.now();
    reapLow = clamp01(1 - (innerHeight - pos.y - BOX.h - 20) / 90);
    return new Promise((resolve) => setTimeout(resolve, reducedMotion ? 0 : HIT_MS));
  }

  return { tick, reap, get reaping() { return !!reapAt; }, get state() { return { ...now, face, speed }; } };
}
