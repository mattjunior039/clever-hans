// Turns a photo into what each AI "sees". Everything runs on this device.
import * as ort from 'onnxruntime-web/wasm';
import { normalize } from './head.ts';
import { LAST, MIDDLE } from './layers.ts';

const SIZE = 224;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
let session: Promise<ort.InferenceSession> | null = null;

async function open(onProgress: (share: number) => void) {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { wasm: new URL('ort-wasm-simd-threaded.wasm', location.href).href };
  const r = await fetch('model/two-depths.onnx');
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
  const total = Number(r.headers.get('content-length')) || 22e6;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  for (const reader = r.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onProgress(Math.min(1, (got += value.length) / total));
  }
  return ort.InferenceSession.create(new Uint8Array(await new Blob(parts).arrayBuffer()), { logSeverityLevel: 3 });
}

/** Load once. After a failure the next call tries again. */
export function loadVision(onProgress: (share: number) => void = () => {}) {
  session ??= open(onProgress).catch((e) => {
    session = null;
    throw e;
  });
  return session;
}

export function square(src: HTMLImageElement | HTMLVideoElement) {
  const [w, h] = src instanceof HTMLVideoElement ? [src.videoWidth, src.videoHeight] : [src.naturalWidth, src.naturalHeight];
  const side = Math.min(w, h);
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  c.getContext('2d', { willReadFrequently: true })!.drawImage(src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return c;
}

export async function look(canvas: HTMLCanvasElement) {
  const s = await loadVision();
  const px = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, SIZE, SIZE).data;
  const n = SIZE * SIZE;
  const x = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, SIZE, SIZE]) }, [MIDDLE, LAST]);
  // The middle layer is a grid. Average each channel over the grid, as the network does at its end.
  const grid = out[MIDDLE].data as Float32Array;
  const channels = out[MIDDLE].dims[1];
  const cells = grid.length / channels;
  const mid = new Float32Array(channels);
  for (let c = 0; c < channels; c++) for (let a = 0; a < cells; a++) mid[c] += grid[c * cells + a] / cells;
  return { mid: normalize(mid), full: normalize(out[LAST].data as Float32Array) };
}
