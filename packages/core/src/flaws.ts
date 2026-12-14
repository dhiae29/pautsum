import { z } from 'zod';
import { CHOICES, LIMITS, type ChoiceField, type Field } from './fields.ts';
import { arcOf, distance, hits, pointsOf, type Edge, type Point } from './geometry.ts';
import type { Project } from './project.ts';
import { metalAt, type Section } from './section.ts';

const number = (field: Field) => {
  const [min, max] = LIMITS[field];
  return z.number().min(min).max(max);
};

/** A reflector in the part. Every flaw holds every number; each kind uses its own. */
export const flawSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(CHOICES['flaw.kind']),
  /** Notch: the surface it starts from. Lack of fusion: the face it lies on. */
  face: z.enum(CHOICES['flaw.face']),
  side: z.enum(CHOICES['flaw.side']),
  /** Middle of the flaw in the drawing. A notch uses only x, a lack of fusion only z. */
  x: number('flaw.x'),
  z: number('flaw.z'),
  /** Middle of the flaw along the weld, and its length that way. */
  y: number('flaw.y'),
  length: number('flaw.length'),
  height: number('flaw.height'),
  width: number('flaw.width'),
  /** To the surface: 90 stands upright, 0 lies flat. */
  angle: number('flaw.angle'),
  diameter: number('flaw.diameter'),
  count: number('flaw.count').int(),
});
export type Flaw = z.infer<typeof flawSchema>;
export type FlawKind = Flaw['kind'];
export const MOST_FLAWS = 12;

const PLACE = ['flaw.x', 'flaw.z'] as const;
const ALONG = ['flaw.y', 'flaw.length'] as const;
/** The fields of each kind, in the order of the screen. */
export const FLAW_FIELDS: Record<FlawKind, (Field | ChoiceField)[]> = {
  hole: [...PLACE, 'flaw.diameter', ...ALONG],
  disc: [...PLACE, 'flaw.diameter', 'flaw.angle', 'flaw.y'],
  notch: ['flaw.face', 'flaw.x', 'flaw.height', 'flaw.angle', ...ALONG],
  crack: [...PLACE, 'flaw.height', 'flaw.angle', ...ALONG],
  fusion: ['flaw.side', 'flaw.z', 'flaw.height', ...ALONG],
  penetration: ['flaw.z', 'flaw.height', ...ALONG],
  porosity: [...PLACE, 'flaw.diameter', 'flaw.count', 'flaw.width', 'flaw.height', ...ALONG],
  slag: [...PLACE, 'flaw.width', 'flaw.height', ...ALONG],
};

const mm = (v: number) => v / 1000;
/** A new flaw in a place where it makes sense. The sizes are first values to change. */
export function newFlaw(project: Project, kind: FlawKind, name: string): Flaw {
  const part = { ...project.part } as { thickness?: number };
  const thick = part.thickness ?? mm(20);
  const weld = { rootFace: mm(2), ...project.weld };
  const base: Flaw = {
    name,
    kind,
    face: 'bottom',
    side: 'before',
    x: 0,
    z: thick / 2,
    y: 0,
    length: mm(10),
    height: mm(3),
    width: mm(3),
    angle: 90,
    diameter: mm(3),
    count: 12,
  };
  const own: Partial<Record<FlawKind, Partial<Flaw>>> = {
    hole: { length: mm(40) },
    disc: { angle: 0 },
    notch: { height: mm(2), length: mm(20) },
    penetration: { z: thick - Math.max(mm(1), weld.rootFace / 2), height: Math.max(mm(1), weld.rootFace) },
    porosity: { diameter: mm(1), width: mm(6), height: mm(4) },
    slag: { height: mm(2) },
  };
  return { ...base, ...own[kind] };
}

/** The shape of a flaw in the drawing. */
export type FlawShape =
  /** Flat faces in a row. open: does an end come out at a surface? Such an end has no tip. */
  | { kind: 'faces'; points: Point[]; openStart: boolean; openEnd: boolean }
  | { kind: 'disc'; a: Point; b: Point }
  | { kind: 'circle'; at: Point; radius: number }
  /** Pores with their place along the weld from the middle of the cluster. */
  | { kind: 'pores'; pores: { at: Point; y: number }[]; radius: number }
  /** A closed outline. */
  | { kind: 'body'; points: Point[] };

const DEG = Math.PI / 180;

/** Small generator with a fixed start: the same cluster always looks the same. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const freeEdges = (s: Section) => [...s.solids.flat(), ...s.welds.flat()].filter((e) => e.role !== 'fusion');

/** Distance from a point to an edge. */
function gapTo(e: Edge, p: Point): number {
  if (e.bulge !== 0) {
    const { c, r } = arcOf(e);
    const ends = Math.min(distance(p, e.a), distance(p, e.b));
    const t = pointsOf([e]).reduce((best, q) => Math.min(best, distance(p, q)), ends);
    return t < r * 0.1 ? Math.min(t, Math.abs(distance(p, c) - r)) : t;
  }
  const [dx, dz] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
  const t = ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dz) / (dx * dx + dz * dz || 1);
  const k = Math.max(0, Math.min(1, t));
  return distance(p, [e.a[0] + k * dx, e.a[1] + k * dz]);
}

/** A tip nearer than this to a surface has come out. */
const OPEN = mm(0.05);

/** A straight crack, cut off where it leaves the metal. null: none of it lies in metal. */
function crack(section: Section, a: Point, b: Point): FlawShape | null {
  const free = freeEdges(section);
  const dir: Point = [b[0] - a[0], b[1] - a[1]];
  const middle: Point = [a[0] + dir[0] / 2, a[1] + dir[1] / 2];
  if (!metalAt(section, middle)) return null;
  const end = (way: 1 | -1): { p: Point; open: boolean } => {
    const d: Point = [(way * dir[0]) / 2, (way * dir[1]) / 2];
    const hit = hits(middle, d, free).find((h) => h.s > 1e-9);
    if (hit && hit.s <= 1 + 1e-9) return { p: hit.point, open: true };
    const p: Point = [middle[0] + d[0], middle[1] + d[1]];
    return { p, open: free.some((e) => gapTo(e, p) < OPEN) };
  };
  const [one, two] = [end(-1), end(1)];
  return { kind: 'faces', points: [one.p, two.p], openStart: one.open, openEnd: two.open };
}

/** The fusion face of one side as a chain of points, from top to bottom. */
function fusionChain(section: Section, side: Flaw['side']): Point[][] {
  const chains: Point[][] = [];
  for (const loop of section.welds) {
    const xs = loop.map((e) => (e.a[0] + e.b[0]) / 2);
    const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
    const mine = (e: Edge) => e.role === 'fusion' && (e.a[0] + e.b[0]) / 2 <= middle === (side === 'before');
    // Start at an edge that is not ours, so that a chain is never cut in two.
    const from = loop.findIndex((e) => !mine(e));
    const turned = from < 0 ? loop : [...loop.slice(from), ...loop.slice(0, from)];
    let now: Edge[] = [];
    const close = () => {
      if (now.length) chains.push([...pointsOf(now), (now.at(-1) as Edge).b]);
      now = [];
    };
    for (const e of turned) {
      if (mine(e)) now.push(e);
      else close();
    }
    close();
  }
  return chains;
}

/** A piece of a chain, `height` long, around the place where it passes the depth z. */
function pieceOf(chain: Point[], z: number, height: number): { points: Point[]; miss: number } {
  let at = 0;
  let best = { s: 0, miss: Infinity };
  const marks = [0];
  for (let i = 0; i + 1 < chain.length; i++) {
    const [a, b] = [chain[i] as Point, chain[i + 1] as Point];
    const l = distance(a, b);
    const t = b[1] === a[1] ? 0.5 : Math.max(0, Math.min(1, (z - a[1]) / (b[1] - a[1])));
    const miss = Math.abs(a[1] + t * (b[1] - a[1]) - z);
    if (miss < best.miss - 1e-12) best = { s: at + t * l, miss };
    marks.push((at += l));
  }
  const point = (s: number): Point => {
    let i = marks.findIndex((m) => m >= s) - 1;
    if (i < 0) i = s <= 0 ? 0 : marks.length - 2;
    const [a, b] = [chain[i] as Point, chain[i + 1] as Point];
    const t = (s - (marks[i] as number)) / ((marks[i + 1] as number) - (marks[i] as number));
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  };
  const from = Math.max(0, best.s - height / 2);
  const to = Math.min(at, best.s + height / 2);
  const inner = chain.filter(
    (_, i) => (marks[i] as number) > from + 1e-9 && (marks[i] as number) < to - 1e-9,
  );
  return { points: [point(from), ...inner, point(to)], miss: best.miss };
}

/** Works out where a flaw lies. null: it does not lie in the metal. */
export function flawShape(section: Section, flaw: Flaw): FlawShape | null {
  const { kind, x, z, height, width, angle, diameter } = flaw;
  const [c, s] = [Math.cos(angle * DEG), Math.sin(angle * DEG)];
  const line = (at: Point, l: number) =>
    [
      [at[0] - (c * l) / 2, at[1] - (s * l) / 2],
      [at[0] + (c * l) / 2, at[1] + (s * l) / 2],
    ] as [Point, Point];
  const at: Point = [x, z];
  switch (kind) {
    case 'crack':
      return crack(section, ...line(at, height));
    case 'penetration':
      return crack(section, [0, z - height / 2], [0, z + height / 2]);
    case 'notch': {
      // From the surface inwards. Found from outside, so that a cap or a root bead counts as the surface.
      const top = flaw.face === 'top';
      const far = top ? -100 : 100;
      const hit = hits([x, far], [0, top ? 1 : -1], freeEdges(section))[0];
      if (!hit) return null;
      const start = hit.point;
      const end: Point = [start[0] + c * height, start[1] + (top ? 1 : -1) * s * height];
      if (!metalAt(section, [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2])) return null;
      const through = !metalAt(section, end);
      return { kind: 'faces', points: [start, end], openStart: true, openEnd: through };
    }
    case 'fusion': {
      const found = fusionChain(section, flaw.side)
        .map((chain) => pieceOf(chain, z, height))
        .sort((a, b) => a.miss - b.miss)[0];
      if (!found || found.miss > mm(0.5)) return null;
      const free = freeEdges(section);
      const open = (p: Point) => free.some((e) => gapTo(e, p) < OPEN);
      const { points } = found;
      return {
        kind: 'faces',
        points,
        openStart: open(points[0] as Point),
        openEnd: open(points.at(-1) as Point),
      };
    }
    case 'disc': {
      if (!metalAt(section, at)) return null;
      const [a, b] = line(at, diameter);
      return { kind: 'disc', a, b };
    }
    case 'hole':
      return metalAt(section, at) ? { kind: 'circle', at, radius: diameter / 2 } : null;
    case 'porosity': {
      const random = seeded(7);
      const pores = Array.from({ length: flaw.count }, () => ({
        at: [x + (random() - 0.5) * width, z + (random() - 0.5) * height] as Point,
        y: (random() - 0.5) * flaw.length,
      })).filter((p) => metalAt(section, p.at));
      return pores.length ? { kind: 'pores', pores, radius: diameter / 2 } : null;
    }
    case 'slag': {
      if (!metalAt(section, at)) return null;
      const random = seeded(11);
      const n = 14;
      const points = Array.from({ length: n }, (_, i): Point => {
        const t = (2 * Math.PI * i) / n;
        const r = 0.82 + 0.18 * random();
        return [x + (Math.cos(t) * r * width) / 2, z + (Math.sin(t) * r * height) / 2];
      });
      return { kind: 'body', points };
    }
  }
}

/** The smallest size of a flaw that the sound sees, for the note "too small for this model". */
export const flawSize = ({ kind, height, width, diameter }: Flaw): number =>
  kind === 'hole' || kind === 'disc' || kind === 'porosity'
    ? diameter
    : kind === 'slag'
      ? Math.min(height, width)
      : height;
