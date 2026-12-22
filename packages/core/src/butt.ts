import {
  closeBetween,
  after,
  arcEdge,
  before,
  hasLength,
  hits,
  line,
  lines,
  mapEdges,
  reversed,
  withRole,
  type Edge,
  type Hit,
  type Point,
  type Role,
} from './geometry.ts';
import type { WeldKind } from './parts.ts';
import { Impossible, type Dimension, type Section } from './section.ts';

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Values a butt weld can have. Those a preparation does not use are 0. */
interface ButtWeld {
  kind: WeldKind;
  bevel: number;
  bevelBack: number;
  rootGap: number;
  rootFace: number;
  grooveDepth: number;
  radius: number;
  capShape: string;
  capHeight: number;
  rootHeight: number;
  hiLo: number;
  haz: number;
}

/** One side of the joint, drawn to the right of the weld centre: its two surfaces, from the centre outwards. */
interface Side {
  top: Edge[];
  bottom: Edge[];
}

/** A fusion face: fixed edges in the middle, and two open ends that run on until they meet a surface. */
interface Face {
  up: { p: Point; d: Point };
  mid: Edge[];
  down: { p: Point; d: Point };
}

const UP: Point = [0, -1];
const DOWN: Point = [0, 1];

/**
 * Bevel with or without a radius at its foot. The foot is at [h, z]; the face leaves it upwards at `bevel` from the
 * vertical. The radius starts flat at the foot and ends where it touches the bevel.
 */
function slope(h: number, z: number, bevel: number, radius: number): { p: Point; d: Point; arc: Edge[] } {
  const b = rad(bevel);
  const d: Point = [Math.sin(b), -Math.cos(b)];
  if (radius === 0) return { p: [h, z], d, arc: [] };
  const arc = arcEdge([h, z - radius], radius, b, Math.PI / 2, 'fusion');
  return { p: arc.a, d, arc: [{ ...arc, b: [h, z] }] };
}

const flip = ([h, z]: Point, about: number): Point => [h, 2 * about - z];

/** The face of one side at distance h from the weld centre, for a wall of thickness t. */
function faceOf(w: ButtWeld, t: number, h: number, bevelled: boolean): Face {
  const middle: Point = [h, t / 2];
  if (!bevelled || w.kind === 'square')
    return { up: { p: middle, d: UP }, mid: [], down: { p: middle, d: DOWN } };
  const double = w.kind.startsWith('double') || w.kind === 'k';
  const top = double ? w.grooveDepth : t - w.rootFace;
  if (top < 0) throw new Impossible('rootFaceTooThick', 'weld.rootFace');
  const a = slope(h, top, w.bevel, w.radius);
  if (a.p[1] < 0) throw new Impossible('radiusTooLarge', 'weld.radius');
  if (!double) return { up: a, mid: a.arc, down: { p: [h, top], d: DOWN } };
  const back = top + w.rootFace;
  if (back > t) throw new Impossible('grooveTooDeep', 'weld.grooveDepth');
  // The lower groove is the upper one turned over about the top of the root face.
  const b = slope(h, back, w.kind === 'double-v' || w.kind === 'k' ? w.bevelBack : w.bevel, w.radius);
  const p = flip(b.p, back);
  if (p[1] > t) throw new Impossible('radiusTooLarge', 'weld.radius');
  return {
    up: a,
    mid: [
      ...a.arc,
      ...lines('fusion', [h, top], [h, back]),
      ...reversed(mapEdges(b.arc, (q) => flip(q, back), true)),
    ],
    down: { p, d: [b.d[0], -b.d[1]] },
  };
}

interface Joined {
  face: Edge[];
  top: Hit;
  bottom: Hit;
}

/** Runs the open ends of a face on to the two surfaces. The result goes from the top to the bottom. */
function join(face: Face, side: Side): Joined {
  const top = hits(face.up.p, face.up.d, side.top)[0];
  const bottom = hits(face.down.p, face.down.d, side.bottom)[0];
  if (!top || !bottom) throw new Impossible('partTooNarrow', 'part.width');
  return {
    face: [
      line(top.point, face.up.p, 'fusion'),
      ...face.mid,
      line(face.down.p, bottom.point, 'fusion'),
    ].filter(hasLength),
    top,
    bottom,
  };
}

/** Where a surface has the distance h from the weld centre. */
function at(chain: Edge[], h: number): Hit {
  const hit = hits([h, -1e3], DOWN, chain)[0];
  if (!hit) throw new Impossible('partTooNarrow', 'part.width');
  return hit;
}

/** An arc from a to b that stands `height` proud of the middle of its chord, on the right when you walk a to b. */
const bead = (a: Point, b: Point, height: number, role: Role): Edge => ({
  a,
  b,
  role,
  // Ground flush is a straight line, not an arc with an endless radius.
  bulge: Math.abs(height) < 1e-9 ? 0 : (2 * height) / Math.hypot(b[0] - a[0], b[1] - a[1]),
});

/** A square cap: straight sides up from the toes a and b, and a flat top at depth z (negative z is above the plate). */
const squareCap = (a: Point, b: Point, z: number): Edge[] => {
  const [up, over]: [Point, Point] = [
    [a[0], z],
    [b[0], z],
  ];
  return [line(a, up, 'cap'), line(up, over, 'cap'), line(over, b, 'cap')];
};

const flatSide = (half: number, t: number): Side => ({
  top: lines('scan', [0, 0], [half, 0]),
  bottom: lines('back', [0, t], [half, t]),
});

type Values = Record<string, number | string>;

function sidesOf(part: Values & { kind: string }): { left: Side; right: Side; wall: number } {
  const n = (key: string) => part[key] as number;
  const t = n('thickness');
  const half = n('width') / 2;
  if ('od' in part && 2 * t >= n('od')) throw new Impossible('wallTooThick', 'part.thickness');

  if (part.kind === 'pipe-long') {
    // Section across the pipe, outside up, with the weld at the top.
    const outer = n('od') / 2;
    const c: Point = [0, outer];
    const up = -Math.PI / 2;
    const end = up + Math.min(half / outer, 0.95 * Math.PI);
    const side: Side = {
      top: [arcEdge(c, outer, up, end, 'scan')],
      bottom: [arcEdge(c, outer - t, up, end, 'back')],
    };
    return { left: side, right: side, wall: t };
  }

  if (part.kind === 'counterbore') {
    const depth = n('counterDepth');
    const wall = t - depth;
    const end = n('counterLength') + depth / Math.tan(rad(n('counterAngle')));
    if (wall <= 0) throw new Impossible('counterTooDeep', 'part.counterDepth');
    if (end >= half) throw new Impossible('partTooNarrow', 'part.width');
    const side: Side = {
      top: lines('scan', [0, 0], [half, 0]),
      bottom: lines('back', [0, wall], [n('counterLength'), wall], [end, t], [half, t]),
    };
    return { left: side, right: side, wall };
  }

  if (part.kind === 'taper') {
    const more = n('thickness2') - t;
    const start = n('taperStart');
    const end = start + Math.abs(more) / Math.tan(rad(n('taperAngle')));
    if (end >= half) throw new Impossible('partTooNarrow', 'part.width');
    const right: Side =
      part.taperOn === 'back'
        ? {
            top: lines('scan', [0, 0], [half, 0]),
            bottom: lines('back', [0, t], [start, t], [end, t + more], [half, t + more]),
          }
        : {
            top: lines('scan', [0, 0], [start, 0], [end, -more], [half, -more]),
            bottom: lines('back', [0, t], [half, t]),
          };
    return { left: flatSide(half, t), right, wall: t };
  }

  return { left: flatSide(half, t), right: flatSide(half, t), wall: t };
}

const ends = (chain: Edge[]) => (chain.at(-1) as Edge).b;

/** Two pieces of metal and the weld between them. */
export function buttSection(part: Values & { kind: string }, weld: Values & { kind: WeldKind }): Section {
  const w: ButtWeld = {
    ...{ bevel: 0, bevelBack: 0, rootGap: 0, rootFace: 0, grooveDepth: 0, radius: 0 },
    ...{ capShape: 'round', capHeight: 0, rootHeight: 0, hiLo: 0, haz: 0 },
    ...weld,
  };
  // Ground flush (no height) is a straight line in either shape.
  const square = w.capShape === 'square' && w.capHeight > 1e-9;
  const { left, right, wall } = sidesOf(part);
  if (w.hiLo >= wall) throw new Impossible('hiLoTooLarge', 'weld.hiLo');
  const gap = w.rootGap / 2;
  // With one prepared side, that is the left one, where the drawing has its angle.
  const oneSided = ['single-bevel', 'k', 'single-j', 'double-j'].includes(w.kind);
  const L = join(faceOf(w, wall, gap, true), left);
  const R = join(faceOf(w, wall, gap, !oneSided), right);

  // A bead is at most a half circle, so a high bead on a narrow gap spreads over the plate, as a real one does.
  const spread = (a: number, b: number, height: number) => Math.max(0, (2 * height - a - b) / 2);
  const capOver = square ? 0 : spread(L.top.point[0], R.top.point[0], w.capHeight);
  const rootOver = spread(L.bottom.point[0], R.bottom.point[0], w.rootHeight);

  const toLeft = (chain: Edge[]) => mapEdges(chain, ([h, z]) => [-h, z], true);
  const toRight = (chain: Edge[]) => mapEdges(chain, ([h, z]) => [h, z + w.hiLo]);

  const build = (side: Side, j: Joined) => {
    const topToe = capOver > 0 ? at(side.top, j.top.point[0] + capOver) : j.top;
    const rootToe = rootOver > 0 ? at(side.bottom, j.bottom.point[0] + rootOver) : j.bottom;
    // Strips of plate surface under a spread bead.
    const topStrip =
      capOver > 0 ? withRole(before(after(side.top, j.top), shift(side.top, j.top, topToe)), 'fusion') : [];
    const rootStrip =
      rootOver > 0
        ? withRole(before(after(side.bottom, j.bottom), shift(side.bottom, j.bottom, rootToe)), 'fusion')
        : [];
    const top = after(side.top, topToe);
    const bottom = after(side.bottom, rootToe);
    return {
      // Round the plate: out along the top, down the cut end, back along the bottom, up the face.
      solid: [
        ...topStrip,
        ...top,
        line(ends(side.top), ends(side.bottom), 'side' as const),
        ...reversed(bottom),
        ...reversed(rootStrip),
        ...reversed(j.face),
      ],
      // From the toe at the cap to the toe at the root, along the metal.
      edge: [...reversed(topStrip), ...j.face, ...rootStrip],
      topToe: topToe.point,
      rootToe: rootToe.point,
    };
  };
  const l = build(left, L);
  const r = build(right, R);

  const a: Point = [-l.topToe[0], l.topToe[1]];
  const b: Point = [r.topToe[0], r.topToe[1] + w.hiLo];
  const c: Point = [r.rootToe[0], r.rootToe[1] + w.hiLo];
  const d: Point = [-l.rootToe[0], l.rootToe[1]];
  // Heights are measured from the surface at the weld centre, which is not the chord on a curved wall.
  const capUp = (a[1] + b[1]) / 2 - w.hiLo / 2 + w.capHeight;
  const rootDown = wall + w.rootHeight - ((c[1] + d[1]) / 2 - w.hiLo / 2);
  // The flat top is level with the surface at the weld centre, plus the cap height. It never ends below a toe: on a
  // sloping or curved surface a toe can be higher than that level, and the cap would cut into the plate there.
  const cap = square
    ? squareCap(a, b, Math.min(w.hiLo / 2 - w.capHeight, a[1], b[1]))
    : [bead(a, b, capUp, 'cap')];
  const metal = [
    ...cap,
    ...toRight(r.edge),
    bead(c, d, rootDown, 'root'),
    ...reversed(toLeft(l.edge)),
  ].filter(hasLength);

  const hazAt = (side: Side, bevelled: boolean) => join(faceOf(w, wall, gap + w.haz, bevelled), side);
  const hazL = hazAt(left, true);
  const hazR = hazAt(right, !oneSided);

  const foot: Point = [
    -gap,
    w.kind.startsWith('double') || w.kind === 'k' ? w.grooveDepth : wall - w.rootFace,
  ];
  const dims: Dimension[] = [
    {
      field: 'part.thickness',
      side: part.kind === 'taper' ? 'left' : 'right',
      ...(part.kind === 'taper'
        ? { a: [-hazL.top.point[0], 0], b: [-hazL.top.point[0], wall] }
        : {
            a: [hazR.top.point[0], hazR.top.point[1] + w.hiLo],
            b: [hazR.top.point[0], at(right.bottom, hazR.top.point[0]).point[1] + w.hiLo],
          }),
    },
  ];
  if (part.kind === 'taper') {
    const end = part.width as number;
    dims.push({
      field: 'part.thickness2',
      side: 'right',
      a: [end / 2, ends(right.top)[1] + w.hiLo],
      b: [end / 2, ends(right.bottom)[1] + w.hiLo],
    });
  }
  if ('bevel' in weld)
    dims.push({
      field: 'weld.bevel',
      side: 'above',
      a: foot,
      angle: [-Math.PI / 2 - rad(w.bevel), -Math.PI / 2],
    });
  dims.push(
    {
      field: 'weld.haz',
      side: 'above',
      a: [R.top.point[0], R.top.point[1] + w.hiLo],
      b: [hazR.top.point[0], hazR.top.point[1] + w.hiLo],
    },
    { field: 'weld.rootGap', side: 'below', a: [-gap, wall], b: [gap, wall + w.hiLo] },
  );

  return {
    solids: [toLeft(l.solid), toRight(r.solid)],
    welds: metal.length > 2 ? [metal] : [],
    haz: w.haz > 0 ? [toLeft(hazL.face), toRight(hazR.face)] : [],
    hazAreas:
      w.haz > 0
        ? [closeBetween(toLeft(L.face), toLeft(hazL.face)), closeBetween(toRight(R.face), toRight(hazR.face))]
        : [],
    dims,
    focus:
      part.kind === 'taper'
        ? null
        : {
            x1: -1.25 * hazL.top.point[0] - wall / 2,
            x2: 1.25 * hazR.top.point[0] + wall / 2,
            z1: -w.capHeight,
            z2: wall + w.rootHeight + w.hiLo,
          },
  };
}

/** The hit `to` on a chain, told as a hit on the rest of that chain after `from`. */
function shift(chain: Edge[], from: Hit, to: Hit): Hit {
  const rest = after(chain, from);
  const skipped = chain.length - rest.length;
  return { ...to, index: Math.max(0, to.index - skipped) };
}
