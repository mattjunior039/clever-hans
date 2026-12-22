// Downloads the pinned model once and checks its SHA-256.
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_ = 'https://huggingface.co/onnx-community/mobilenetv3_large_100.ra_in1k/resolve/ded3e24c1c5a7972b79cf589903e00353a253217/onnx/model.onnx';
const SHA = 'a88a7545cb3fbafffeb6f09140d56c88f73cebf6a892cd80cf8c5ce4f2a0293d';

export async function fetchModel(): Promise<Uint8Array> {
  const file = '.cache/mobilenetv3.onnx';
  if (!fs.existsSync(file)) {
    const r = await fetch(URL_);
    if (!r.ok) throw new Error(`model download failed: HTTP ${r.status}`);
    fs.mkdirSync('.cache', { recursive: true });
    fs.writeFileSync(file, new Uint8Array(await r.arrayBuffer()));
  }
  const bytes = new Uint8Array(fs.readFileSync(file));
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  if (sha !== SHA) throw new Error(`model checksum mismatch: ${sha}`);
  return bytes;
}
