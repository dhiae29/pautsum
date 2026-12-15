/// <reference types="node" />
// Test only: the physics code itself has no Node.
import { inflateSync } from 'node:zlib';

/** A numeric array, a text, or a struct of them, from a MAT 5 file. Only what the test data use. */
export type MatValue =
  | { kind: 'number'; dims: number[]; re: Float64Array }
  | { kind: 'text'; text: string }
  | { kind: 'struct'; fields: Record<string, MatValue> };

const SIZES: Record<number, [number, (v: DataView, o: number) => number]> = {
  1: [1, (v, o) => v.getInt8(o)],
  2: [1, (v, o) => v.getUint8(o)],
  3: [2, (v, o) => v.getInt16(o, true)],
  4: [2, (v, o) => v.getUint16(o, true)],
  5: [4, (v, o) => v.getInt32(o, true)],
  6: [4, (v, o) => v.getUint32(o, true)],
  7: [4, (v, o) => v.getFloat32(o, true)],
  9: [8, (v, o) => v.getFloat64(o, true)],
};

interface Tag {
  type: number;
  data: Uint8Array;
}
/** The data elements of a part: small ones hold their data in the tag itself. */
function tagsOf(b: Uint8Array): Tag[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: Tag[] = [];
  let o = 0;
  while (o + 8 <= b.length) {
    const first = v.getUint32(o, true);
    if (first >>> 16) {
      out.push({ type: first & 0xffff, data: b.subarray(o + 4, o + 4 + (first >>> 16)) });
      o += 8;
    } else {
      const n = v.getUint32(o + 4, true);
      out.push({ type: first, data: b.subarray(o + 8, o + 8 + n) });
      o += 8 + Math.ceil(n / 8) * 8;
    }
  }
  return out;
}
function numbers({ type, data }: Tag): Float64Array {
  const kind = SIZES[type];
  if (!kind) throw new Error(`MAT type ${type} not read`);
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return Float64Array.from({ length: data.length / kind[0] }, (_, i) => kind[1](v, i * kind[0]));
}
const text = (b: Uint8Array) => String.fromCharCode(...b).replace(/\0.*$/, '');

function matrix(b: Uint8Array): [string, MatValue] {
  const [flags, dims, name, ...rest] = tagsOf(b) as [Tag, Tag, Tag, ...Tag[]];
  const kind = (flags.data[0] as number) & 0xff;
  if (kind === 2) {
    const [width, names, ...parts] = rest as [Tag, Tag, ...Tag[]];
    const w = numbers(width)[0] as number;
    const fields: Record<string, MatValue> = {};
    parts.forEach((p, i) => (fields[text(names.data.subarray(i * w, (i + 1) * w))] = matrix(p.data)[1]));
    return [text(name.data), { kind: 'struct', fields }];
  }
  const [re] = rest as [Tag];
  if (kind === 4) return [text(name.data), { kind: 'text', text: String.fromCharCode(...numbers(re)) }];
  return [text(name.data), { kind: 'number', dims: Array.from(numbers(dims)), re: numbers(re) }];
}

/** The top variables of a MAT 5 file (with zlib parts, as MATLAB writes them). */
export function readMat(file: Uint8Array): Record<string, MatValue> {
  const out: Record<string, MatValue> = {};
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let o = 128;
  while (o + 8 <= file.length) {
    const [type, n] = [v.getUint32(o, true), v.getUint32(o + 4, true)];
    let part = file.subarray(o + 8, o + 8 + n);
    o += 8 + n;
    if (type === 15) part = inflateSync(part).subarray(8);
    else if (type !== 14) continue;
    const [name, value] = matrix(part);
    out[name] = value;
  }
  return out;
}
