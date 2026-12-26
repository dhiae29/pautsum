import {
  contains,
  line,
  lines,
  mapEdges,
  pointsOf,
  reversed,
  withRole,
  type Edge,
  type Point,
} from './geometry.ts';
import { Impossible, type Dimension, type Section } from './sectionTypes.ts';

type Values = Record<string, number> & { kind: string };

/** Basic profile of a 60 degree thread, ISO 68-1: depth 5/8 H with H = P sqrt(3) / 2, crest P/8, root P/4. */
export const threadDepth = (pitch: number) => (5 / 8) * (Math.sqrt(3) / 2) * pitch;

const MOST_TURNS = 500;

/** Upper outline of a thread from x1, n turns, crests at z. */
function thread(x1: number, n: number, pitch: number, z: number): Point[] {
  const h = threadDepth(pitch);
  const flank = (5 / 16) * pitch;
  return Array.from({ length: n }, (_, i): Point[] => {
    const x = x1 + i * pitch;
    return [
      [x, z],
      [x + flank, z + h],
      [x + flank + pitch / 4, z + h],
      [x + 2 * flank + pitch / 4, z],
    ];
  }).flat();
}

/**
 * A turned part from its upper and lower outline, both from left to right, and its bore around the axis.
 * With a bore the section through the axis is two pieces.
 */
function turned(top: Edge[], bottom: Edge[], axis: number, bore: number): Edge[][] {
  const start = (c: Edge[]) => (c[0] as Edge).a;
  const end = (c: Edge[]) => (c.at(-1) as Edge).b;
  if (bore === 0)
    return [
      [
        ...top,
        line(end(top), end(bottom), 'scan'),
        ...reversed(bottom),
        line(start(bottom), start(top), 'scan'),
      ],
    ];
  const hole = (z: number) => line([start(top)[0], z], [end(top)[0], z], 'bore');
  const closed = (a: Edge[], b: Edge[]) => [
    ...a,
    line(end(a), end(b), 'scan'),
    ...reversed(b),
    line(start(b), start(a), 'scan'),
  ];
  return [closed(top, [hole(axis - bore / 2)]), closed([hole(axis + bore / 2)], bottom)];
}

const across = (z: number) => (e: Edge[]) => mapEdges(e, ([x, y]) => [x, 2 * z - y], true);

/** Parts without a weld, cut through their axis. */
export function solidSection(part: { kind: string }): Section {
  if (part.kind === 'profile') return profileSection((part as unknown as { loops: Corner[][] }).loops);
  const p = part as Values;
  const n = (key: string) => p[key] as number;
  const result = (solids: Edge[][], dims: Dimension[]): Section => ({
    solids,
    welds: [],
    haz: [],
    hazAreas: [],
    dims,
    focus: null,
  });

  // Along a pipe its wall is as straight as a plate.
  if (p.kind === 'plain-plate' || p.kind === 'plain-pipe') {
    const [x, t] = [n('width') / 2, n('thickness')];
    if (p.kind === 'plain-pipe' && 2 * t >= n('od')) throw new Impossible('wallTooThick', 'part.thickness');
    const top = lines('scan', [-x, 0], [x, 0]);
    const back = lines('back', [x, t], [-x, t]);
    const loop = [...top, line([x, 0], [x, t], 'side'), ...back, line([-x, t], [-x, 0], 'side')];
    return result([loop], [{ field: 'part.thickness', side: 'right', a: [x, 0], b: [x, t] }]);
  }
  if (p.kind === 'shaft') {
    const [d, d2, l, e] = [n('diameter'), n('endDiameter'), n('length'), n('endLength')];
    if (2 * e >= l) throw new Impossible('partTooShort', 'part.length');
    if (n('bore') >= (e > 0 ? Math.min(d, d2) : d)) throw new Impossible('boreTooLarge', 'part.bore');
    const step = (d - d2) / 2;
    const x = l / 2;
    const shoulder = (middle: Point[]): Point[] =>
      e > 0
        ? [[-x, step], [-x + e, step], [-x + e, 0], ...middle, [x - e, 0], [x - e, step], [x, step]]
        : [[-x, 0], ...middle, [x, 0]];
    const key: Point[] = [];
    if (n('keywayLength') > 0 && n('keywayDepth') > 0) {
      const a = -x + n('keywayStart');
      const b = a + n('keywayLength');
      if (a < -x + e || b > x - e) throw new Impossible('keywayOutside', 'part.keywayStart');
      if (n('keywayDepth') >= (d - n('bore')) / 2) throw new Impossible('keywayOutside', 'part.keywayDepth');
      key.push([a, 0], [a, n('keywayDepth')], [b, n('keywayDepth')], [b, 0]);
    }
    const top = lines('scan', ...shoulder(key)).map((s): Edge =>
      key.length && s.a[1] + s.b[1] > 0 && s.a[0] >= (key[0] as Point)[0] && s.b[0] <= (key[3] as Point)[0]
        ? { ...s, role: 'face' }
        : s,
    );
    const bottom = withRole(across(d / 2)(lines('back', ...shoulder([]))), 'back');
    const dims: Dimension[] = [
      { field: 'part.length', side: 'below', a: [-x, d - step], b: [x, d - step] },
      { field: 'part.diameter', side: 'right', a: [x - e, 0], b: [x - e, d] },
    ];
    if (e > 0) dims.push({ field: 'part.endDiameter', side: 'left', a: [-x, step], b: [-x, d - step] });
    if (key.length)
      dims.push({ field: 'part.keywayLength', side: 'above', a: key[0] as Point, b: key[3] as Point });
    return result(turned(top, bottom, d / 2, n('bore')), dims);
  }

  if (p.kind === 'bolt' || p.kind === 'stud') {
    const [d, l, pitch, tl] = [n('diameter'), n('length'), n('pitch'), n('threadLength')];
    const stud = p.kind === 'stud';
    if (tl * (stud ? 2 : 1) > l) throw new Impossible('partTooShort', 'part.length');
    const turns = Math.floor(tl / pitch + 1e-9);
    if (turns > MOST_TURNS) throw new Impossible('tooManyThreads', 'part.pitch');
    if (n('bore') >= d - 2 * threadDepth(pitch)) throw new Impossible('boreTooLarge', 'part.bore');
    const half = stud ? 0 : (n('headWidth') - d) / 2;
    if (half < 0) throw new Impossible('stepOrder', 'part.headWidth');
    const outline = (shift: number): Edge[] => {
      // The other side of a screw is half a turn away.
      const count = Math.max(0, turns - (shift ? 1 : 0));
      const head: Point[] = stud
        ? [[0, 0], ...thread(shift, count, pitch, 0)]
        : [
            [-n('headHeight'), -half],
            [0, -half],
            [0, 0],
          ];
      const points = [...head, ...thread(l - turns * pitch + shift, count, pitch, 0), [l, 0] as Point];
      return lines('face', ...points).map((s): Edge =>
        s.a[1] > 0 || s.b[1] > 0 ? { ...s, role: 'thread' } : s,
      );
    };
    const dims: Dimension[] = [
      { field: 'part.length', side: 'below', a: [0, d], b: [l, d] },
      { field: 'part.diameter', side: 'right', a: [l, 0], b: [l, d] },
      { field: 'part.threadLength', side: 'above', a: [l - tl, 0], b: [l, 0] },
    ];
    if (!stud)
      dims.push({
        field: 'part.headWidth',
        side: 'left',
        a: [-n('headHeight'), -half],
        b: [-n('headHeight'), d + half],
      });
    return result(turned(outline(0), across(d / 2)(outline(pitch / 2)), d / 2, n('bore')), dims);
  }

  // Flange and forging stand on their face, with the axis from top to bottom at x = 0.
  const bore = n('bore') / 2;
  const both = (right: Edge[]): Edge[][] => [mapEdges(right, ([x, z]) => [-x, z], true), right];
  if (p.kind === 'flange') {
    const [r, hub, neck, h, t] = [
      n('od') / 2,
      n('hubDiameter') / 2,
      n('neckDiameter') / 2,
      n('height'),
      n('thickness'),
    ];
    if (bore === 0 || bore >= neck) throw new Impossible('boreTooLarge', 'part.bore');
    if (neck > hub) throw new Impossible('stepOrder', 'part.neckDiameter');
    if (hub > r) throw new Impossible('stepOrder', 'part.hubDiameter');
    if (t >= h) throw new Impossible('partTooShort', 'part.height');
    const right = [
      ...lines('scan', [bore, 0], [neck, 0], [hub, h - t], [r, h - t], [r, h]),
      ...lines('back', [r, h], [bore, h]),
      ...lines('bore', [bore, h], [bore, 0]),
    ];
    return result(both(right), [
      { field: 'part.od', side: 'below', a: [-r, h], b: [r, h] },
      { field: 'part.thickness', side: 'right', a: [r, h - t], b: [r, h] },
      { field: 'part.neckDiameter', side: 'above', a: [-neck, 0], b: [neck, 0] },
      { field: 'part.height', side: 'left', a: [-neck, 0], b: [-neck, h] },
    ]);
  }

  const [r, h] = [n('diameter') / 2, n('height')];
  if (bore >= r) throw new Impossible('boreTooLarge', 'part.bore');
  const right = [
    ...lines('scan', [bore, 0], [r, 0], [r, h]),
    ...lines('back', [r, h], [bore, h]),
    ...lines('bore', [bore, h], [bore, 0]),
  ];
  const solid = [
    ...lines('scan', [-r, 0], [r, 0], [r, h]),
    ...lines('back', [r, h], [-r, h]),
    ...lines('scan', [-r, h], [-r, 0]),
  ];
  const dims: Dimension[] = [
    { field: 'part.diameter', side: 'below', a: [-r, h], b: [r, h] },
    { field: 'part.height', side: 'right', a: [r, 0], b: [r, h] },
  ];
  if (bore > 0) dims.push({ field: 'part.bore', side: 'above', a: [-bore, 0], b: [bore, 0] });
  return result(bore > 0 ? both(right) : [solid], dims);
}

/** A corner of an imported outline: x, depth, and the bulge of the edge that starts here. */
export type Corner = [x: number, z: number, bulge: number];

/**
 * Imported outlines; one inside another is a hole. Faces that look up can be scanned from, faces that look down are
 * the back wall.
 */
function profileSection(loops: Corner[][]): Section {
  const outlines = loops.map((corners) =>
    corners.map(([x, z, bulge], i): Edge => {
      const next = corners[(i + 1) % corners.length] as Corner;
      return { a: [x, z], b: [next[0], next[1]], bulge, role: 'side' };
    }),
  );
  const solids = outlines.map((loop) => {
    const around = outlines.filter((o) => o !== loop && contains(o, (loop[0] as Edge).a));
    if (around.length % 2) return withRole(loop, 'bore');
    const p = pointsOf(loop);
    // Positive when the outline turns from +x to +z, so that its upper side runs to the right.
    const turn = p.reduce((sum, [x, z], i) => {
      const [x2, z2] = p[(i + 1) % p.length] as Point;
      return sum + x * z2 - x2 * z;
    }, 0);
    return loop.map((e): Edge => {
      const dx = (e.b[0] - e.a[0]) * Math.sign(turn);
      const steep = Math.abs(e.b[1] - e.a[1]) > Math.abs(dx);
      return { ...e, role: steep ? 'side' : dx > 0 ? 'scan' : 'back' };
    });
  });
  return { solids, welds: [], haz: [], hazAreas: [], dims: [], focus: null };
}
