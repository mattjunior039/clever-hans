"""Picks 20 pairs of real objects from CORe50 and downloads only their photos.

python3 scripts/real-photos.py <folder>    then: node scripts/score-real.ts <folder>
The rules are in docs/real-photos.md. Needs Pillow.
"""
import concurrent.futures, io, json, os, random, struct, sys, urllib.request, zipfile, zlib
from PIL import Image

URL = 'http://bias.csr.unibo.it/maltoni/download/core50/core50_128x128.zip'
KINDS = ['plug adapter', 'mobile phone', 'scissors', 'light bulb', 'can', 'glasses', 'ball', 'marker', 'cup', 'remote control']


def read(a, b):
    with urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': f'bytes={a}-{b - 1}'}), timeout=60) as r:
        assert r.status == 206, 'the server did not send a part of the file'
        return r.read()


class Remote(io.RawIOBase):
    """The zip on the server, read a piece at a time."""
    def __init__(self):
        self.at, self.size = 0, int(urllib.request.urlopen(urllib.request.Request(URL, method='HEAD'), timeout=30).headers['Content-Length'])
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.at
    def seek(self, to, start=0):
        self.at = (0, self.at, self.size)[start] + to
        return self.at
    def readinto(self, buf):
        d = read(self.at, min(self.size, self.at + len(buf))) if self.at < self.size else b''
        buf[:len(d)] = d; self.at += len(d)
        return len(d)


def pick_pairs():
    rng = random.Random(1904)
    while True:  # four rounds; in each, the ten kinds split into five pairs
        rounds = [rng.sample(range(10), 10) for _ in range(4)]
        kinds = [tuple(r[i:i + 2]) for r in rounds for i in range(0, 10, 2)]
        if len({frozenset(k) for k in kinds}) == 20: break
    left = {k: rng.sample(range(1, 6), 5) for k in range(10)}
    return [{'objects': [k * 5 + left[k].pop() for k in pair], 'names': [KINDS[k] for k in pair], 'places': rng.sample(range(1, 12), 2)} for pair in kinds]


def spread(clip, a, b, n):
    """n photos evenly spaced between two points of a clip."""
    lo, hi = a * (len(clip) - 1), b * (len(clip) - 1)
    return [clip[round(lo + (hi - lo) * i / (n - 1))] for i in range(n)]


def main(out):
    os.makedirs(out, exist_ok=True)
    index = f'{out}/index.json'
    if not os.path.exists(index):
        z = zipfile.ZipFile(io.BufferedReader(Remote(), 4 << 20))
        json.dump([(i.filename, i.header_offset, i.compress_size, i.compress_type, i.file_size, i.CRC) for i in z.infolist()], open(index, 'w'))
    clips = {}
    for e in json.load(open(index)):
        if e[0].endswith('.png'):
            _, s, o, _ = e[0].split('/')
            clips.setdefault((int(o[1:]), int(s[1:])), []).append(e)
    for c in clips.values(): c.sort()

    pairs, shots = pick_pairs(), []
    for n, p in enumerate(pairs):
        for obj, o in enumerate(p['objects']):
            for bg, s in enumerate(p['places']):
                same, clip = obj == bg, clips[o, s]
                shots += [(n, obj, bg, 'train' if same else 'repair', e) for e in spread(clip, 0, .6, 10)]
                shots += [(n, obj, bg, 'exam' if same else 'swap', e) for e in spread(clip, .67, 1, 6)]

    def fetch(shot):
        name, at, size, kind, full, crc = shot[4]
        raw = read(at, at + 30 + len(name) + 200 + size)
        a, b = struct.unpack('<HH', raw[26:30])
        body = raw[30 + a + b:30 + a + b + size]
        data = zlib.decompress(body, -15) if kind == 8 else body
        assert len(data) == full and zlib.crc32(data) == crc, name
        return Image.open(io.BytesIO(data)).convert('RGB').resize((224, 224), Image.BILINEAR)

    with concurrent.futures.ThreadPoolExecutor(6) as pool, open(f'{out}/photos.u8', 'wb') as f:
        for i, im in enumerate(pool.map(fetch, shots), 1):
            f.write(im.tobytes())
            if i % 200 == 0: print(i, 'of', len(shots), flush=True)
    json.dump({'pairs': pairs, 'shots': [[*s[:4], s[4][0]] for s in shots]}, open(f'{out}/photos.json', 'w'))
    print(sum(s[4][2] for s in shots) / 1e6, 'MB of photos')


if __name__ == '__main__':
    if len(sys.argv) > 1: main(sys.argv[1])
    else:
        for p in pick_pairs(): print(p)
