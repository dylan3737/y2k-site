// Draws the pixel art of the Tomb toad and the Lantern child (assets/toad.png,
// toad-orb.png, child.png, child-lantern.png), with no dependencies: shapes are
// painted on a small canvas, outlined, and written out as PNGs.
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

// --- The Tomb toad: a heavy, pale-green toad, 28x22, sitting, facing right ---------
const TOAD = { skin: hex('#8b84ad'), dark: hex('#5a5280'), belly: hex('#d6cfe6'), wart: hex('#443d68'), eye: hex('#fff0a8'), lid: hex('#5a5280'), slab: hex('#a9a7b8'), slabDark: hex('#7c7a90'), moss: hex('#6f9a78') };
function toadFrame(i) {
  const c = new Canvas(28, 22);
  const breath = i === 1 || i === 3 ? 1 : 0; // the body swells a little
  const lean = i === 2 ? 1 : 0;              // a leg shuffles
  // A small gravestone slab on its back, a tuft of moss in its crack: the soul rests on it.
  c.rect(3, 4 + breath, 12, 3, TOAD.slab);
  c.rect(3, 6 + breath, 12, 1, TOAD.slabDark);
  c.set(8, 5 + breath, TOAD.slabDark); c.set(9, 6 + breath, TOAD.slabDark);
  c.set(4, 3 + breath, TOAD.moss); c.set(5, 3 + breath, TOAD.moss); c.set(13, 3 + breath, TOAD.moss);
  // Hind leg and foot.
  c.ellipse(8, 17, 5, 4, TOAD.dark);
  c.rect(5 + lean, 19, 8, 2, TOAD.dark);
  // The body.
  c.ellipse(11, 13 - breath * 0.5, 9.5, 7 + breath * 0.5, TOAD.skin);
  c.ellipse(13, 17, 6.5, 3.5, TOAD.belly);
  // The head, and its wide mouth.
  c.ellipse(20.5, 12, 6, 5, TOAD.skin);
  c.rect(19, 15, 8, 1, TOAD.wart);
  // Front leg.
  c.rect(18 - lean, 17, 3, 4, TOAD.dark);
  c.rect(17 - lean, 20, 5, 1, TOAD.dark);
  // Warts, to look like it has seen a few centuries.
  for (const [x, y] of [[6, 9], [9, 7], [12, 9], [14, 12], [5, 13], [10, 12]]) c.set(x, y, TOAD.wart);
  // An eye on top of the head, bright, and a nostril.
  c.ellipse(21, 8.5, 2, 2, TOAD.eye);
  c.set(22, 8, INK); c.set(22, 9, INK);
  if (i === 2) { c.rect(19, 8, 4, 1, TOAD.lid); c.rect(20, 9, 3, 1, TOAD.eye); c.set(22, 9, INK); }
  c.set(25, 11, INK);
  c.outline();
  return c;
}

// The soul the toad carries: six stages, 10x10, from a faint spark to a full, bright orb.
function orbStage(n) {
  const c = new Canvas(10, 10);
  const glow = hex('#d8c6ff'), core = hex('#fff6ff'), edge = hex('#8f6fe0');
  const r = 1.4 + n * 0.55;
  c.ellipse(4.5, 5, r, r, edge);
  c.ellipse(4.5, 5, Math.max(0.6, r - 1), Math.max(0.6, r - 1), glow);
  c.ellipse(4, 4.5, Math.max(0.5, r - 2.2), Math.max(0.5, r - 2.2), core);
  // Ghosts swirling inside: one more speck for each stage past the first.
  const specks = [[4, 6], [6, 4], [3, 3], [6, 6], [5, 3], [3, 6]];
  for (let k = 0; k < Math.min(n - 1, specks.length); k++) c.set(specks[k][0], specks[k][1], hex('#7a55d6'));
  return c;
}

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

const files = {
  'toad.png': sheet([0, 1, 2, 3].map(toadFrame)),
  'toad-orb.png': sheet([1, 2, 3, 4, 5, 6].map((n) => { const o = orbStage(n); o.outline(hex('#5a3fa0')); return o; })),
  'child.png': sheet([0, 1, 2, 3].map(childFrame)),
  'child-lantern.png': sheet([1, 2, 3, 4, 5, 6].map(lanternStage))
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
