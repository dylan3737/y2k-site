// Draws the pixel art of the armory (assets/armory.png), the Egg tender (assets/tender.png) and the Lantern child (assets/child.png and
// child-lantern.png), with no dependencies: shapes are painted on a small
// canvas, outlined, and written out as PNGs.
//   node tools/worker-art.mjs            write the assets
//   node tools/worker-art.mjs preview P  also write a magnified contact sheet to P
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.join(here, '..', 'assets');

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const INK = hex('#1f1630');

class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Array(w * h).fill(null); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x]; }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (((x - cx) / (rx + 0.3)) ** 2 + ((y - cy) / (ry + 0.3)) ** 2 <= 1) this.set(x, y, c);
    }
  }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  // A one-pixel dark outline round whatever is painted.
  outline(ink = INK) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
    }
    for (const [x, y] of add) this.set(x, y, ink);
  }
  blit(src, ox, oy) { for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const c = src.get(x, y); if (c) this.set(ox + x, oy + y, c); } }
}

const crcTable = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
}
function png(cv, scale = 1, back = null) {
  const W = cv.w * scale, H = cv.h * scale;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const c = cv.get(Math.floor(x / scale), Math.floor(y / scale)) || back || [0, 0, 0, 0];
      raw.set(c, y * (W * 4 + 1) + 1 + x * 4);
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const sheet = (frames) => {
  const cv = new Canvas(frames[0].w * frames.length, frames[0].h);
  frames.forEach((f, i) => cv.blit(f, i * f.w, 0));
  return cv;
};

// --- The Lantern child: a small ghost with a paper lantern, 20x24 ------------------
const KID = { body: hex('#e9e4ff'), shade: hex('#bdb2ec'), cheek: hex('#ffc3dd'), pole: hex('#8a6a4a') };
function childFrame(i) {
  const c = new Canvas(20, 24);
  const bob = i === 1 || i === 3 ? 1 : 0;
  const top = 4 + bob;
  // A sheet-like body: round at the top, a wavy hem at the bottom.
  c.ellipse(8, top + 5, 5.5, 5.5, KID.body);
  c.rect(3, top + 5, 11, 7, KID.body);
  const hem = i % 2 ? [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0] : [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1];
  for (let x = 0; x < 11; x++) c.rect(3 + x, top + 12, 1, 1 + hem[x], KID.body);
  c.rect(3, top + 8, 2, 4, KID.shade); // a shaded side
  // Face: two dark eyes, pink cheeks.
  const blink = i === 2;
  c.rect(6, top + 4, 1, blink ? 1 : 2, INK); c.rect(10, top + 4, 1, blink ? 1 : 2, INK);
  c.set(5, top + 6, KID.cheek); c.set(11, top + 6, KID.cheek);
  c.set(8, top + 7, INK);
  // The arm that holds up the lantern's pole.
  c.rect(13, top + 6, 3, 2, KID.body);
  c.rect(15, 2, 1, top + 6 - 2, KID.pole);
  c.outline();
  return c;
}
// The lantern: six stages, 10x12, from a dim paper shell to a warm blaze with ghosts in it.
function lanternStage(n) {
  const c = new Canvas(10, 12);
  const dim = hex('#8d86a8'), warm = [hex('#a79fc4'), hex('#c9b3d8'), hex('#e9bfd4'), hex('#ffc9c0'), hex('#ffd9a0'), hex('#fff0b0')][n - 1];
  c.rect(2, 1, 6, 1, dim);           // its lid
  c.ellipse(5, 6, 3.4, 4, warm);     // the paper
  c.rect(2, 10, 6, 1, dim);          // its base
  const flame = hex('#fffbe8');
  c.rect(4, 5, 2, 2 + (n > 3 ? 1 : 0), flame);
  const motes = [[3, 4], [6, 8], [6, 4], [3, 7], [4, 3], [5, 9]];
  for (let k = 0; k < Math.min(n - 1, motes.length); k++) c.set(motes[k][0], motes[k][1], hex('#b08af0'));
  c.outline();
  return c;
}

// --- The egg tender: a small hooded keeper with a warm brick, 20x24 ------------------
const TEND = { cloak: hex('#8a5a3c'), shade: hex('#6a4129'), face: hex('#f1d3b0'), brick: hex('#e0733a'), glow: hex('#ffd38a') };
function tenderFrame(i) {
  const c = new Canvas(20, 24);
  const bob = i === 1 || i === 3 ? 1 : 0;
  const top = 5 + bob;
  // A round hooded head over a cloak that widens to the ground.
  c.ellipse(9, top + 4, 5, 5, TEND.cloak);
  c.rect(4, top + 7, 11, 8, TEND.cloak);
  c.rect(3, top + 13, 13, 2, TEND.cloak);
  c.rect(4, top + 9, 2, 5, TEND.shade);
  // A face in the hood: two eyes, a blush.
  c.ellipse(9, top + 5, 3.2, 2.8, TEND.face);
  const blink = i === 2;
  c.rect(7, top + 4, 1, blink ? 1 : 2, INK); c.rect(10, top + 4, 1, blink ? 1 : 2, INK);
  c.set(7, top + 6, hex('#f0a0a0')); c.set(11, top + 6, hex('#f0a0a0'));
  // Both arms hold a warm brick against its chest; it glows, a little more on the up beat.
  c.rect(6, top + 9, 8, 4, TEND.brick);
  c.rect(7, top + 9, 6, 1, TEND.glow);
  if (bob) c.rect(8, top + 10, 4, 1, TEND.glow);
  c.rect(5, top + 10, 2, 3, TEND.cloak); c.rect(13, top + 10, 2, 3, TEND.cloak);
  c.outline();
  return c;
}

// --- The armory: four pieces by three metals (bronze, silver, gold), 16x16 each ---------
const METAL = [['#b8793e', '#e9b26f', '#7a4a22'], ['#aeb7c4', '#eef3fa', '#6f7886'], ['#e6b93a', '#fff0a8', '#a07c14']].map((m) => m.map(hex));
function armorIcon(piece, level) {
  const [mid, hi, lo] = METAL[level];
  const c = new Canvas(16, 16);
  if (piece === 0) {            // barding: a breastplate with rivets
    c.rect(3, 3, 10, 10, mid); c.rect(5, 2, 6, 2, mid); c.rect(3, 11, 10, 3, lo);
    c.rect(4, 4, 3, 5, hi); c.set(5, 6, lo); c.set(10, 6, lo); c.rect(7, 4, 2, 9, lo);
  } else if (piece === 1) {     // claw caps: three little curved points
    for (const x of [2, 6, 10]) { c.rect(x, 5, 3, 7, mid); c.rect(x + 1, 3, 1, 3, mid); c.rect(x, 12, 3, 2, lo); c.set(x, 6, hi); c.set(x, 7, hi); }
  } else if (piece === 2) {     // gorget: a collar, open at the front
    c.rect(3, 3, 10, 3, mid); c.rect(2, 5, 4, 8, mid); c.rect(10, 5, 4, 8, mid); c.rect(4, 3, 8, 1, hi); c.rect(2, 11, 4, 2, lo); c.rect(10, 11, 4, 2, lo); c.set(3, 7, hi); c.set(11, 7, hi);
  } else {                      // hoard mail: a square of scales
    c.rect(2, 2, 12, 12, mid);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.set(3 + x * 3 + (y % 2), 3 + y * 3, hi); c.set(3 + x * 3 + (y % 2), 4 + y * 3, lo); }
  }
  c.outline();
  return c;
}

const files = {
  'child.png': sheet([0, 1, 2, 3].map(childFrame)),
  'child-lantern.png': sheet([1, 2, 3, 4, 5, 6].map(lanternStage)),
  'tender.png': sheet([0, 1, 2, 3].map(tenderFrame)),
  'armory.png': sheet([0, 1, 2, 3].flatMap((p) => [0, 1, 2].map((l) => armorIcon(p, l))))
};
for (const [name, cv] of Object.entries(files)) fs.writeFileSync(path.join(assets, name), png(cv));

if (process.argv[2] === 'preview' && process.argv[3]) {
  // A magnified sheet on a dark desktop-like background, for looking at.
  const back = hex('#2b2b3a');
  const rows = Object.values(files);
  const pad = 2;
  const W = Math.max(...rows.map((r) => r.w)) + pad * 2, H = rows.reduce((s, r) => s + r.h + pad, pad);
  const all = new Canvas(W, H);
  for (let i = 0; i < all.px.length; i++) all.px[i] = back;
  let y = pad;
  for (const r of rows) { all.blit(r, pad, y); y += r.h + pad; }
  fs.writeFileSync(process.argv[3], png(all, 8));
}
