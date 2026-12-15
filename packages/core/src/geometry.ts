/** x: across the weld or along a shaft. z: depth, 0 at the scan surface, positive downwards. Metres. */
export type Point = readonly [x: number, z: number];

/**
 * scan: a probe can stand here. back: the opposite surface. fusion: weld and plate touch, sound passes.
 * cap, root: surface of the weld. face: an unwelded face. side: cut end of the drawn piece. bore, thread: as named.
 */
export type Role = 'scan' | 'back' | 'fusion' | 'cap' | 'root' | 'face' | 'side' | 'bore' | 'thread';

/**
 * A line, or an arc when bulge is not 0. bulge = tan(sweep / 4), the same number DXF files use.
 * Positive sweep turns from +x towards +z.
 */
export interface Edge {
  a: Point;
  b: Point;
  bulge: number;
  role: Role;
}

const EPS = 1e-9;
const TURN = 2 * Math.PI;

export const line = (a: Point, b: Point, role: Role): Edge => ({ a, b, bulge: 0, role });
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Lines through points. Steps of no length are left out. */
export const lines = (role: Role, ...points: Point[]): Edge[] =>
  points
    .slice(1)
    .map((b, i) => line(points[i] as Point, b, role))
    .filter(hasLength);

export const hasLength = (e: Edge) => distance(e.a, e.b) > EPS;

export interface Arc {
  c: Point;
  r: number;
  /** Start angle and signed sweep, radians. */
  start: number;
  sweep: number;
}

/** Centre, radius and angles of an arc edge. */
export function arcOf({ a, b, bulge }: Edge): Arc {
  const chord = distance(a, b);
  // Centre lies on the normal in the middle of the chord, at (chord / 2) (1 - bulge^2) / (2 bulge).
  const k = (1 - bulge * bulge) / (4 * bulge);
  const c: Point = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k];
  return {
    c,
    r: (chord * (1 + bulge * bulge)) / (4 * Math.abs(bulge)),
    start: Math.atan2(a[1] - c[1], a[0] - c[0]),
    sweep: 4 * Math.atan(bulge),
  };
}

/** Arc around c from angle `from` to `to`, radians. */
export const arcEdge = (c: Point, r: number, from: number, to: number, role: Role): Edge => ({
  a: [c[0] + r * Math.cos(from), c[1] + r * Math.sin(from)],
  b: [c[0] + r * Math.cos(to), c[1] + r * Math.sin(to)],
  bulge: Math.tan((to - from) / 4),
  role,
});

/** Part of the sweep, 0 to 1, at which a point of the circle lies; more than 1 when it is outside the arc. */
function alongArc({ c, start, sweep }: Arc, p: Point): number {
  const turned = (Math.atan2(p[1] - c[1], p[0] - c[0]) - start) * Math.sign(sweep);
  const t = (((turned % TURN) + TURN) % TURN) / Math.abs(sweep);
  // Just before the start is the start, not a whole turn.
  return t * Math.abs(sweep) > TURN - 1e-7 ? 0 : t;
}

export interface Hit {
  point: Point;
  /** Distance along the ray in units of its direction. */
  s: number;
  index: number;
}

/** Every place where the ray p + s d, s >= 0, meets the edges, nearest first. */
export function hits(p: Point, d: Point, edges: readonly Edge[]): Hit[] {
  const found: Hit[] = [];
  edges.forEach((e, index) => {
    const add = (s: number) => {
      if (s > -EPS) found.push({ s, index, point: [p[0] + s * d[0], p[1] + s * d[1]] });
    };
    if (e.bulge === 0) {
      const u: Point = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      const det = u[0] * d[1] - u[1] * d[0];
      if (Math.abs(det) < 1e-15) return;
      const w: Point = [e.a[0] - p[0], e.a[1] - p[1]];
      const t = (w[1] * d[0] - w[0] * d[1]) / det;
      if (t > -EPS && t < 1 + EPS) add((u[0] * w[1] - u[1] * w[0]) / det);
      return;
    }
    const arc = arcOf(e);
    const w: Point = [p[0] - arc.c[0], p[1] - arc.c[1]];
    const A = d[0] * d[0] + d[1] * d[1];
    const B = w[0] * d[0] + w[1] * d[1];
    const root = B * B - A * (w[0] * w[0] + w[1] * w[1] - arc.r * arc.r);
    if (root < 0) return;
    for (const s of [(-B - Math.sqrt(root)) / A, (-B + Math.sqrt(root)) / A])
      if (alongArc(arc, [p[0] + s * d[0], p[1] + s * d[1]]) < 1 + EPS) add(s);
  });
  return found.sort((a, b) => a.s - b.s);
}

/** The part of an edge between two of its own points. */
export function between(e: Edge, a: Point, b: Point): Edge {
  if (e.bulge === 0) return { ...e, a, b };
  const arc = arcOf(e);
  const sweep = (alongArc(arc, b) - alongArc(arc, a)) * arc.sweep;
  return { ...e, a, b, bulge: Math.tan(sweep / 4) };
}

/** The chain from a point on it to its end. */
export const after = (chain: Edge[], at: Hit): Edge[] => {
  const e = chain[at.index] as Edge;
  return [between(e, at.point, e.b), ...chain.slice(at.index + 1)].filter(hasLength);
};

/** The chain from its start to a point on it. */
export const before = (chain: Edge[], at: Hit): Edge[] => {
  const e = chain[at.index] as Edge;
  return [...chain.slice(0, at.index), between(e, e.a, at.point)].filter(hasLength);
};

export const reversed = (chain: readonly Edge[]): Edge[] =>
  chain.map((e) => ({ ...e, a: e.b, b: e.a, bulge: -e.bulge })).reverse();

export const withRole = (chain: readonly Edge[], role: Role): Edge[] => chain.map((e) => ({ ...e, role }));

/** Moves every point. `mirrors` says that the move turns left into right, which turns arcs around too. */
export const mapEdges = (chain: readonly Edge[], move: (p: Point) => Point, mirrors = false): Edge[] =>
  chain.map((e) => ({ ...e, a: move(e.a), b: move(e.b), bulge: mirrors ? -e.bulge : e.bulge }));

/** Points along the edges; arcs in steps of 5 degrees or less. The end of the last edge is not repeated. */
export function pointsOf(chain: readonly Edge[]): Point[] {
  return chain.flatMap((e) => {
    if (e.bulge === 0) return [e.a];
    const { c, r, start, sweep } = arcOf(e);
    const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 36)));
    return Array.from({ length: n }, (_, i): Point => {
      const t = start + (sweep * i) / n;
      return i === 0 ? e.a : [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
    });
  });
}

/** Exact area of a closed outline: the polygon plus or minus a circle segment for each arc. */
export function area(loop: readonly Edge[]): number {
  let sum = 0;
  for (const e of loop) {
    sum += (e.a[0] * e.b[1] - e.b[0] * e.a[1]) / 2;
    if (e.bulge !== 0) {
      const { r, sweep } = arcOf(e);
      sum += (r * r * (sweep - Math.sin(sweep))) / 2;
    }
  }
  return Math.abs(sum);
}

/** Points of each outline, kept: a picture asks for every pixel. */
const outlines = new WeakMap<readonly Edge[], Point[]>();
export function contains(loop: readonly Edge[], [x, z]: Point): boolean {
  let p = outlines.get(loop);
  if (!p) outlines.set(loop, (p = pointsOf(loop)));
  let inside = false;
  p.forEach(([x1, z1], i) => {
    const [x2, z2] = p[(i + 1) % p.length] as Point;
    if (z1 > z !== z2 > z && x < x1 + ((z - z1) / (z2 - z1)) * (x2 - x1)) inside = !inside;
  });
  return inside;
}

export interface Box {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export function boxOf(edges: readonly Edge[]): Box {
  const box = { x1: Infinity, z1: Infinity, x2: -Infinity, z2: -Infinity };
  for (const [x, z] of [...pointsOf(edges), ...edges.map((e) => e.b)]) {
    box.x1 = Math.min(box.x1, x);
    box.x2 = Math.max(box.x2, x);
    box.z1 = Math.min(box.z1, z);
    box.z2 = Math.max(box.z2, z);
  }
  return box;
}

/** Closed outline between two open chains that run the same way. */
export const closeBetween = (one: readonly Edge[], two: readonly Edge[]): Edge[] => {
  const [a, b] = [one[0] as Edge, one.at(-1) as Edge];
  const [c, d] = [two[0] as Edge, two.at(-1) as Edge];
  return [...one, line(b.b, d.b, 'side'), ...reversed(two), line(c.a, a.a, 'side')].filter(hasLength);
};

/** Does each edge start where the one before it ends, and the first where the last ends? */
export const isClosed = (loop: readonly Edge[]) =>
  loop.length > 1 && loop.every((e, i) => distance(e.a, (loop.at(i - 1) as Edge).b) < 1e-8);

/** Does the outline cross itself? Touching is allowed: the two sides of a closed root gap touch. */
export function crossesItself(loop: readonly Edge[]): boolean {
  const p = pointsOf(loop);
  const s = p
    .map((a, i) => {
      const b = p[(i + 1) % p.length] as Point;
      return { a, b, lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]) };
    })
    .sort((m, n) => m.lo - n.lo);
  const side = (a: Point, b: Point, c: Point) => {
    const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const size = distance(a, b) * Math.max(distance(a, c), distance(b, c));
    return Math.abs(v) < 1e-7 * size ? 0 : Math.sign(v);
  };
  for (let i = 0; i < s.length; i++) {
    const m = s[i] as (typeof s)[number];
    for (let j = i + 1; j < s.length; j++) {
      const n = s[j] as (typeof s)[number];
      if (n.lo > m.hi) break;
      if (side(m.a, m.b, n.a) * side(m.a, m.b, n.b) < 0 && side(n.a, n.b, m.a) * side(n.a, n.b, m.b) < 0)
        return true;
    }
  }
  return false;
}
