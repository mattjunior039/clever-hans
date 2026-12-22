// Adds extra outputs to an ONNX file without touching its weights.
// Adapted from Recompute Lab (MIT), hub/src/onnx-surgery.ts.

function readVarint(b: Uint8Array, pos: number): [number, number] {
  let v = 0;
  let mul = 1;
  for (;;) {
    const byte = b[pos++];
    v += (byte & 0x7f) * mul;
    if (byte < 0x80) return [v, pos];
    mul *= 128;
    if (mul > 2 ** 63) throw new Error('bad varint');
  }
}

function varint(n: number): number[] {
  const out: number[] = [];
  while (n >= 0x80) {
    out.push((n % 128) | 0x80);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return out;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const field = (num: number, p: Uint8Array) =>
  concat([Uint8Array.from(varint((num << 3) | 2)), Uint8Array.from(varint(p.length)), p]);

interface Field { num: number; wire: number; start: number; dataStart: number; end: number }

function scan(b: Uint8Array, from = 0, to = b.length): Field[] {
  const out: Field[] = [];
  let pos = from;
  while (pos < to) {
    const start = pos;
    let tag: number;
    [tag, pos] = readVarint(b, pos);
    const wire = tag & 7;
    let dataStart = pos;
    if (wire === 0) [, pos] = readVarint(b, pos);
    else if (wire === 1) pos += 8;
    else if (wire === 5) pos += 4;
    else if (wire === 2) {
      let len: number;
      [len, dataStart] = readVarint(b, pos);
      pos = dataStart + len;
    } else throw new Error(`unsupported wire type ${wire}`);
    out.push({ num: Math.floor(tag / 8), wire, start, dataStart, end: pos });
  }
  if (pos !== to) throw new Error('protobuf overrun');
  return out;
}

const graphOf = (m: Uint8Array) => {
  const g = scan(m).find((f) => f.num === 7 && f.wire === 2);
  if (!g) throw new Error('no graph in model');
  return g;
};

/** Every node's operator and output names, in graph order. */
export function nodes(model: Uint8Array): { op: string; outputs: string[] }[] {
  const g = graphOf(model);
  return scan(model, g.dataStart, g.end)
    .filter((f) => f.num === 1)
    .map((f) => {
      const inner = scan(model, f.dataStart, f.end);
      const text = (x: Field) => dec.decode(model.subarray(x.dataStart, x.end));
      return { op: text(inner.find((x) => x.num === 4)!), outputs: inner.filter((x) => x.num === 2).map(text) };
    });
}

/** A copy of the model with each named float tensor added as a graph output. */
export function addOutputs(model: Uint8Array, tensors: string[]): Uint8Array {
  const known = new Set(nodes(model).flatMap((n) => n.outputs));
  for (const t of tensors) if (!known.has(t)) throw new Error(`tensor ${t} not found in graph`);
  const g = graphOf(model);
  const floatType = field(2, field(1, Uint8Array.from([8, 1]))); // tensor of FLOAT, shape left to the runtime
  const extra = tensors.map((t) => field(12, concat([field(1, enc.encode(t)), floatType])));
  return concat([model.subarray(0, g.start), field(7, concat([model.subarray(g.dataStart, g.end), ...extra])), model.subarray(g.end)]);
}
