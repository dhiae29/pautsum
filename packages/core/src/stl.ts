import { area, boxOf, crossesItself, distance, line, type Edge, type Point } from './geometry.ts';
import { join } from './dxf.ts';
import type { Part } from './project.ts';
import type { Corner } from './solids.ts';

/** Triangles of an STL file: nine numbers each, three corners with x, y and z, in the unit of the file. */
export interface Mesh {
  corners: Float32Array;
  low: [number, number, number];
  high: [number, number, number];
}
export type Axis = 0 | 1 | 2;

const MOST_TRIANGLES = 1_000_000;
const MOST_EDGES = 5000;

/**
 * Reads an STL file: 80 bytes of head, the count, then 50 bytes for each triangle, or the same as text. Format: 3D
 * Systems, 1989, as described at https://www.loc.gov/preservation/digital/formats/fdd/fdd000504.shtml.
 */
export function readStl(data: ArrayBuffer): Mesh | 'notStl' | 'tooLarge' {
  const view = new DataView(data);
  const count = data.byteLength >= 84 ? view.getUint32(80, true) : 0;
  let corners: Float32Array;
  // Some binary files begin with the word "solid" too, so the length decides.
  if (count > 0 && data.byteLength === 84 + 50 * count) {
    if (count > MOST_TRIANGLES) return 'tooLarge';
    corners = new Float32Array(9 * count);
    for (let t = 0; t < count; t++)
      for (let k = 0; k < 9; k++) corners[9 * t + k] = view.getFloat32(96 + 50 * t + 4 * k, true);
  } else {
    if (data.byteLength > 300 * MOST_TRIANGLES) return 'tooLarge';
    const text = new TextDecoder().decode(data);
    if (!/^\s*solid\b/i.test(text)) return 'notStl';
    const found = [...text.matchAll(/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)];
    if (!found.length || found.length % 3) return 'notStl';
    if (found.length > 3 * MOST_TRIANGLES) return 'tooLarge';
    corners = Float32Array.from(found.flatMap((m) => [Number(m[1]), Number(m[2]), Number(m[3])]));
  }
  const low: Mesh['low'] = [Infinity, Infinity, Infinity];
  const high: Mesh['high'] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < corners.length; i++) {
    const v = corners[i] as number;
    if (!Number.isFinite(v)) return 'notStl';
    const k = (i % 3) as Axis;
    if (v < low[k]) low[k] = v;
    if (v > high[k]) high[k] = v;
  }
  return { corners, low, high };
}

export type StlCut =
  | { ok: true; part: Extract<Part, { kind: 'profile' }> }
  | { ok: false; reason: 'empty' | 'tooLarge' | 'tooBig' | 'open' | 'crosses' };

/**
 * The outline where a level plane cuts the mesh. across: the axis the plane stands square to; the weld runs along it.
 * up: the axis that points up on the drawing. at: place of the plane, in the unit of the file. size: metres in one unit.
 */
export function cutStl({ corners }: Mesh, across: Axis, up: Axis, at: number, size: number): StlCut {
  const wide = (3 - across - up) as Axis;
  const edges: Edge[] = [];
  const get = (t: number, p: number, k: number) => corners[9 * t + 3 * p + k] as number;
  for (let t = 0; t < corners.length / 9; t++) {
    const ends: Point[] = [];
    for (let p = 0; p < 3; p++) {
      const q = (p + 1) % 3;
      // A corner right on the plane counts as above it, so every triangle is cut twice or not at all.
      const [a, b] = [get(t, p, across) - at, get(t, q, across) - at];
      if (a < 0 === b < 0) continue;
      // From the lower corner up: both neighbours of an edge get the very same place.
      const [i, j, s] = a < 0 ? [p, q, a / (a - b)] : [q, p, b / (b - a)];
      const on = (k: Axis) => get(t, i, k) + s * (get(t, j, k) - get(t, i, k));
      ends.push([on(wide) * size, -on(up) * size]);
    }
    const [a, b] = ends;
    if (a && b && distance(a, b) > 1e-7) edges.push(line(a, b, 'side'));
    if (edges.length > MOST_EDGES) return { ok: false, reason: 'tooLarge' };
  }
  if (!edges.length) return { ok: false, reason: 'empty' };
  const joined = join(edges);
  if ('open' in joined) return { ok: false, reason: 'open' };
  const loops = joined.loops.map(straightened).filter((l) => l.length > 2 && area(l) > 1e-10);
  if (!loops.length) return { ok: false, reason: 'empty' };
  if (loops.length > 200) return { ok: false, reason: 'tooLarge' };
  if (loops.some(crossesItself)) return { ok: false, reason: 'crosses' };
  const box = boxOf(loops.flat());
  if (box.x2 - box.x1 > 20 || box.z2 - box.z1 > 20) return { ok: false, reason: 'tooBig' };
  const middle = (box.x1 + box.x2) / 2;
  return {
    ok: true,
    part: {
      kind: 'profile',
      loops: loops.map((l) => l.map(({ a }): Corner => [a[0] - middle, a[1] - box.z1, 0])),
    },
  };
}

/** A flat face comes as many triangles, so as many short lines: those that go straight on become one. */
function straightened(loop: Edge[]): Edge[] {
  const places: Point[] = [];
  const bends = (a: Point, b: Point, c: Point) => {
    const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    // How far the middle corner lies from the straight line, or a way back on itself.
    return ux * vx + uz * vz < 0 || Math.abs(ux * vz - uz * vx) > 1e-6 * long;
  };
  const all = loop.map((e) => e.a);
  all.forEach((p, i) => {
    const next = all[(i + 1) % all.length] as Point;
    const before = places.at(-1) ?? (all.at(-1) as Point);
    if (bends(before, p, next)) places.push(p);
  });
  return places.map((p, i) => line(p, places[(i + 1) % places.length] as Point, 'side'));
}
