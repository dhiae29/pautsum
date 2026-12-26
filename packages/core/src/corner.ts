import {
  arcEdge,
  closeBetween,
  hasLength,
  line,
  lines,
  mapEdges,
  type Edge,
  type Point,
} from './geometry.ts';
import type { WeldKind } from './parts.ts';
import { Impossible, type Dimension, type Section } from './sectionTypes.ts';

const rad = (deg: number) => (deg * Math.PI) / 180;

interface CornerWeld {
  kind: WeldKind;
  bevel: number;
  bevelBack: number;
  rootGap: number;
  rootFace: number;
  grooveDepth: number;
  legLeft: number;
  legRight: number;
  haz: number;
}

interface Branch {
  thickness: number;
  height: number;
  /** Degrees between the branch and the main plate, on the right. */
  angle: number;
  /** Left end of its foot. */
  x: number;
}

interface Foot {
  solid: Edge[];
  welds: Edge[][];
  haz: Edge[][];
  hazAreas: Edge[][];
  /** Parts of the main surface that touch weld metal, left to right. */
  fused: [number, number][];
  dims: Dimension[];
  /** Highest point of the weld on the branch, as a depth (negative). */
  top: number;
  right: number;
}

/**
 * A branch standing on the surface z = 0 of a main plate, with its weld.
 * The root gap lifts the foot to z = -gap. The bevel angle opens between the main plate and the cut face of the branch.
 * corner-single: the cut opens to the right, the root face lies at the left. corner-double: cuts on both sides.
 */
function footOf(b: Branch, w: CornerWeld): Foot {
  const phi = rad(b.angle);
  const along: Point = [Math.cos(phi), -Math.sin(phi)];
  const across: Point = [Math.sin(phi), Math.cos(phi)];
  const g = w.rootGap;
  const wide = b.thickness / Math.sin(phi);
  const move = (p: Point, d: Point, s: number): Point => [p[0] + d[0] * s, p[1] + d[1] * s];
  const footL: Point = [b.x, -g];
  const footR: Point = [b.x + wide, -g];
  const topL = move(footL, along, b.height);
  const topR = move(topL, across, b.thickness);
  const roomL = b.height;
  const roomR = (topR[0] - footR[0]) * along[0] + (topR[1] - footR[1]) * along[1];
  const full = w.kind !== 'fillet';

  // Cut faces: where the root face ends, and how far up the branch the cut comes out.
  const cut = (from: Point, foot: Point, bevel: number, way: 1 | -1) => {
    const d: Point = [way * Math.cos(rad(bevel)), -Math.sin(rad(bevel))];
    const det = d[0] * along[1] - d[1] * along[0];
    const s = ((foot[0] - from[0]) * d[1] - (foot[1] - from[1]) * d[0]) / det;
    // Wider than the corner it is cut into: it would never come out of the branch.
    if (!(s >= -1e-12) || Math.abs(det) < 1e-9 || way * det > 0)
      throw new Impossible('bevelTooWide', 'weld.bevel');
    return Math.max(0, s);
  };
  let landL = footL;
  let landR = footR;
  let cutL = 0;
  let cutR = 0;
  if (w.kind === 'corner-single') {
    if (w.rootFace > wide) throw new Impossible('rootFaceTooThick', 'weld.rootFace');
    landR = [footL[0] + w.rootFace, -g];
    cutR = cut(landR, footR, w.bevel, 1);
  } else if (w.kind === 'corner-double') {
    if (w.grooveDepth + w.rootFace > wide) throw new Impossible('grooveTooDeep', 'weld.grooveDepth');
    landL = [footL[0] + w.grooveDepth, -g];
    landR = [landL[0] + w.rootFace, -g];
    cutL = cut(landL, footL, w.bevel, -1);
    cutR = cut(landR, footR, w.bevelBack, 1);
  }

  // A leg is measured from the main plate. The weld always covers the whole cut.
  const reach = (leg: number, cutOut: number, field: string) => {
    if (leg === 0) return cutOut;
    const s = leg - g / Math.sin(phi);
    if (s <= 0 && !full) throw new Impossible('legTooSmall', field);
    return Math.max(cutOut, s);
  };
  const upL = reach(w.legLeft, cutL, 'weld.legLeft');
  const upR = reach(w.legRight, cutR, 'weld.legRight');
  if (upL >= roomL || upR >= roomR) throw new Impossible('branchTooShort', 'part.branchHeight');
  const faceL = move(footL, along, upL);
  const faceR = move(footR, along, upR);
  const toeL: Point = [footL[0] - w.legLeft, 0];
  const toeR: Point = [footR[0] + w.legRight, 0];
  const outL = move(footL, along, cutL);
  const outR = move(footR, along, cutR);

  const foot = full
    ? lines('fusion', faceL, outL, landL, landR, outR, faceR)
    : [...lines('fusion', faceL, footL), ...lines('face', footL, footR), ...lines('fusion', footR, faceR)];
  const solid = [
    ...lines('scan', topL, faceL),
    ...foot,
    ...lines('scan', faceR, topR),
    line(topR, topL, 'side'),
  ];

  const welds: Edge[][] = [];
  const fused: [number, number][] = [];
  if (full) {
    welds.push(
      [
        line(toeL, toeR, 'fusion'),
        line(toeR, faceR, 'cap'),
        ...lines('fusion', faceR, outR, landR, landL, outL, faceL),
        line(faceL, toeL, w.legLeft > 0 || cutL > 0 ? 'cap' : 'root'),
      ].filter(hasLength),
    );
    fused.push([toeL[0], toeR[0]]);
  } else {
    const under = (p: Point): Point => [p[0], 0];
    if (w.legLeft > 0) {
      welds.push(
        [
          line(toeL, under(footL), 'fusion'),
          line(under(footL), footL, 'face'),
          line(footL, faceL, 'fusion'),
          line(faceL, toeL, 'cap'),
        ].filter(hasLength),
      );
      fused.push([toeL[0], footL[0]]);
    }
    if (w.legRight > 0) {
      welds.push(
        [
          line(under(footR), toeR, 'fusion'),
          line(toeR, faceR, 'cap'),
          line(faceR, footR, 'fusion'),
          line(footR, under(footR), 'face'),
        ].filter(hasLength),
      );
      fused.push([footR[0], toeR[0]]);
    }
  }

  const haz: Edge[][] = [];
  const hazAreas: Edge[][] = [];
  const first = fused[0];
  const last = fused.at(-1);
  if (w.haz > 0 && first && last) {
    // Same distance from the fused strip everywhere in the main plate; moved along the branch in the branch.
    const under: Edge[] = [
      arcEdge([first[0], 0], w.haz, Math.PI, Math.PI / 2, 'face'),
      ...lines('face', [first[0], w.haz], [last[1], w.haz]),
      arcEdge([last[1], 0], w.haz, Math.PI / 2, 0, 'face'),
    ];
    haz.push(under);
    hazAreas.push([...under, line([last[1] + w.haz, 0], [first[0] - w.haz, 0], 'side')]);
    const path = full
      ? [faceL, ...(cutL > 0 ? [landL] : []), ...(cutR > 0 ? [landR] : []), faceR]
      : [faceL, faceR];
    const above = lines('face', ...path.map((p) => move(p, along, w.haz)));
    haz.push(above);
    hazAreas.push(closeBetween(lines('face', ...path), above));
  }

  const dims: Dimension[] = [];
  if (w.kind === 'corner-single')
    dims.push({ field: 'weld.bevel', side: 'above', a: landR, angle: [-rad(w.bevel), 0] });
  if (w.kind === 'corner-double')
    dims.push({ field: 'weld.bevel', side: 'above', a: landL, angle: [Math.PI, Math.PI + rad(w.bevel)] });
  if (w.legRight > 0) dims.push({ field: 'weld.legRight', side: 'below', a: [footR[0], 0], b: toeR });

  return { solid, welds, haz, hazAreas, fused, dims, top: Math.min(faceL[1], faceR[1]), right: toeR[0] };
}

const mirror = (f: Foot): Foot => {
  const turn = (e: Edge[]) => mapEdges(e, ([x, z]) => [-x, z], true);
  return {
    ...f,
    solid: turn(f.solid),
    welds: f.welds.map(turn),
    haz: f.haz.map(turn),
    hazAreas: f.hazAreas.map(turn),
    fused: f.fused.map(([a, b]): [number, number] => [-b, -a]).reverse(),
    dims: [],
  };
};

/** The main plate from x1 to x2. Its upper surface is fused under the welds, unwelded under a fillet joint. */
function mainPlate(x1: number, x2: number, t: number, feet: Foot[]): Edge[] {
  const top: Edge[] = [];
  let x = x1;
  for (const { fused } of feet)
    fused.forEach(([a, b], i) => {
      if (a < x - 1e-12)
        throw new Impossible(
          x === x1 ? 'partTooNarrow' : 'branchesMeet',
          x === x1 ? 'part.width' : 'part.branchGap',
        );
      // Between the two fillets of one foot the plate is covered, but not joined.
      top.push(...lines(i > 0 ? 'face' : 'scan', [x, 0], [a, 0]), ...lines('fusion', [a, 0], [b, 0]));
      x = b;
    });
  if (x > x2) throw new Impossible('partTooNarrow', 'part.width');
  return [
    ...top,
    ...lines('scan', [x, 0], [x2, 0]),
    line([x2, 0], [x2, t], 'side'),
    line([x2, t], [x1, t], 'back'),
    line([x1, t], [x1, 0], 'side'),
  ].filter(hasLength);
}

type Values = Record<string, number> & { kind: string };

/** T, Y and K joints and nozzles, in the plane through the axis of the branch. */
export function cornerSection(part: Values, weld: Record<string, number> & { kind: WeldKind }): Section {
  const w = {
    bevel: 0,
    bevelBack: 0,
    rootFace: 0,
    grooveDepth: 0,
    rootGap: 0,
    legLeft: 0,
    legRight: 0,
    haz: 0,
    ...weld,
  };
  const n = (key: string) => part[key] as number;
  const t = n('thickness');
  const half = n('width') / 2;

  if (part.kind === 'nozzle-set-in') {
    // The nozzle wall is the main plate and the shell is the branch. Then all is turned by 90 degrees.
    const wall = n('branchThickness');
    const foot = footOf({ thickness: t, height: n('width'), angle: 90, x: 0 }, w);
    const nozzle = mainPlate(-n('projection'), t + n('branchHeight'), wall, [foot]);
    const turn = (e: Edge[]) => mapEdges(e, ([x, z]) => [-z, t - x], true);
    const roles = (e: Edge[]) => e.map((s): Edge => (s.role === 'back' ? { ...s, role: 'bore' } : s));
    const shell = turn(foot.solid).map((s): Edge =>
      s.role === 'scan' && Math.abs(s.a[1] - t) < 1e-9 && Math.abs(s.b[1] - t) < 1e-9
        ? { ...s, role: 'back' }
        : s,
    );
    const far = -foot.top + w.haz + t / 2;
    return {
      solids: [roles(turn(nozzle)), shell],
      welds: foot.welds.map(turn),
      haz: foot.haz.map(turn),
      hazAreas: foot.hazAreas.map(turn),
      dims: [
        { field: 'part.thickness', side: 'right', a: [far, 0], b: [far, t] },
        { field: 'part.branchThickness', side: 'above', a: [-wall, -far], b: [0, -far] },
      ],
      focus: { x1: -wall, x2: far, z1: -far, z2: t + Math.min(n('projection'), w.legLeft + w.haz) },
    };
  }

  const g = w.rootGap;
  const tb = n('branchThickness');
  const height = n('branchHeight');
  let feet: Foot[];
  let left = -half;
  if (part.kind === 'k-joint') {
    const apart = n('branchGap') / 2;
    const one = footOf({ thickness: tb, height, angle: n('branchAngle1'), x: apart }, w);
    const two = footOf({ thickness: tb, height, angle: n('branchAngle2'), x: apart }, w);
    feet = [mirror(one), two];
  } else {
    const angle = part.kind === 'y-joint' ? n('branchAngle') : 90;
    const setOn = part.kind === 'nozzle-set-on';
    // The bore of a set-on nozzle runs through the shell, so there is no room for a weld inside.
    const own = setOn ? { ...w, legLeft: 0 } : w;
    const x = -tb / Math.sin(rad(angle)) / 2;
    feet = [footOf({ thickness: tb, height, angle, x }, own)];
    if (setOn) left = x;
  }
  const main = mainPlate(left, half, t, feet);
  const bore = part.kind === 'nozzle-set-on';
  const inBore = (e: Edge): Edge =>
    bore && Math.abs(e.a[0] - left) < 1e-9 && Math.abs(e.b[0] - left) < 1e-9 && e.role !== 'fusion'
      ? { ...e, role: 'bore' }
      : e;

  const last = feet.at(-1) as Foot;
  const from = feet[0]?.fused[0]?.[0] ?? 0;
  const to = last.right + w.haz;
  const high = Math.min(height * 0.9 + g, -Math.min(...feet.map((f) => f.top)) + w.haz + tb / 2);
  const dims: Dimension[] = [
    { field: 'part.thickness', side: 'right', a: [to, 0], b: [to, t] },
    ...last.dims,
  ];
  if (part.kind === 't-joint' || bore)
    dims.push({ field: 'part.branchThickness', side: 'above', a: [-tb / 2, -high], b: [tb / 2, -high] });
  if (part.kind === 'y-joint')
    dims.push({
      field: 'part.branchAngle',
      side: 'above',
      a: [tb / Math.sin(rad(n('branchAngle'))) / 2, 0],
      angle: [-rad(n('branchAngle')), 0],
    });
  return {
    solids: [main.map(inBore), ...feet.map((f) => f.solid.map(inBore))],
    welds: feet.flatMap((f) => f.welds),
    haz: feet.flatMap((f) => f.haz),
    hazAreas: feet.flatMap((f) => f.hazAreas),
    dims,
    focus: {
      x1: Math.max(left, from - w.haz - t / 2) - (part.kind === 'k-joint' ? high / 2 : 0),
      x2: Math.min(half, to + t / 2) + (part.kind === 'k-joint' ? high / 2 : 0),
      z1: -high,
      z2: t,
    },
  };
}
