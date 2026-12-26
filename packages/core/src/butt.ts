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
import { EXTRAS, type WeldKind } from './parts.ts';
import { Impossible, type Dimension, type Section } from './sectionTypes.ts';

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Values a butt weld can have. Those a preparation does not use are 0. */
interface ButtWeld {
  kind: WeldKind;
  bevel: number;
  bevelBack: number;
  bevelTop: number;
  breakHeight: number;
  rootGap: number;
  rootFace: number;
  grooveDepth: number;
  radius: number;
  capShape: string;
  capHeight: number;
  rootHeight: number;
  hiLo: number;
  haz: number;
  peaking: number;
  buttering: number;
  backing: number;
  backingWidth: number;
  repairDepth: number;
  repairWidth: number;
  repairOffset: number;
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
  if (w.kind === 'compound-v') {
    // Two straight bevels: the lower one up to the break, then the steeper or flatter upper one.
    const land: Point = [h, top];
    const bend: Point = [h + w.breakHeight * Math.tan(rad(w.bevel)), top - w.breakHeight];
    if (bend[1] < 0) throw new Impossible('grooveTooDeep', 'weld.breakHeight');
    const { d } = slope(...bend, w.bevelTop, 0);
    return { up: { p: bend, d }, mid: lines('fusion', bend, land), down: { p: land, d: DOWN } };
  }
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
  // The plates touch: there is nothing to stand on.
  if (Math.abs(b[0] - a[0]) < 1e-9) return [];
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

  if (part.kind === 'elbow') {
    // The bend starts at the weld. Its centre lies on the side of the axis, one bend radius from it.
    const [bend, r] = [n('bendRadius'), n('od') / 2];
    if (bend <= r) throw new Impossible('wallTooThick', 'part.bendRadius');
    const out = part.bendSide === 'outside';
    const [outer, inner] = out ? [bend + r, bend + r - t] : [bend - r, bend - r + t];
    if (half / outer > (85 * Math.PI) / 180) throw new Impossible('partTooWide', 'part.width');
    const arc = (radius: number, role: Role) =>
      out
        ? arcEdge([0, outer], radius, -Math.PI / 2, -Math.PI / 2 + half / outer, role)
        : arcEdge([0, -outer], radius, Math.PI / 2, Math.PI / 2 - half / outer, role);
    return {
      left: flatSide(half, t),
      right: { top: [arc(outer, 'scan')], bottom: [arc(inner, 'back')] },
      wall: t,
    };
  }

  if (part.kind === 'reducer') {
    const drop = (n('od') - n('od2')) / 2;
    const [start, end] = [n('reducerStart'), n('reducerStart') + n('reducerLength')];
    if (end >= half) throw new Impossible('partTooNarrow', 'part.width');
    if (2 * t >= n('od2')) throw new Impossible('wallTooThick', 'part.thickness');
    const wall = (z: number, role: Role) =>
      lines(role, [0, z], [start, z], [end, z + drop], [half, z + drop]);
    return { left: flatSide(half, t), right: { top: wall(0, 'scan'), bottom: wall(t, 'back') }, wall: t };
  }

  if (part.kind === 'tee') {
    // Through the branch: its wall runs into the crotch, where the wall of the run stands across.
    const [neck, r, t2] = [n('neckLength'), n('crotchRadius'), n('thickness2')];
    const [face, back] = [neck + r, neck + r + t2];
    if (r >= half) throw new Impossible('crotchTooLarge', 'part.crotchRadius');
    if (back >= half) throw new Impossible('partTooNarrow', 'part.width');
    const ri = r + Math.min(t, t2);
    return {
      left: flatSide(half, t),
      right: {
        top: [
          ...lines('scan', [0, 0], [neck, 0]),
          ...(r > 0 ? [arcEdge([neck, -r], r, Math.PI / 2, 0, 'face')] : []),
          ...lines('scan', [face, -r], [face, -half]),
        ],
        bottom: [
          ...lines('back', [0, t], [back - ri, t]),
          arcEdge([back - ri, t - ri], ri, Math.PI / 2, 0, 'back'),
          ...lines('back', [back, t - ri], [back, -half]),
        ],
      },
      wall: t,
    };
  }

  if (part.kind === 'head') {
    // Straight flange, knuckle and crown, each with its inside radius, down to the axis of the vessel.
    const [flange, rk, rc, axis] = [n('straightFlange'), n('knuckleRadius'), n('crownRadius'), n('od') / 2];
    const across = axis - t - rk;
    const apart = rc - rk;
    if (across < -1e-9 || apart < across - 1e-9) throw new Impossible('headRadii', 'part.knuckleRadius');
    const k: Point = [flange, t + rk];
    // Knuckle and crown touch on the line through both centres.
    const turn = apart < 1e-9 ? 0 : -Math.asin(Math.min(1, Math.max(0, across) / apart));
    const c: Point = [flange - Math.sqrt(Math.max(0, apart ** 2 - Math.max(0, across) ** 2)), axis];
    const chain = (more: number, z: number, role: Role): Edge[] => {
      // In two halves, so that the upper one still counts as the top of the part.
      const middle = (turn - Math.PI / 2) / 2;
      const knuckle = [
        arcEdge(k, rk + more, -Math.PI / 2, middle, role),
        arcEdge(k, rk + more, middle, turn, role),
      ];
      const crown =
        turn < -1e-6 ? [{ ...arcEdge(c, rc + more, turn, 0, role), a: (knuckle[1] as Edge).b }] : [];
      return [...lines(role, [0, z], [flange, z]), ...knuckle, ...crown];
    };
    return {
      left: flatSide(half, t),
      right: { top: chain(t, 0, 'scan'), bottom: chain(0, t, 'back') },
      wall: t,
    };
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
    ...{
      bevel: 0,
      bevelBack: 0,
      bevelTop: 0,
      breakHeight: 0,
      rootGap: 0,
      rootFace: 0,
      grooveDepth: 0,
      radius: 0,
    },
    ...EXTRAS,
    ...{ capShape: 'round', capHeight: 0, rootHeight: 0, hiLo: 0, haz: 0 },
    ...weld,
  };
  // A backing strip carries the root, so there is no bead.
  if (w.backing > 0) w.rootHeight = 0;
  // Ground flush (no height) is a straight line in either shape.
  const square = w.capShape === 'square' && w.capHeight > 1e-9;
  const { left, right, wall } = sidesOf(part);
  if (w.hiLo >= wall) throw new Impossible('hiLoTooLarge', 'weld.hiLo');
  const gap = w.rootGap / 2;
  // With one prepared side, that is the left one, where the drawing has its angle.
  const oneSided = ['single-bevel', 'k', 'single-j', 'double-j'].includes(w.kind);
  // The plates end where the buttering begins.
  const L = join(faceOf(w, wall, gap + w.buttering, true), left);
  const R = join(faceOf(w, wall, gap + w.buttering, !oneSided), right);

  // The right side turns about the edge where both plates come together, so that they never lie in each other.
  const pivot = w.peaking > 0 ? wall : 0;
  const [cos, sin] = [Math.cos(rad(w.peaking)), Math.sin(rad(w.peaking))];
  const place = ([h, z]: Point): Point => [
    h * cos - (z - pivot) * sin,
    pivot + h * sin + (z - pivot) * cos + w.hiLo,
  ];

  // A bead is at most a half circle, so a high bead on a narrow gap spreads over the plate, as a real one does.
  const spread = (a: number, b: number, height: number) => Math.max(0, (2 * height - a - b) / 2);
  const capOver = square ? 0 : spread(L.top.point[0], place(R.top.point)[0], w.capHeight);
  const rootOver = spread(L.bottom.point[0], place(R.bottom.point)[0], w.rootHeight);

  const toLeft = (chain: Edge[]) => mapEdges(chain, ([h, z]) => [-h, z], true);
  const toRight = (chain: Edge[]) => mapEdges(chain, place);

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
  const b = place(r.topToe);
  const c = place(r.rootToe);
  const d: Point = [-l.rootToe[0], l.rootToe[1]];
  // Heights are measured from the surface at the weld centre, which is not the chord on a curved wall.
  const [middleTop, middleRoot] = [place([0, 0])[1] / 2, (wall + place([0, wall])[1]) / 2];
  const capUp = (a[1] + b[1]) / 2 - middleTop + w.capHeight;
  const rootDown = middleRoot + w.rootHeight - (c[1] + d[1]) / 2;
  // The flat top is level with the surface at the weld centre, plus the cap height. It never ends below a toe: on a
  // sloping or curved surface a toe can be higher than that level, and the cap would cut into the plate there.
  const cap = square
    ? squareCap(a, b, Math.min(middleTop - w.capHeight, a[1], b[1]))
    : [bead(a, b, capUp, 'cap')];
  const metal = [
    ...cap,
    ...toRight(r.edge),
    w.backing > 0 ? line(c, d, 'fusion') : bead(c, d, rootDown, 'root'),
    ...reversed(toLeft(l.edge)),
  ].filter(hasLength);

  const hazAt = (side: Side, bevelled: boolean) =>
    join(faceOf(w, wall, gap + w.buttering + w.haz, bevelled), side);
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
            a: place(hazR.top.point),
            b: place([hazR.top.point[0], at(right.bottom, hazR.top.point[0]).point[1]]),
          }),
    },
  ];
  if (part.kind === 'taper') {
    const end = part.width as number;
    dims.push({
      field: 'part.thickness2',
      side: 'right',
      a: place([end / 2, ends(right.top)[1]]),
      b: place([end / 2, ends(right.bottom)[1]]),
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
      a: place(R.top.point),
      b: place(hazR.top.point),
    },
    { field: 'weld.rootGap', side: 'below', a: [-gap, wall], b: place([gap, wall]) },
  );

  const solids = [toLeft(l.solid), toRight(r.solid)];
  const welds = metal.length > 2 ? [metal] : [];
  if (w.backing > 0) {
    const wide = w.backingWidth / 2;
    const flat = (side: Side) =>
      side.bottom.every((e) => e.a[0] > wide - 1e-9 || (e.bulge === 0 && Math.abs(e.b[1] - wall) < 1e-9));
    if (w.hiLo > 0 || w.peaking !== 0 || !flat(left) || !flat(right))
      throw new Impossible('backingNotFlat', 'weld.backing');
    if (wide >= Math.min(ends(left.bottom)[0], ends(right.bottom)[0]))
      throw new Impossible('partTooNarrow', 'part.width');
    if (c[0] > wide || -d[0] > wide) throw new Impossible('backingTooNarrow', 'weld.backingWidth');
    // The strip only touches the plates. Sound reaches it through the root of the weld alone (decision 106).
    solids.push([
      ...lines('face', [-wide, wall], d),
      ...lines('fusion', d, c),
      ...lines('face', c, [wide, wall], [wide, wall + w.backing], [-wide, wall + w.backing], [-wide, wall]),
    ]);
  }
  const free = [...solids.flat(), ...welds.flat()].filter((e) => e.role !== 'fusion');
  const repair = w.repairDepth > 0 ? repairOf(w, wall, free) : null;

  return {
    solids,
    welds,
    ...(w.buttering > 0
      ? {
          butter: [
            toLeft(join(faceOf(w, wall, gap, true), left).face),
            toRight(join(faceOf(w, wall, gap, !oneSided), right).face),
          ] as [Edge[], Edge[]],
        }
      : {}),
    ...(repair ? { repair } : {}),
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
            z2: wall + w.rootHeight + w.hiLo + w.backing,
          },
  };
}

/** The groove ground out for a repair: an arc through both its edges at the surface and its deepest point. */
function repairOf(w: ButtWeld, wall: number, free: Edge[]): Edge[] {
  if (w.repairDepth > w.repairWidth / 2 || w.repairDepth >= wall)
    throw new Impossible('repairTooDeep', 'weld.repairDepth');
  const surface = (x: number): Point => {
    const hit = hits([x, -1e3], DOWN, free)[0];
    if (!hit) throw new Impossible('repairOutside', 'weld.repairOffset');
    return hit.point;
  };
  const one = surface(w.repairOffset - w.repairWidth / 2);
  const two = surface(w.repairOffset + w.repairWidth / 2);
  return [line(one, two, 'side'), bead(two, one, w.repairDepth, 'fusion')];
}

/** The hit `to` on a chain, told as a hit on the rest of that chain after `from`. */
function shift(chain: Edge[], from: Hit, to: Hit): Hit {
  const rest = after(chain, from);
  const skipped = chain.length - rest.length;
  return { ...to, index: Math.max(0, to.index - skipped) };
}
