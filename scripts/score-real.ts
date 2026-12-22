// Runs the lesson's own model, training and grading on the real photos from real-photos.py.
// Usage: node scripts/score-real.ts <folder>
import fs from 'node:fs';
import * as ort from 'onnxruntime-web';
import { normalize } from '../src/head.ts';
import { LAST, MIDDLE } from '../src/layers.ts';
import { examine, trainBoth, type Photo, type Use } from '../src/lesson.ts';

const dir = process.argv[2];
const { pairs, shots } = JSON.parse(fs.readFileSync(`${dir}/photos.json`, 'utf8')) as { pairs: { objects: number[]; names: string[]; places: number[] }[]; shots: [number, 0 | 1, 0 | 1, Use, string][] };
const px = fs.readFileSync(`${dir}/photos.u8`);
const N = 224 * 224;
const [M, D] = [[0.485, 0.456, 0.406], [0.229, 0.224, 0.225]];
ort.env.wasm.numThreads = 3;
const s = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync('public/model/two-depths.onnx')), { logSeverityLevel: 3 });

const photos: (Photo & { pair: number })[] = [];
for (const [i, [pair, obj, bg, use]] of shots.entries()) {
  const x = new Float32Array(3 * N);
  for (let p = 0; p < N; p++) for (let c = 0; c < 3; c++) x[c * N + p] = (px[(i * N + p) * 3 + c] / 255 - M[c]) / D[c];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, 224, 224]) }, [MIDDLE, LAST]);
  const grid = out[MIDDLE].data as Float32Array;
  const channels = out[MIDDLE].dims[1];
  const cells = grid.length / channels;
  const mid = new Float32Array(channels);
  for (let c = 0; c < channels; c++) for (let a = 0; a < cells; a++) mid[c] += grid[c * cells + a] / cells;
  photos.push({ pair, obj, bg, use, src: '', mid: normalize(mid), full: normalize(out[LAST].data as Float32Array) });
}

const rows = pairs.map((p, n) => {
  const of = (...uses: Use[]) => photos.filter((x) => x.pair === n && uses.includes(x.use));
  const before = trainBoth(of('train'));
  const after = trainBoth(of('train', 'repair'));
  const [exam, swap, fixed] = [examine(before, of('exam')), examine(before, of('swap')), examine(after, of('swap'))];
  return { name: `${p.names[0]} (${p.objects[0]}) and ${p.names[1]} (${p.objects[1]})`, places: p.places.join(' and '), v: [exam.mid, swap.mid, fixed.mid, exam.full, swap.full, fixed.full].map((r) => r.right) };
});
console.log('| Pair (CORe50 object number) | Places | Otto: exam | Otto: swap | Otto: repaired | Juno: exam | Juno: swap | Juno: repaired |\n|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.name} | ${r.places} | ${r.v.join(' | ')} |`);
const mean = (k: number) => `${((rows.reduce((a, r) => a + r.v[k], 0) / rows.length / 12) * 100).toFixed(0)}%`;
console.log(`| **Average** | | ${[0, 1, 2, 3, 4, 5].map(mean).join(' | ')} |`);
const fooled = (k: number) => rows.filter((r) => r.v[k] <= 6).length;
console.log(`\nfooled by the swap: Otto ${fooled(1)}, Juno ${fooled(4)}, of ${rows.length}`);
console.log(`both perfect on the exam: ${rows.filter((r) => r.v[0] === 12 && r.v[3] === 12).length}; of those, Otto fooled ${rows.filter((r) => r.v[0] === 12 && r.v[3] === 12 && r.v[1] <= 6).length}`);
console.log(`still half or fewer after the repair: Otto ${fooled(2)}, Juno ${fooled(5)}`);
fs.writeFileSync(`${dir}/rows.json`, JSON.stringify(rows));
