# Develops a render: tone, ink lines like the Reaper's, glow of eyes and fire; saves a see-through PNG.
import sys, numpy as np
from PIL import Image, ImageFilter
raw, W, H, out, ss = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], int(sys.argv[5])
a = np.fromfile(raw, np.float32).reshape(H, W, 6); rgb, al, dep, mat = a[..., :3], a[..., 3], a[..., 4], a[..., 5]
def blur(x, r):
    n = max(1, int(r * 3)); w = np.exp(-.5 * (np.arange(-n, n + 1) / max(r, .3)) ** 2); w /= w.sum(); y = x.astype(np.float32)
    for ax in (0, 1):
        L = y.shape[ax] + 2 * n; f = np.fft.rfft(y, L, ax) * np.fft.rfft(w, L).reshape((-1, 1) if ax == 0 else (1, -1)); y = np.take(np.fft.irfft(f, L, ax), range(n, n + x.shape[ax]), ax).astype(np.float32)
    return y
ink = float(sys.argv[6]) if len(sys.argv) > 6 else W * .0052
# Inner lines where the depth jumps.
z = np.where(al > 0, dep, 30.); k = max(1, int(round(ink * .22))); e = np.zeros_like(z)
for dy, dx in ((0, k), (k, 0), (0, -k), (-k, 0)): e = np.maximum(e, np.roll(z, (dy, dx), (0, 1)) * -1 + z)
line = blur(np.clip((e - .16) / .1, 0, 1) * al, ink * .16); line = np.clip(line * 1.6, 0, 1)
bright = np.clip(rgb - 1.05, 0, 3) * al[..., None]; bright[~np.isin(mat, [3, 4, 8])] *= .25
c = rgb * (1 - .85 * line[..., None] * (~np.isin(mat, [3, 4]))[..., None])
c = c * 1.0; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); c = np.clip(c, 0, 1) ** (1 / 2.2)
c = np.clip((c - .5) * 1.06 + .5, 0, 1); g = c.mean(-1, keepdims=True); c = np.clip(g + (c - g) * 1.08, 0, 1)
# The outline round him.
m = Image.fromarray((al * 255).astype(np.uint8)); r = int(ink) | 1
big = m
for _ in range(max(1, r // 4)): big = big.filter(ImageFilter.MaxFilter(5))
big = np.asarray(big.filter(ImageFilter.GaussianBlur(ink * .3)), np.float32) / 255; big = np.clip((big - .3) * 2.2, 0, 1)
am = al[..., None]; col = c * am + np.array([.045, .025, .035]) * (1 - am); A = np.maximum(big, al)
for rad, s in ((W * .006, .5), (W * .022, .5)):
    b = np.stack([blur(bright[..., i], rad) for i in range(3)], -1) * s; col = 1 - (1 - col) * (1 - np.clip(b, 0, 1)); A = np.maximum(A, np.clip(b.max(-1) * 1.1, 0, 1))
im = Image.fromarray((np.dstack([np.clip(col, 0, 1), A]) * 255).astype(np.uint8), 'RGBA')
im = im.convert('RGBa').resize((W // ss, H // ss), Image.LANCZOS).convert('RGBA'); im.save(out)
