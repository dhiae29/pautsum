import { z } from 'zod';
import { CHOICES, LIMITS, type ChoiceField, type Field } from './fields.ts';
import { arcOf, distance, hits, pointsOf, type Edge, type Point } from './geometry.ts';
import type { Part, Weld } from './partTypes.ts';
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
  /** Root mean square height of the face. 0: smooth. */
  roughness: number('flaw.roughness'),
});
export type Flaw = z.infer<typeof flawSchema>;
export type FlawKind = Flaw['kind'];
export const MOST_FLAWS = 12;

const PLACE = ['flaw.x', 'flaw.z'] as const;
const ALONG = ['flaw.y', 'flaw.length'] as const;
/** The fields of each kind, in the order of the screen. */
export const FLAW_FIELDS: Record<FlawKind, (Field | ChoiceField)[]> = {
  toe: ['flaw.face', 'flaw.side', 'flaw.height', 'flaw.angle', ...ALONG, 'flaw.roughness'],
  rootCrack: ['flaw.side', 'flaw.height', 'flaw.angle', ...ALONG, 'flaw.roughness'],
  crater: ['flaw.x', 'flaw.height', 'flaw.angle', ...ALONG, 'flaw.roughness'],
  transverse: [...PLACE, 'flaw.width', 'flaw.height', 'flaw.y'],
  branched: ['flaw.face', 'flaw.x', 'flaw.height', 'flaw.width', 'flaw.angle', ...ALONG, 'flaw.roughness'],
  undercut: ['flaw.face', 'flaw.side', 'flaw.width', 'flaw.height', ...ALONG],
  concavity: ['flaw.face', 'flaw.x', 'flaw.width', 'flaw.height', ...ALONG],
  overlap: ['flaw.side', 'flaw.width', ...ALONG],
  poreLine: [...PLACE, 'flaw.diameter', 'flaw.count', ...ALONG],
  wormhole: [...PLACE, 'flaw.diameter', 'flaw.height', 'flaw.angle', 'flaw.y'],
  corrosion: ['flaw.face', 'flaw.x', 'flaw.width', 'flaw.height', ...ALONG],
  lamination: [...PLACE, 'flaw.width', 'flaw.angle', ...ALONG, 'flaw.roughness'],
  hic: [...PLACE, 'flaw.width', 'flaw.height', 'flaw.count', ...ALONG, 'flaw.roughness'],
  hole: [...PLACE, 'flaw.diameter', ...ALONG],
  disc: [...PLACE, 'flaw.diameter', 'flaw.angle', 'flaw.y'],
  notch: ['flaw.face', 'flaw.x', 'flaw.height', 'flaw.angle', ...ALONG],
  crack: [...PLACE, 'flaw.height', 'flaw.angle', ...ALONG, 'flaw.roughness'],
  fusion: ['flaw.side', 'flaw.z', 'flaw.height', ...ALONG, 'flaw.roughness'],
  penetration: ['flaw.z', 'flaw.height', ...ALONG, 'flaw.roughness'],
  porosity: [...PLACE, 'flaw.diameter', 'flaw.count', 'flaw.width', 'flaw.height', ...ALONG],
  slag: [...PLACE, 'flaw.width', 'flaw.height', ...ALONG],
};

/**
 * Kinds whose echo is that of a simplified shape: flat faces, balls or a rounded body in a part that is otherwise
 * unchanged. The others have a reflector of their own in the signal model (PHYSICS.md 6).
 */
export const SIMPLE_FLAWS: readonly FlawKind[] = [
  'crater',
  'transverse',
  'branched',
  'undercut',
  'concavity',
  'overlap',
  'porosity',
  'poreLine',
  'wormhole',
  'slag',
  'corrosion',
  'hic',
];

const mm = (v: number) => v / 1000;
/** A new flaw in a place where it makes sense. The sizes are first values to change. */
export function newFlaw(project: { part: Part; weld: Weld | null }, kind: FlawKind, name: string): Flaw {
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
    roughness: 0,
  };
  const rusty: Partial<Flaw> = { x: mm(40), width: mm(20), height: mm(4), length: mm(30) };
  const own: Partial<Record<FlawKind, Partial<Flaw>>> = {
    hole: { length: mm(40) },
    disc: { angle: 0 },
    notch: { height: mm(2), length: mm(20) },
    penetration: { z: thick - Math.max(mm(1), weld.rootFace / 2), height: Math.max(mm(1), weld.rootFace) },
    porosity: { diameter: mm(1), width: mm(6), height: mm(4) },
    slag: { height: mm(2) },
    toe: { face: 'top' },
    crater: { face: 'top', length: mm(5), height: mm(2) },
    transverse: { width: mm(8) },
    branched: { x: mm(30), height: mm(5), width: mm(4), length: mm(20) },
    undercut: { face: 'top', width: mm(2), height: mm(1), length: mm(20) },
    concavity: { width: mm(5), height: mm(1), length: mm(30) },
    overlap: { width: mm(3), length: mm(20) },
    poreLine: { diameter: mm(1), count: 10, length: mm(30) },
    wormhole: { diameter: mm(2), height: mm(6), angle: 60 },
    corrosion: rusty,
    lamination: { ...rusty, angle: 0 },
    hic: { ...rusty, count: 4 },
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
  | { kind: 'body'; points: Point[] }
  /** Several rows of flat faces. An end where one row goes on in another has no tip either. */
  | { kind: 'tree'; rows: { points: Point[]; openStart: boolean; openEnd: boolean }[] }
  /** A crack in the plane of the drawing, seen flat on. */
  | { kind: 'sheet'; points: Point[] };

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

const inMetal = (s: Section, [x, z]: Point) =>
  // A point on the line between weld and plate belongs to neither, so its neighbours are asked.
  [-1, 1].some((k) => metalAt(s, [x + k * 1e-7, z + k * 1.3e-7]) !== null);

/** Where the surface of the part is at x, from above or from below. A cap or a root bead counts as the surface. */
const surfaceAt = (section: Section, x: number, top: boolean): Point | null =>
  hits([x, top ? -100 : 100], [0, top ? 1 : -1], freeEdges(section))[0]?.point ?? null;

/** A crack that starts at a surface and runs in, at an angle to that surface. */
function crackFrom(section: Section, start: Point, top: boolean, angle: number, l: number): FlawShape | null {
  const at = (s: number): Point => [
    start[0] + Math.cos(angle * DEG) * s,
    start[1] + (top ? 1 : -1) * Math.sin(angle * DEG) * s,
  ];
  if (!inMetal(section, at(l / 2))) return null;
  // Cut off where it comes out again.
  const dir: Point = [at(l)[0] - start[0], at(l)[1] - start[1]];
  const out = hits(start, dir, freeEdges(section)).find((h) => h.s > 1e-4 && h.s <= 1);
  const end = out?.point ?? at(l);
  return { kind: 'faces', points: [start, end], openStart: true, openEnd: !!out || !inMetal(section, end) };
}

/** The toe of the cap or of the root on one side of the weld. null: this weld has none there. */
function toeOf(section: Section, top: boolean, side: Flaw['side']): Point | null {
  const ends = (role: Edge['role']) =>
    section.welds.flat().flatMap((e) => (e.role === role ? [e.a, e.b] : []));
  const beads = ends(top ? 'cap' : 'root');
  // Without a root bead the root is the end of the unwelded face, or else the lowest place of the fusion face.
  const free = beads.length || top ? beads : ends('face');
  const all = free.length ? free : top ? [] : ends('fusion');
  const deep = Math.max(...all.map((p) => p[1]));
  const own = free.length ? free : all.filter((p) => p[1] > deep - 1e-6);
  return own.reduce<Point | null>(
    (best, p) => (!best || (side === 'before' ? p[0] < best[0] : p[0] > best[0]) ? p : best),
    null,
  );
}

/** A shallow hollow in a surface between x - width / 2 and x + width / 2, deepest in the middle. */
function hollow(section: Section, { face, x, width, height }: Flaw): FlawShape | null {
  const top = face === 'top';
  const points: Point[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 5 - 1;
    const s = surfaceAt(section, x + (u * width) / 2, top);
    if (!s) return null;
    points.push([s[0], s[1] + (top ? 1 : -1) * height * (1 - u * u)]);
  }
  return points.slice(1, -1).every((p) => inMetal(section, p))
    ? { kind: 'faces', points, openStart: true, openEnd: true }
    : null;
}

/** The fusion face of one side as a chain of points, from top to bottom. */
function fusionChain(section: Section, side: Flaw['side']): Point[][] {
  const chainOf = (edges: Edge[]) => [...pointsOf(edges), (edges.at(-1) as Edge).b];
  if (side === 'butterBefore' || side === 'butterAfter')
    return section.butter ? [chainOf(section.butter[side === 'butterBefore' ? 0 : 1])] : [];
  if (side === 'repairBefore' || side === 'repairAfter') {
    const ground = section.repair?.filter((e) => e.role === 'fusion');
    if (!ground) return [];
    // The groove runs from its right edge over its deepest point to its left one.
    const all = chainOf(ground);
    const middle = all.reduce((m, p, i) => (p[1] > (all[m] as Point)[1] ? i : m), 0);
    return [side === 'repairAfter' ? all.slice(0, middle + 1) : all.slice(middle).reverse()];
  }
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
      // From the surface inwards.
      const top = flaw.face === 'top';
      const start = surfaceAt(section, x, top);
      return start && crackFrom(section, start, top, angle, height);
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
    case 'crater': {
      const start = surfaceAt(section, x, true);
      return start && crackFrom(section, start, true, angle, height);
    }
    case 'toe':
    case 'rootCrack': {
      const top = kind === 'toe' && flaw.face === 'top';
      const start = toeOf(section, top, flaw.side);
      return start && crackFrom(section, start, top, angle, height);
    }
    case 'transverse':
      return metalAt(section, at)
        ? {
            kind: 'sheet',
            points: [
              [x - width / 2, z - height / 2],
              [x + width / 2, z - height / 2],
              [x + width / 2, z + height / 2],
              [x - width / 2, z + height / 2],
            ],
          }
        : null;
    case 'branched': {
      // A trunk to half its height, and from there two branches that end `width` apart.
      const top = flaw.face === 'top';
      const start = surfaceAt(section, x, top);
      const trunk = start && crackFrom(section, start, top, angle, height / 2);
      if (trunk?.kind !== 'faces') return null;
      const [foot, fork] = trunk.points as [Point, Point];
      const whole: Point = [2 * fork[0] - foot[0], 2 * fork[1] - foot[1]];
      const way = top ? 1 : -1;
      const rows = [-1, 1].flatMap((k) => {
        const end: Point = [whole[0] - (k * way * s * width) / 2, whole[1] + (k * c * width) / 2];
        return inMetal(section, end) ? [{ points: [fork, end], openStart: true, openEnd: false }] : [];
      });
      return { kind: 'tree', rows: [{ ...trunk, openEnd: rows.length > 0 }, ...rows] };
    }
    case 'undercut': {
      const top = flaw.face === 'top';
      const toe = toeOf(section, top, flaw.side);
      if (!toe) return null;
      const way = flaw.side === 'before' ? -1 : 1;
      const out = surfaceAt(section, toe[0] + way * width, top);
      const deep: Point = [toe[0] + (way * width) / 2, toe[1] + (top ? 1 : -1) * height];
      return out && inMetal(section, deep)
        ? { kind: 'faces', points: [toe, deep, out], openStart: true, openEnd: true }
        : null;
    }
    case 'concavity':
    case 'corrosion':
      return hollow(section, flaw);
    case 'overlap': {
      // Weld metal that lies on the plate beside the groove and is not joined to it: it starts at the toe.
      const toe = toeOf(section, true, flaw.side);
      if (!toe) return null;
      const end: Point = [toe[0] + (flaw.side === 'before' ? 1 : -1) * width, toe[1]];
      return inMetal(section, [(toe[0] + end[0]) / 2, toe[1]]) && inMetal(section, end)
        ? { kind: 'faces', points: [toe, end], openStart: true, openEnd: false }
        : null;
    }
    case 'lamination':
      return crack(section, ...line(at, width));
    case 'hic': {
      // Flat cracks beside each other, each a step deeper than the one before.
      const n = flaw.count;
      const rows = Array.from({ length: n }, (_, i) => {
        const l = z + (n > 1 ? (i / (n - 1) - 0.5) * height : 0);
        return crack(section, [x + (i / n - 0.5) * width, l], [x + ((i + 1) / n - 0.5) * width, l]);
      }).flatMap((r) => (r?.kind === 'faces' ? [r] : []));
      return rows.length ? { kind: 'tree', rows } : null;
    }
    case 'poreLine': {
      const n = flaw.count;
      const pores = Array.from({ length: n }, (_, i) => ({
        at,
        y: n > 1 ? (i / (n - 1) - 0.5) * flaw.length : 0,
      }));
      return metalAt(section, at) ? { kind: 'pores', pores, radius: diameter / 2 } : null;
    }
    case 'wormhole': {
      // A straight tube with round ends, `height` long in all.
      const r = diameter / 2;
      const [a, b] = line(at, Math.max(0, height - diameter));
      const round = (p: Point, from: number) =>
        Array.from({ length: 7 }, (_, i): Point => {
          const t = from + (i * Math.PI) / 6;
          return [p[0] + r * Math.cos(t), p[1] + r * Math.sin(t)];
        });
      const points = [...round(b, (angle - 90) * DEG), ...round(a, (angle + 90) * DEG)];
      return points.every((p) => inMetal(section, p)) ? { kind: 'body', points } : null;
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
export const flawSize = ({ kind, height, width, diameter, count }: Flaw): number => {
  if (['hole', 'disc', 'porosity', 'poreLine', 'wormhole'].includes(kind)) return diameter;
  if (['slag', 'undercut', 'concavity', 'corrosion', 'transverse'].includes(kind))
    return Math.min(height, width);
  if (kind === 'lamination' || kind === 'overlap') return width;
  if (kind === 'hic') return width / count;
  return kind === 'branched' ? height / 2 : height;
};

/** Half the length along the weld. A tube is as long that way as it is thick. */
export const halfLength = ({ kind, length, diameter }: Flaw) => (kind === 'wormhole' ? diameter : length) / 2;
