"""Makes pasted photos from Recompute Lab's Caltech 101 subset (CC BY 4.0).

  photos.py sheet   <recompute-lab/data/swarmsort> <out.png>
  photos.py runs    <data> <out-prefix> <same|diff> <size 0-1>     the 24 simulated runs for score-runs.ts
  photos.py builtin <data> <out-folder> <file a> <name a> <file b> <name b>
"""
import json, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

rng = np.random.default_rng(0)
random.seed(1)
N = 224


def cut_out(path):
    """The object from a white-background photo, or None if it does not cut out cleanly."""
    im = Image.open(path).convert('RGB')
    a = np.asarray(im).astype(int)
    edge = np.concatenate([a[:3].reshape(-1, 3), a[-3:].reshape(-1, 3), a[:, :3].reshape(-1, 3), a[:, -3:].reshape(-1, 3)])
    if (edge.min(1) > 240).mean() < .75:
        return None
    white = Image.fromarray(np.pad(((a.min(2) > 232) * 255).astype('uint8'), 1, constant_values=255)).copy()
    ImageDraw.floodfill(white, (0, 0), 128)
    keep = np.asarray(white)[1:-1, 1:-1] != 128
    if not .06 < keep.mean() < .75:
        return None
    ys, xs = np.where(keep)
    alpha = Image.fromarray((keep * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.7))
    im.putalpha(alpha)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def texture(kind, n=420):
    y, x = np.mgrid[:n, :n]
    noise = lambda s: np.asarray(Image.fromarray(rng.normal(128, 60, (n // s + 1,) * 2).clip(0, 255).astype('uint8')).resize((n, n), 3)).astype(float) - 128
    if kind == 'wood':
        g = np.sin((x + noise(60) * .5) / 9) * 14 + noise(3) * .08
        a = np.stack([165 + g, 115 + g * .9, 70 + g * .7], 2)
    elif kind == 'blue cloth':
        g = ((x // 3 + y // 3) % 2) * 10 + noise(40) * .2
        a = np.stack([45 + g, 75 + g, 150 + g], 2)
    elif kind == 'green check':
        c = ((x // 35 + y // 35) % 2) * 70
        a = np.stack([90 + c, 150 + c * .8, 95 + c], 2) + noise(2)[..., None] * .06
    elif kind == 'carpet':
        a = np.stack([120 + noise(2) * .35] * 3, 2) * np.array([1, .97, .92])
    elif kind == 'paper':
        a = np.stack([228 + noise(50) * .08] * 3, 2)
    else:  # red stripe
        c = ((x // 24) % 2) * 110
        a = np.stack([190 + c * .4, 50 + c, 55 + c], 2) + noise(2)[..., None] * .06
    return Image.fromarray(a.clip(0, 255).astype('uint8'))


KINDS = ['wood', 'blue cloth', 'green check', 'carpet', 'paper', 'red stripe']
BG = {k: texture(k) for k in KINDS}


def photo(obj, bg, size):
    x, y = rng.integers(0, 196, 2)
    im = BG[bg].crop((x, y, x + N, y + N)).copy()
    if obj is not None:
        w, h = obj.size
        s = (size * N * N / (w * h * np.asarray(obj.split()[3]).mean() / 255)) ** .5 * rng.uniform(.9, 1.1)
        s = min(s, 215 / w, 215 / h)
        o = obj.resize((max(8, int(w * s)), max(8, int(h * s))), 3).rotate(rng.uniform(-12, 12), expand=True, resample=3)
        mx, my = N - o.width, N - o.height
        im.paste(o, (int(mx / 2 + rng.uniform(-.35, .35) * max(mx, 0)), int(my / 2 + rng.uniform(-.35, .35) * max(my, 0))), o)
    a = np.asarray(im).astype(float) * rng.uniform(.8, 1.15) + rng.normal(0, 4, (N, N, 3))
    return a.clip(0, 255).astype('uint8')


def cut_outs(data):
    for it in json.load(open(f'{data}/manifest.json'))['items']:
        if it['category'] != 'revolver' and (o := cut_out(f"{data}/images/{it['file']}")):
            yield it['category'], it['file'], o


mode, data, out = sys.argv[1:4]
if mode == 'sheet':
    items = list(cut_outs(data))
    sheet = Image.new('RGB', (12 * 100, (len(items) // 12 + 1) * 116), 'white')
    for i, (_, f, o) in enumerate(items):
        o.thumbnail((94, 94))
        sheet.paste(o, (i % 12 * 100, i // 12 * 116), o)
        ImageDraw.Draw(sheet).text((i % 12 * 100, i // 12 * 116 + 98), f[:4], fill='black')
    sheet.save(out)
elif mode == 'runs':
    same, size = sys.argv[4] == 'same', float(sys.argv[5])
    items, shots, meta = list(cut_outs(data)), [], []
    for run in range(24):
        while True:
            a, b = random.sample(items, 2)
            if (a[0] == b[0]) == same:
                break
        bgs = random.sample(KINDS, 3)
        for cls, o in ((0, a[2]), (1, b[2]), (-1, None)):
            for bi, bg in enumerate(bgs if o else bgs[:2]):
                for j in range(5 if o is None else 20 if bi < 2 else 10):
                    shots.append(photo(o, bg, size))
                    meta.append([size, run, cls, bi, j])
    np.stack(shots).tofile(out + '.u8')
    json.dump(meta, open(out + '.json', 'w'))
else:
    fa, na, fb, nb = sys.argv[4:8]
    objs, bgs = [cut_out(f'{data}/images/{f}') for f in (fa, fb)], ['wood', 'green check', 'blue cloth']
    os.makedirs(out, exist_ok=True)
    # [object, background, how many, what for]
    plan = [(0, 0, 10, 'train'), (1, 1, 10, 'train'), (0, 0, 6, 'exam'), (1, 1, 6, 'exam'), (0, 1, 6, 'swap'), (1, 0, 6, 'swap'),
            (-1, 0, 4, 'empty'), (-1, 1, 4, 'empty'), (0, 2, 6, 'new'), (1, 2, 6, 'new'), (0, 1, 10, 'repair'), (1, 0, 10, 'repair'),
            (0, 0, 10, 'more'), (1, 1, 10, 'more')]
    photos = []
    for obj, bg, n, use in plan:
        for j in range(n):
            name = f"{use}-{'ab'[obj] if obj >= 0 else 'none'}{bg}-{j}.jpg"
            Image.fromarray(photo(objs[obj] if obj >= 0 else None, bgs[bg], .3)).save(f'{out}/{name}', quality=86)
            photos.append({'file': name, 'obj': obj, 'bg': bg, 'use': use})
    json.dump({'objects': [na, nb], 'backgrounds': bgs, 'photos': photos,
               'credit': 'Objects cut from Caltech 101 (Li, Andreeto, Ranzato, Perona), CC BY 4.0, pasted onto drawn backgrounds.'},
              open(f'{out}/manifest.json', 'w'), indent=1)
