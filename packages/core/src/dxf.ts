import {
  area,
  arcEdge,
  boxOf,
  crossesItself,
  distance,
  line,
  reversed,
  type Edge,
  type Point,
} from './geometry.ts';
import type { Part } from './project.ts';
import type { Corner } from './solids.ts';

export type DxfResult =
  | {
      ok: true;
      part: Extract<Part, { kind: 'profile' }>;
      /** The file does not say its unit. Then one unit is 1 mm. */
      unitGuessed: boolean;
      /** Texts, dimensions and other things that are not part of the outline. */
      skipped: string[];
    }
  | { ok: false; reason: 'notDxf' | 'binary' | 'empty' | 'tooLarge' | 'tooBig' | 'crosses' }
  | { ok: false; reason: 'shape'; name: string }
  /** The outline has an open end, in metres of the drawing. */
  | { ok: false; reason: 'open'; at: Point };

/** $INSUNITS values of the public DXF reference, in metres. */
const UNIT: Record<string, number> = {
  1: 0.0254,
  2: 0.3048,
  4: 1e-3,
  5: 1e-2,
  6: 1,
  8: 2.54e-8,
  9: 2.54e-5,
  13: 1e-6,
  14: 0.1,
};

/** Entities that only explain a drawing. Every other unknown entity is refused by name. */
const NOTES = new Set(
  'TEXT MTEXT DIMENSION LEADER MULTILEADER MLEADER POINT HATCH VIEWPORT ATTDEF ATTRIB TOLERANCE IMAGE WIPEOUT XLINE RAY'.split(
    ' ',
  ),
);

/** Ends closer than this are one corner. */
const JOIN = 2e-5;
const MOST = 5000;

type Pair = [code: number, value: string];
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Reads lines, arcs, circles and polylines from the ENTITIES of a text DXF file, and joins them to outlines. */
export function readDxf(text: string): DxfResult {
  if (text.startsWith('AutoCAD Binary DXF')) return { ok: false, reason: 'binary' };
  if (text.length > 20_000_000) return { ok: false, reason: 'tooLarge' };
  const raw = text.split(/\r\n|\r|\n/);
  const pairs: Pair[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const code = Number(raw[i]);
    if (!Number.isInteger(code)) return { ok: false, reason: 'notDxf' };
    pairs.push([code, (raw[i + 1] as string).trim()]);
  }
  const start = pairs.findIndex(
    ([c, v], i) => c === 2 && v === 'ENTITIES' && pairs[i - 1]?.[1] === 'SECTION',
  );
  if (start < 0) return { ok: false, reason: 'notDxf' };
  const unitAt = pairs.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
  const unit = unitAt < 0 ? undefined : UNIT[pairs[unitAt + 1]?.[1] ?? ''];
  const size = unit ?? 1e-3;

  const edges: Edge[] = [];
  const skipped = new Set<string>();
  // y points up in a drawing, depth points down here. That turns every arc around.
  const P = (x: number, y: number): Point => [x * size, -y * size];
  const poly = (corners: { x: number; y: number; bulge: number }[], closed: boolean, mirrored: boolean) => {
    const s = mirrored ? -1 : 1;
    corners.forEach((c, i) => {
      const next = corners[i + 1] ?? (closed ? corners[0] : undefined);
      if (next && next !== c)
        edges.push({ a: P(s * c.x, c.y), b: P(s * next.x, next.y), bulge: -s * c.bulge, role: 'side' });
    });
  };

  let i = start + 1;
  const entity = () => {
    const name = (pairs[i++] as Pair)[1];
    const own: Pair[] = [];
    while (i < pairs.length && (pairs[i] as Pair)[0] !== 0) own.push(pairs[i++] as Pair);
    return { name, own };
  };
  while (i < pairs.length) {
    if ((pairs[i] as Pair)[0] !== 0) return { ok: false, reason: 'notDxf' };
    const { name, own } = entity();
    if (name === 'ENDSEC') break;
    const num = (code: number, missing = 0) => {
      const v = own.find(([c]) => c === code);
      return v ? Number(v[1]) : missing;
    };
    // Seen from the back: x is mirrored in the numbers of arcs and polylines.
    const mirrored = num(230, 1) < 0;
    const s = mirrored ? -1 : 1;
    // Paper space holds the frame of the sheet, not the part.
    if (num(67) === 1) continue;
    if (name === 'LINE') edges.push(line(P(num(10), num(20)), P(num(11), num(21)), 'side'));
    else if (name === 'ARC' || name === 'CIRCLE') {
      const c = P(s * num(10), num(20));
      const r = num(40) * size;
      const from = name === 'CIRCLE' ? 0 : num(50);
      let to = name === 'CIRCLE' ? 360 : num(51);
      if (to <= from) to += 360;
      const turn = (deg: number) => (mirrored ? Math.PI + rad(deg) : -rad(deg));
      // Two halves, because one arc from a point to itself has no size.
      const half = (from + to) / 2;
      const parts = to - from > 180 ? [from, half, to] : [from, to];
      for (let k = 1; k < parts.length; k++)
        edges.push(arcEdge(c, r, turn(parts[k - 1] as number), turn(parts[k] as number), 'side'));
    } else if (name === 'LWPOLYLINE') {
      const corners: { x: number; y: number; bulge: number }[] = [];
      for (const [code, v] of own) {
        const last = corners.at(-1);
        if (code === 10) corners.push({ x: Number(v), y: 0, bulge: 0 });
        else if (code === 20 && last) last.y = Number(v);
        else if (code === 42 && last) last.bulge = Number(v);
      }
      poly(corners, (num(70) & 1) === 1, mirrored);
    } else if (name === 'POLYLINE') {
      // Only flat polylines: no mesh, no curve fitted through the points.
      if (num(70) & (4 | 8 | 16 | 64)) return { ok: false, reason: 'shape', name: 'POLYLINE 3D' };
      const corners: { x: number; y: number; bulge: number }[] = [];
      while (i < pairs.length && (pairs[i] as Pair)[1] === 'VERTEX') {
        const v = entity().own;
        const n = (code: number) => Number(v.find(([c]) => c === code)?.[1] ?? 0);
        corners.push({ x: n(10), y: n(20), bulge: n(42) });
      }
      if ((pairs[i] as Pair | undefined)?.[1] === 'SEQEND') entity();
      poly(corners, (num(70) & 1) === 1, mirrored);
    } else if (NOTES.has(name)) skipped.add(name);
    else return { ok: false, reason: 'shape', name };
    if (edges.length > MOST) return { ok: false, reason: 'tooLarge' };
  }

  if (edges.some((e) => ![...e.a, ...e.b, e.bulge].every(Number.isFinite)))
    return { ok: false, reason: 'notDxf' };
  const real = edges.filter((e) => distance(e.a, e.b) > 1e-7);
  if (!real.length) return { ok: false, reason: 'empty' };
  const joined = join(real);
  if ('open' in joined) return { ok: false, reason: 'open', at: joined.open };
  if (joined.loops.some(crossesItself)) return { ok: false, reason: 'crosses' };
  const loops = joined.loops.filter((l) => area(l) > 1e-10);
  if (!loops.length) return { ok: false, reason: 'empty' };
  const box = boxOf(loops.flat());
  if (box.x2 - box.x1 > 20 || box.z2 - box.z1 > 20) return { ok: false, reason: 'tooBig' };
  if (loops.length > 200) return { ok: false, reason: 'tooLarge' };
  const middle = (box.x1 + box.x2) / 2;
  return {
    ok: true,
    part: {
      kind: 'profile',
      loops: loops.map((l) => l.map(({ a, bulge }): Corner => [a[0] - middle, a[1] - box.z1, bulge])),
    },
    unitGuessed: unit === undefined,
    skipped: [...skipped],
  };
}

/** Joins edges end to end to closed outlines, or returns the place of an open end. */
export function join(edges: Edge[]): { loops: Edge[][] } | { open: Point } {
  const left = new Set(edges);
  const loops: Edge[][] = [];
  for (const first of edges) {
    if (!left.delete(first)) continue;
    const loop = [first];
    for (;;) {
      const last = loop.at(-1) as Edge;
      if (distance(last.b, first.a) < JOIN && (loop.length > 1 || first.bulge !== 0)) break;
      let best: Edge | null = null;
      let turned = false;
      let near = JOIN;
      for (const e of left) {
        const [da, db] = [distance(last.b, e.a), distance(last.b, e.b)];
        if (Math.min(da, db) >= near) continue;
        near = Math.min(da, db);
        best = e;
        turned = db < da;
      }
      if (!best) return { open: last.b };
      left.delete(best);
      const next = turned ? (reversed([best])[0] as Edge) : best;
      loop.push({ ...next, a: last.b });
    }
    loop[loop.length - 1] = { ...(loop.at(-1) as Edge), b: first.a };
    loops.push(loop);
  }
  return { loops };
}
