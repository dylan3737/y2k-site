# The dragon's flying frames: each wing of its sitting sprite is cut out by a
# polygon and redrawn about its shoulder, raised, level, swept down (darker,
# its underside), level; the body rises a pixel on the downstroke. Writes
# assets/dragon-<stage>-<element>-fly.png, four frames each, for every stage
# with wings and every element (they share one silhouette, so one map does).
#
#   python3 -m pip install pillow && python3 tools/dragon-wings.py
import os
from PIL import Image, ImageDraw

A = os.path.join(os.path.dirname(__file__), '..', 'assets') + '/'
# Each stage's wing: its outline (pixels of one frame) and its shoulder.
RIG = {
    "hatchling": {"wings": [{"poly": [[20, 3], [30, 2], [32, 17], [27, 19], [21, 18], [20, 10]], "pivot": [24, 18]}]},
    "drake": {"wings": [{"poly": [[25, 1], [34, 1], [42, 16], [42, 25], [34, 24], [30, 22], [26, 16]], "pivot": [30, 22]}]},
    "wyvern": {"wings": [{"poly": [[29, 8], [35, 7], [44, 4], [50, 3], [59, 2], [60, 10], [58, 36], [50, 30], [44, 33], [36, 32], [29, 31]], "pivot": [32, 30]}]},
    "elder": {"wings": [{"poly": [[35, 7], [41, 7], [48, 6], [55, 4], [66, 3], [70, 6], [64, 20], [70, 30], [70, 42], [62, 36], [56, 34], [46, 34], [35, 33]], "pivot": [38, 32]}]}
}

FLAP = [1.0, 0.5, -0.55, 0.5]    # wing height, by frame: up, level, down, level
BOB = [0, 0, -1, 0]              # the body rises on the downstroke

def frames(stage, element):
    im = Image.open(A + f'dragon-{stage}-{element}.png').convert('RGBA')
    w, h = im.size; fw = w // 4
    src = im.crop((0, 0, fw, h))
    cfg = RIG[stage]
    masks = []
    for wing in cfg['wings']:
        m = Image.new('L', (fw, h), 0)
        ImageDraw.Draw(m).polygon([tuple(p) for p in wing['poly']], fill=255)
        masks.append(m)
    body = src.copy()
    bp = body.load()
    # (Only above the shoulder: below it the wing's root stays on the body,
    # so a raised or folded wing leaves no hole.)
    for wing, m in zip(cfg['wings'], masks):
        mp = m.load()
        for y in range(min(h, wing['pivot'][1] + 1)):
            for x in range(fw):
                if mp[x, y]: bp[x, y] = (0, 0, 0, 0)
    out = Image.new('RGBA', (fw * 4, h), (0, 0, 0, 0))
    for i, s in enumerate(FLAP):
        frame = Image.new('RGBA', (fw, h), (0, 0, 0, 0))
        frame.alpha_composite(body, (0, BOB[i]))
        wl = Image.new('RGBA', (fw, h), (0, 0, 0, 0))
        fpx = wl.load()
        for wing, m in zip(cfg['wings'], masks):
            px, py = wing['pivot']
            mp = m.load(); sp = src.load()
            for y in range(h):
                sy = py + (y - py) / s
                iy = int(round(sy))
                if not (0 <= iy < h): continue
                for x in range(fw):
                    if mp[x, iy] and sp[x, iy][3]:
                        # (down the wing's underside is darker)
                        r, g, b, a = sp[x, iy]
                        if s < 0: r, g, b = int(r * 0.85), int(g * 0.85), int(b * 0.85)
                        fpx[x, y] = (r, g, b, a)
        frame.alpha_composite(wl, (0, BOB[i]))
        out.paste(frame, (i * fw, 0))
    return out


if __name__ == '__main__':
    for stage in RIG:
        for element in ['ember', 'frost', 'shadow', 'storm']:
            frames(stage, element).save(A + f'dragon-{stage}-{element}-fly.png', optimize=True)
            print('dragon-' + stage + '-' + element + '-fly.png')
