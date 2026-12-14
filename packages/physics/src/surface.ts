import { arcOf, pointsOf, reversed, type Arc, type Edge, type Point, type Section } from '@ultrasim/core';

export type Face = 'top' | 'bottom' | 'left' | 'right';

interface Piece {
  edge: Edge;
  arc: Arc | null;
  /** Place along the surface of both ends, from the datum. */
  s0: number;
  s1: number;
  /** The metal lies to this side of the direction of travel: normal into the metal = into * (-tz, tx). */
  into: 1 | -1;
}

/**
 * A surface where a probe can stand, measured along itself in metres. 0 is the weld centre, or the middle of the part
 * when it has no weld. On top and below it runs to the right, on the sides it runs down.
 */
export interface Surface {
  pieces: Piece[];
}

export interface Stand {
  p: Point;
  /** Along the surface, towards larger s. */
  ahead: Point;
  into: Point;
  /** Radius of the surface here. 0: flat. */
  radius: number;
  /** False over a weld cap, a keyway or past the end. */
  on: boolean;
}

const DATUM = { top: 0, bottom: 0, left: 1, right: 1 } as const;
const memo = new WeakMap<Section, Partial<Record<Face, Surface | null>>>();

export function surfaceOf(section: Section, face: Face): Surface | null {
  const known = memo.get(section) ?? {};
  memo.set(section, known);
  return (known[face] ??= build(section, face));
}

function build(section: Section, face: Face): Surface | null {
  const u = DATUM[face];
  const found: { edge: Edge; into: 1 | -1; out: number }[] = [];
  const collect = (loops: readonly Edge[][], wanted: (e: Edge) => boolean) => {
    for (const loop of loops) {
      const p = pointsOf(loop);
      const turn = p.reduce((sum, [x, z], i) => {
        const [x2, z2] = p[(i + 1) % p.length] as Point;
        return sum + x * z2 - x2 * z;
      }, 0);
      for (const e of loop) {
        if (!wanted(e)) continue;
        const [dx, dz] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
        // Out of the metal, on an outline that turns from +x to +z: (dz, -dx).
        const [nx, nz] = turn > 0 ? [dz, -dx] : [-dz, dx];
        const looks = Math.abs(nz) >= Math.abs(nx) ? (nz < 0 ? 'top' : 'bottom') : nx < 0 ? 'left' : 'right';
        if (looks !== face) continue;
        const back = e.b[u] < e.a[u];
        const edge = back ? (reversed([e])[0] as Edge) : e;
        const middle = (e.a[1 - u] as number) + (e.b[1 - u] as number);
        found.push({
          edge,
          into: turn > 0 === back ? -1 : 1,
          out: face === 'top' || face === 'left' ? -middle : middle,
        });
      }
    }
  };
  collect(section.solids, (e) => e.role === 'scan' || e.role === 'back');
  if (!found.length) collect(section.solids, (e) => e.role === 'bore');
  if (!found.length) return null;
  // A weld ground flush is part of the surface.
  collect(
    section.welds,
    (e) =>
      (e.role === 'cap' || e.role === 'root') &&
      e.bulge === 0 &&
      Math.abs((e.a[1 - u] as number) - (e.b[1 - u] as number)) < 1e-9,
  );
  // Where two lie behind each other, as the branches of a K joint, the outer one is the surface.
  const kept: typeof found = [];
  for (const f of found.sort((a, b) => b.out - a.out))
    if (kept.every((k) => f.edge.b[u] <= k.edge.a[u] + 1e-9 || f.edge.a[u] >= k.edge.b[u] - 1e-9))
      kept.push(f);
  kept.sort((a, b) => a.edge.a[u] - b.edge.a[u]);

  const first = kept[0] as (typeof kept)[number];
  const datum = u === 0 || section.welds.length ? 0 : (first.edge.a[1] + (kept.at(-1)?.edge.b[1] ?? 0)) / 2;
  const pieces = kept.map(({ edge, into }): Piece => ({
    edge,
    into,
    arc: edge.bulge === 0 ? null : arcOf(edge),
    s0: 0,
    s1: 0,
  }));
  const length = (p: Piece) =>
    p.arc
      ? Math.abs(p.arc.sweep) * p.arc.r
      : Math.hypot(p.edge.b[0] - p.edge.a[0], p.edge.b[1] - p.edge.a[1]);
  /** From the datum to the start of a piece, along its own line or circle. */
  const start = (p: Piece) => {
    const { edge, arc } = p;
    if (!arc) return ((edge.a[u] - datum) * length(p)) / (edge.b[u] - edge.a[u]);
    const off = (datum - (arc.c[u] as number)) / arc.r;
    const to =
      u === 0 ? Math.acos(Math.max(-1, Math.min(1, off))) : Math.asin(Math.max(-1, Math.min(1, off)));
    // Of the two places at that height, the one nearer to the piece.
    const turns = (t: number) => Math.atan2(Math.sin(t - arc.start), Math.cos(t - arc.start));
    const ways = (u === 0 ? [to, -to] : [to, Math.PI - to]).map(turns);
    const best = ways.reduce((a, b) => (Math.abs(a) < Math.abs(b) ? a : b));
    return -best * arc.r * Math.sign(arc.sweep);
  };
  const right = pieces.findIndex((p) => p.edge.b[u] > datum);
  const set = (p: Piece, s0: number) => Object.assign(p, { s0, s1: s0 + length(p) });
  const from = right < 0 ? pieces.length : right;
  for (let i = from; i < pieces.length; i++) {
    const [p, before] = [pieces[i] as Piece, pieces[i - 1]];
    set(p, i === from || !before ? start(p) : before.s1 + p.edge.a[u] - before.edge.b[u]);
  }
  for (let i = from - 1; i >= 0; i--) {
    const [p, next] = [pieces[i] as Piece, pieces[i + 1]];
    const end = i === from - 1 || !next ? start(p) + length(p) : next.s0 - (next.edge.a[u] - p.edge.b[u]);
    set(p, end - length(p));
  }
  return { pieces };
}

/** Where a probe at s stands. Off the surface it stands on the straight continuation of the nearest piece. */
export function standAt({ pieces }: Surface, s: number): Stand {
  let best = pieces[0] as Piece;
  let away = Infinity;
  for (const p of pieces) {
    const d = Math.max(p.s0 - s, s - p.s1);
    if (d < away) [best, away] = [p, d];
  }
  const inside = Math.min(best.s1, Math.max(best.s0, s));
  const { edge, arc, into } = best;
  let p: Point;
  let ahead: Point;
  if (arc) {
    const way = Math.sign(arc.sweep);
    const t = arc.start + (way * (inside - best.s0)) / arc.r;
    p = [arc.c[0] + arc.r * Math.cos(t), arc.c[1] + arc.r * Math.sin(t)];
    ahead = [-way * Math.sin(t), way * Math.cos(t)];
  } else {
    const l = best.s1 - best.s0;
    ahead = [(edge.b[0] - edge.a[0]) / l, (edge.b[1] - edge.a[1]) / l];
    p = [edge.a[0] + ahead[0] * (inside - best.s0), edge.a[1] + ahead[1] * (inside - best.s0)];
  }
  const past = s - inside;
  return {
    p: [p[0] + ahead[0] * past, p[1] + ahead[1] * past],
    ahead,
    into: [-into * ahead[1], into * ahead[0]],
    radius: arc?.r ?? 0,
    on: away <= 1e-9,
  };
}

/** Is everything between two places on one flat piece? */
export const flatBetween = ({ pieces }: Surface, a: number, b: number) =>
  pieces.some((p) => !p.arc && Math.min(a, b) >= p.s0 - 1e-9 && Math.max(a, b) <= p.s1 + 1e-9);

/** Is the surface level between two places, also when it is made of several pieces? Within 0.05 mm. */
export function levelBetween(surface: Surface, a: number, b: number): boolean {
  const { p, into } = standAt(surface, a);
  return Array.from({ length: 41 }, (_, i) => standAt(surface, a + ((b - a) * i) / 40).p).every(
    (q) => Math.abs((q[0] - p[0]) * into[0] + (q[1] - p[1]) * into[1]) < 5e-5,
  );
}

/** Place on the surface nearest to a point. */
export function nearestTo({ pieces }: Surface, [x, z]: Point): number {
  let best = 0;
  let away = Infinity;
  for (const { edge, arc, s0, s1 } of pieces) {
    let s: number;
    if (arc) {
      const way = Math.sign(arc.sweep);
      const t = Math.atan2(z - arc.c[1], x - arc.c[0]) - arc.start;
      s = s0 + way * Math.atan2(Math.sin(t), Math.cos(t)) * arc.r;
    } else {
      const [dx, dz] = [edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]];
      s = s0 + ((x - edge.a[0]) * dx + (z - edge.a[1]) * dz) / (s1 - s0);
    }
    s = Math.min(s1, Math.max(s0, s));
    const { p } = standAt({ pieces }, s);
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < away) [best, away] = [s, d];
  }
  return best;
}
