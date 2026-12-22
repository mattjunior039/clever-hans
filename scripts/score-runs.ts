// Scores the simulated background-swap runs on several depths of the network.
// Usage: node scripts/score-runs.ts <photos-prefix> [max photos]   (photos come from photos.py)
import fs from 'node:fs';
import * as ort from 'onnxruntime-web';
import { argmax, normalize, predict, trainHead, zeroHead } from '../src/head.ts';
import { fetchModel } from './fetch-model.ts';
import { addOutputs } from './onnx-outputs.ts';

const add = (s: number, b: number) => `/blocks/blocks.${s}/blocks.${s}.${b}/Add_output_0`;
const DEPTHS: Record<string, string> = { stage1: add(1, 1), stage2: add(2, 2), stage3: add(3, 3), stage4: add(4, 1), stage5: add(5, 2), last: '/flatten/Flatten_output_0' };
const [prefix, max] = [process.argv[2], Number(process.argv[3] ?? Infinity)];
const meta = (JSON.parse(fs.readFileSync(`${prefix}.json`, 'utf8')) as number[][]).slice(0, max); // [size, run, object, background, index]
const px = fs.readFileSync(`${prefix}.u8`);

ort.env.wasm.numThreads = 3;
const s = await ort.InferenceSession.create(addOutputs(await fetchModel(), Object.values(DEPTHS)), { logSeverityLevel: 3 });
const [N, B] = [224 * 224, 24];
const [M, D] = [[0.485, 0.456, 0.406], [0.229, 0.224, 0.225]];
const feats: Record<string, Float32Array[]> = Object.fromEntries(Object.keys(DEPTHS).map((k) => [k, []]));
const t0 = performance.now();
for (let i = 0; i < meta.length; i += B) {
  const n = Math.min(B, meta.length - i);
  const x = new Float32Array(n * 3 * N);
  for (let j = 0; j < n; j++) for (let p = 0; p < N; p++) for (let c = 0; c < 3; c++) x[(j * 3 + c) * N + p] = (px[((i + j) * N + p) * 3 + c] / 255 - M[c]) / D[c];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [n, 3, 224, 224]) });
  for (const [k, name] of Object.entries(DEPTHS)) {
    const t = out[name];
    const d = t.data as Float32Array;
    const [C, A] = [t.dims[1], t.dims.slice(2).reduce((a, b) => a * b, 1)];
    for (let j = 0; j < n; j++) {
      const f = new Float32Array(C);
      for (let c = 0; c < C; c++) for (let a = 0; a < A; a++) f[c] += d[(j * C + c) * A + a] / A;
      feats[k].push(normalize(f));
    }
  }
}
const ms = (performance.now() - t0) / meta.length;
if (max < Infinity) { console.log(`${ms.toFixed(1)} ms per photo`); process.exit(); }

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const runs = [...new Set(meta.map((m) => m[1]))];
for (const [k, F] of Object.entries(feats)) {
  const dim = { inDim: F[0].length, classes: 2 };
  const R: Record<string, number[]> = { exam: [], swap: [], empty: [], fixed: [], fixedNew: [] };
  for (const q of runs) {
    const r = meta.flatMap((m, i) => (m[1] === q ? [{ obj: m[2], bg: m[3], j: m[4], x: F[i] }] : []));
    type P = (typeof r)[number];
    const fit = (t: P[]) => trainHead(zeroHead(dim), dim, t.map((p) => p.x), t.map((p) => p.obj));
    const says = (w: Float32Array, p: P) => argmax(predict(w, dim, p.x));
    const acc = (w: Float32Array, t: P[]) => mean(t.map((p) => +(says(w, p) === p.obj)));
    const w = fit(r.filter((p) => p.obj >= 0 && p.bg === p.obj && p.j < 10));
    const w2 = fit(r.filter((p) => p.obj >= 0 && p.bg < 2 && p.j < 10)); // what the page trains on after the repair
    R.exam.push(acc(w, r.filter((p) => p.obj >= 0 && p.bg === p.obj && p.j >= 10)));
    R.swap.push(acc(w, r.filter((p) => p.obj >= 0 && p.bg === 1 - p.obj && p.j >= 10)));
    R.empty.push(mean(r.filter((p) => p.obj < 0).map((p) => +(says(w, p) === p.bg))));
    R.fixed.push(acc(w2, r.filter((p) => p.obj >= 0 && p.bg === 1 - p.obj && p.j >= 10))); // the swap test again
    R.fixedNew.push(acc(w2, r.filter((p) => p.bg === 2)));
  }
  console.log(prefix.split('/').pop(), k.padEnd(6), Object.entries(R).map(([n, v]) => `${n} ${(mean(v) * 100).toFixed(0)}`.padEnd(12)).join(' '), `fooled ${R.swap.filter((v) => v <= 0.5).length}/${runs.length}  worst exam ${(Math.min(...R.exam) * 100).toFixed(0)}`);
}
