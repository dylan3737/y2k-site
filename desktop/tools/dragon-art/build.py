# Draws the dragon: small 3D sculptures, lit and photographed at each step of their movement,
# and laid out as the sheets in assets/. Needs a C compiler with OpenMP, and Python with
# numpy and Pillow. From this folder:
#   cc -Ofast -march=native -fopenmp egg.c -o egg -lm && cc -Ofast -march=native -fopenmp dragon.c -o dragon -lm
#   python3 build.py ../../assets egg
#   python3 build.py ../../assets 0        (0 hatchling, 1 drake, 2 wyvern, 3 elder: some minutes each)
# It says the size of each sheet's frame; SIZE in renderer/dragon.js is 80% of it (the egg: all of it).
import sys, os, math, subprocess, tempfile, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
OUT, WHAT = sys.argv[1], sys.argv[2]; HERE = os.path.dirname(os.path.abspath(__file__)); TMP = os.path.join(tempfile.gettempdir(), 'dragon-art'); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
DPR, SS = 2, 3; run = lambda *a: subprocess.run([str(x) for x in a], check=True)
finish = lambda raw, w, h, png, shrink, ink: (run('python3', '-I', HERE + '/finish.py', raw, w, h, png, shrink, ink), os.remove(raw))
def sheet(frames, name):
    w, h = frames[0].size; s = Image.new('RGBA', (w * len(frames), h))
    for i, f in enumerate(frames): s.paste(f, (i * w, 0))
    s.save(f'{OUT}/{name}.webp', quality=82, method=6, alpha_quality=88); print(name, len(frames), (w // DPR, h // DPR), os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB', flush=True)
def solid(im): return Image.fromarray((np.asarray(im)[..., 3] > 90).astype(np.uint8) * 255).getbbox()
if WHAT == 'egg':
    w, h = 40, 48; W, H = w * DPR * SS, h * DPR * SS
    for n, e in enumerate(['ember', 'frost', 'shadow', 'storm']):
        fr = []
        for i, p in enumerate([0, .1, .5, .75]):  # whole twice, then cracked twice
            r, o = f'{TMP}/egg{n}{i}.raw', f'{TMP}/egg{n}{i}.png'; run(HERE + '/egg', p, W, H, n, r); finish(r, W, H, o, SS, round(1.0 * DPR * SS, 1)); fr.append(Image.open(o).convert('RGBA'))
        d = h * DPR - max(solid(f)[3] for f in fr)  # it stands on the ground
        sheet([(lambda g: (g.paste(f, (0, d)), g)[1])(Image.new('RGBA', f.size)) for f in fr], 'dragon-egg-' + e)
else:
    age = int(WHAT); NAME = ['hatchling', 'drake', 'wyvern', 'elder'][age]; TALL = [5.0, 6.8, 9.0, 11.2][age]; WANT = [70, 94, 122, 148][age]
    s = math.sin; tau = 2 * math.pi; N, M = 20, 10; blink = {13: .5, 14: 0, 15: .5}
    idle = [(.05 + .09 * s(tau*i/N), blink.get(i, 1), .05 + .03 * s(tau*i/N - 1), .14 * s(tau*i/N), 0) for i in range(N)]
    fly = [(-.04 + .4 * s(tau*i/M), 1, .03 + .025 * s(tau*i/M + 2), .1 * s(tau*i/M - 1), 1) for i in range(M)]
    def shot(k, w, h, raw): f, eye, nod, sway, air = k; run(HERE + '/dragon', w, h, 'x', -.72, round(f, 4), eye, raw, 0, round(nod, 4), .35, round(sway, 4), 2, age, air)
    # First small, to see how much room the poses take.
    box = lambda k: (shot(k, 480, 400, f'{TMP}/s{age}'), solid(Image.fromarray((np.fromfile(f'{TMP}/s{age}.ember', np.float32).reshape(400, 480, 6)[..., [0,1,2,3]].clip(0, 1) * 255).astype(np.uint8), 'RGBA')))[1]
    a = [box(k) for k in idle[::3]]; b = [box(k) for k in fly]
    ground = max(q[3] for q in a); top = min(q[1] for q in a); S = WANT / (ground - top)  # css pixels a small pixel
    L, R, T_ = min(q[0] for q in a + b), max(q[2] for q in a + b), min(q[1] for q in a + b); pad = 2
    cw, ch = math.ceil((R - L) * S) + pad * 2, math.ceil((ground - T_) * S) + pad * 2
    print(NAME, 'size', cw, ch, 'sits', WANT, flush=True); K = S * DPR * SS; W, H = round(480 * K), round(400 * K)
    for kind, poses in (('', idle), ('-fly', fly)):
        cuts = {e: [] for e in ('ember', 'frost', 'shadow', 'storm')}
        for i, k in enumerate(poses):
            raw = f'{TMP}/d{age}{kind}{i}'; shot(k, W, H, raw)
            def dev(e):
                o = f'{raw}{e}.png'; finish(f'{raw}.{e}', W, H, o, SS, round(1.0 * DPR * SS, 1)); im = Image.open(o).convert('RGBA'); x, y = round((L * S - pad) * DPR), round((ground * S + pad) * DPR) - ch * DPR; r = im.crop((x, y, x + cw * DPR, y + ch * DPR)); os.remove(o); return r
            with ThreadPoolExecutor(4) as ex:
                for e, im in zip(cuts, ex.map(dev, cuts)): cuts[e].append(im)
        for e, fr in cuts.items(): sheet(fr, f'dragon-{NAME}-{e}{kind}')
