import { describe, expect, test } from 'vitest';
import {
  arcOf,
  area,
  checkProject,
  CHOICES,
  contains,
  crossesItself,
  defaultProject,
  findProblem,
  hits,
  isClosed,
  LIMITS,
  metalAt,
  PARTS,
  pointsOf,
  sectionOf,
  threadDepth,
  WELDS,
  weldsFor,
  withPart,
  withWeld,
  type ChoiceField,
  type Field,
  type Part,
  type PartKind,
  type Project,
  type Section,
  type Weld,
  type WeldKind,
} from '../src/index.ts';

const sure = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
};

const mm2 = (loops: Section['solids']) => loops.reduce((s, l) => s + area(l), 0) * 1e6;
const project = (part: PartKind, weld?: WeldKind, values: object = {}, partValues: object = {}): Project => {
  const p = withPart(defaultProject('Test'), part);
  const w = weld ? withWeld(p, weld) : p;
  return {
    ...w,
    part: { ...w.part, ...partValues } as Part,
    weld: w.weld && ({ ...w.weld, ...values } as Weld),
  };
};
const weldArea = (p: Project) => mm2(sectionOf(p).welds);

// ---- areas by hand, without cap and root bead. Plate 20 mm ----
const flat = { capHeight: 0, rootHeight: 0 };
const tan = (d: number) => Math.tan((d * Math.PI) / 180);

describe('weld area agrees with the sum by hand', () => {
  const t = 20;
  // A round foot of radius r, opening at angle b: the metal between the foot, the vertical and the bevel.
  const foot = (r: number, b: number, h: number) => {
    const a = (b * Math.PI) / 180;
    const x = r * Math.cos(a); // width at the point where the radius touches the bevel
    const z = r * (1 - Math.sin(a)); // height of that point
    // Sector of the circle less the triangle above it
    const below = (r * r * (Math.PI / 2 - a)) / 2 - (r * Math.sin(a) * x) / 2;
    const left = h - z;
    return below + x * left + (left * left * tan(b)) / 2;
  };
  test.each<[WeldKind, object, number]>([
    ['square', {}, 2 * t],
    ['single-v', {}, 3 * t + 18 ** 2 * tan(30)],
    ['single-bevel', {}, 3 * t + (18 ** 2 * tan(45)) / 2],
    ['double-v', {}, 3 * t + (9 ** 2 + 9 ** 2) * tan(30)],
    ['k', {}, 3 * t + (9 ** 2 + 9 ** 2) / 2],
    ['single-u', {}, 2 * t + 2 * foot(6, 8, 18)],
    ['single-j', {}, 2 * t + foot(6, 15, 18)],
    ['double-u', {}, 2 * t + 4 * foot(4, 8, 9)],
    ['double-j', {}, 2 * t + 2 * foot(4, 15, 9)],
    ['narrow-gap', {}, 4 * t + 2 * foot(3, 2, 18)],
  ])('%s', (kind, values, expected) => {
    const p = { ...defaultProject('Test'), weld: { kind, ...WELDS[kind], ...flat, ...values } as Weld };
    expect(findProblem(p)).toBeNull();
    expect(weldArea(p)).toBeCloseTo(expected, 6);
  });

  const corner = (kind: WeldKind) => ({
    ...withPart(defaultProject('Test'), 't-joint'),
    weld: { kind, ...WELDS[kind] } as Weld,
  });
  // Triangle of 8 x 8 mm, twice
  test('fillet', () => expect(weldArea(corner('fillet'))).toBeCloseTo(64, 6));

  // T joint, branch 20 mm, gap 3, cut 45 degrees at 2 mm root face: 20 x 3 + 18 x 18 / 2, and the two fillets.
  // Left leg 4: triangle 4 x 4 / 2. Right leg 6 on a cut that comes out 21 mm up: triangle 6 x 21 / 2.
  test('corner-single', () => expect(weldArea(corner('corner-single'))).toBeCloseTo(60 + 162 + 8 + 63, 6));
});

// Plate 200 x 20 mm, all of it: metal + weld = plate, when there is no cap
test('metal and weld together fill the plate', () => {
  for (const kind of weldsFor('plate')) {
    // Under a flare weld the groove stays open.
    if (kind.startsWith('flare')) continue;
    const p = { ...defaultProject('T'), weld: { kind, ...WELDS[kind], ...flat } as Weld };
    expect(mm2(sectionOf(p).solids) + weldArea(p), kind).toBeCloseTo(4000, 6);
  }
});

test('cap: a circle segment on the chord', () => {
  const plain = weldArea(project('plate', 'single-v', flat));
  const capped = weldArea(project('plate', 'single-v', { ...flat, capHeight: 0.002 }));
  const chord = 3 + 36 * tan(30);
  const r = (chord ** 2 / 4 + 4) / 4;
  const half = Math.asin(chord / 2 / r);
  expect(capped - plain).toBeCloseTo(r * r * (half - Math.sin(half) * Math.cos(half)), 6);
});

test('cap: a square cap is a rectangle on the chord', () => {
  const plain = weldArea(project('plate', 'single-v', flat));
  const square = weldArea(project('plate', 'single-v', { ...flat, capShape: 'square', capHeight: 0.002 }));
  expect(square - plain).toBeCloseTo((3 + 36 * tan(30)) * 2, 6);
});

test('cap: a square cap with no height is the same as a round one with no height', () => {
  const round = weldArea(project('plate', 'single-v', { ...flat, capShape: 'round' }));
  const square = weldArea(project('plate', 'single-v', { ...flat, capShape: 'square' }));
  expect(square).toBeCloseTo(round, 9);
});

// ---- many values ----

/** Fixed series of numbers between 0 and 1, the same at every run (mulberry32, public domain). */
const series = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Between the limits, but not larger than three times the first value, so that most sets are possible. */
const pick = (group: string, row: object, random: () => number) =>
  Object.fromEntries(
    Object.entries(row).map(([key, first]) => {
      const limit = LIMITS[`${group}.${key}` as Field] as readonly [number, number] | undefined;
      if (!limit) {
        const options = CHOICES[`${group}.${key}` as ChoiceField];
        return [key, options[Math.floor(random() * options.length)]];
      }
      const [lo, hi] = limit;
      const top = Math.min(hi, Math.max(3 * (first as number), lo));
      const u = random();
      // One in ten sits on the lower limit.
      return [key, u < 0.1 ? lo : lo + (top - lo) * random()];
    }),
  );

function sound(p: Project, name: string) {
  const s = sectionOf(p);
  for (const loop of [...s.solids, ...s.welds]) {
    expect(isClosed(loop), `${name} closed`).toBe(true);
    expect(crossesItself(loop), `${name} crossing`).toBe(false);
  }
  // No metal twice: a point just inside each outline is in no other one.
  const all = [...s.solids, ...s.welds];
  all.forEach((loop, i) => {
    const points = pointsOf(loop);
    const step = Math.max(1, Math.floor(points.length / 12));
    for (let k = 0; k < points.length; k += step) {
      const [a, b] = [points[k], points[(k + 1) % points.length]] as [number, number][];
      if (!a || !b) continue;
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (size < 1e-5) continue;
      for (const way of [1, -1]) {
        const q = [
          (a[0] + b[0]) / 2 - (way * 1e-7 * (b[1] - a[1])) / size,
          (a[1] + b[1]) / 2 + (way * 1e-7 * (b[0] - a[0])) / size,
        ] as const;
        const inside = all.filter((o, j) => j !== i && contains(o, q)).length;
        if (contains(loop, q)) expect(inside, `${name} twice at ${q.join()}`).toBe(0);
      }
    }
  });
}

const REASONS = new Set<string>();
describe('at least 20 sets of values per bevel and component', () => {
  const cases = (Object.keys(PARTS) as PartKind[]).flatMap((part): [PartKind, WeldKind | undefined][] =>
    weldsFor(part).length ? weldsFor(part).map((w) => [part, w]) : [[part, undefined]],
  );
  test.each(cases)('%s %s', (part, weld) => {
    const random = series(cases.findIndex((c) => c[0] === part && c[1] === weld) + 1);
    let drawn = 0;
    for (let i = 0; i < 3000 && drawn < 25; i++) {
      const p: Project = {
        ...defaultProject('Test'),
        part: { kind: part, ...pick('part', PARTS[part], random) } as Part,
        weld: weld ? ({ kind: weld, ...pick('weld', WELDS[weld], random) } as Weld) : null,
      };
      const problem = findProblem(p);
      if (problem) {
        // The reason is one a person can act on, never "the outline is broken".
        expect(['outlineOpen', 'shapeCrosses', 'wrongValue'], JSON.stringify(p)).not.toContain(problem.code);
        REASONS.add(problem.code);
        continue;
      }
      sound(p, `${part} ${weld} ${i}`);
      drawn++;
    }
    expect(drawn).toBe(25);
  });
});

test('each component and each weld can be chosen from any other', () => {
  let p = defaultProject('T');
  for (const a of Object.keys(PARTS) as PartKind[]) {
    p = withPart(p, a);
    expect(findProblem(p), a).toBeNull();
    for (const w of weldsFor(a)) {
      p = withWeld(p, w);
      expect(findProblem(p), `${a} ${w}`).toBeNull();
      expect(p.weld?.kind).toBe(w);
    }
  }
});

test('values both components have are kept', () => {
  const p = project('plate', 'double-v', { haz: 0.013 }, { thickness: 0.024 });
  const pipe = withPart(p, 'pipe-girth');
  expect(pipe.part).toMatchObject({ kind: 'pipe-girth', thickness: 0.024 });
  expect(pipe.weld).toMatchObject({ kind: 'double-v', haz: 0.013 });
});

test('a U does not take the angle of a V, nor a ring the height of a flange', () => {
  expect(withWeld(project('plate', 'single-v'), 'single-u').weld).toMatchObject({
    bevel: WELDS['single-u'].bevel,
  });
  expect(withPart(project('flange'), 'forging').part).toEqual({ kind: 'forging', ...PARTS.forging });
});

describe('lap joint', () => {
  const lap = (weld: object = {}, part: object = {}) =>
    project('lap-joint', 'fillet', weld, { ...PARTS['lap-joint'], ...part });
  const box = (p: Project) => sectionOf(p).solids.map((s) => mm2([s]));
  // Lower plate from -100 to 40, upper one from 0 to 100, 12 mm each. Two triangles of 8 x 8 / 2.
  test('areas by hand', () => {
    expect(box(lap())).toEqual([expect.closeTo(140 * 12, 6), expect.closeTo(100 * 12, 6)]);
    expect(weldArea(lap())).toBeCloseTo(64, 6);
    // A root gap of 2 mm lifts the upper plate. The leg still counts from the lower one: the area stays.
    expect(weldArea(lap({ rootGap: 0.002 }))).toBeCloseTo(64, 6);
    expect(weldArea(lap({ legRight: 0 }))).toBeCloseTo(32, 6);
  });
  test('only the legs are fused', () => {
    const fused = sectionOf(lap({ rootGap: 0.002 }))
      .solids.flat()
      .filter((e) => e.role === 'fusion')
      .map((e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) * 1000);
    // On the plates 8 mm; on the edges 8 mm less the gap.
    expect(fused.sort((a, b) => a - b)).toEqual([6, 6, 8, 8].map((v) => expect.closeTo(v, 9)));
  });
  test('impossible values give a reason', () => {
    const why = (p: Project) => findProblem(p)?.code;
    expect(why(lap({ legLeft: 0.012 }))).toBeUndefined();
    expect(why(lap({ legLeft: 0.0121 }))).toBe('legTooLarge');
    expect(why(lap({ legRight: 0.0121 }))).toBe('legTooLarge');
    expect(why(lap({ legLeft: 0.002, rootGap: 0.002 }))).toBe('legTooSmall');
    expect(why(lap({}, { overlap: 0.095 }))).toBe('partTooNarrow');
  });
});

test('impossible values give a reason', () => {
  const why = (p: Project) => findProblem(p)?.code;
  expect(why(project('plate', 'single-v', { rootFace: 0.021 }))).toBe('rootFaceTooThick');
  expect(why(project('plate', 'single-v', { rootGap: -0.001 }))).toBe('tooLow');
  expect(why(project('plate', 'double-v', { grooveDepth: 0.019 }))).toBe('grooveTooDeep');
  expect(why(project('plate', 'single-u', { radius: 0.04 }))).toBe('radiusTooLarge');
  expect(why(project('plate', 'single-v', { haz: 0.095 }))).toBe('partTooNarrow');
  expect(why(project('plate', 'single-v', { hiLo: 0.02 }))).toBe('hiLoTooLarge');
  expect(why(project('pipe-long', undefined, {}, { od: 0.02 }))).toBe('wallTooThick');
  expect(why(project('shaft', undefined, {}, { bore: 0.13 }))).toBe('boreTooLarge');
  expect(why(project('shaft', undefined, {}, { keywayStart: 0.05 }))).toBe('keywayOutside');
  expect(why(project('k-joint', undefined, {}, { branchGap: 0 }))).toBe('branchesMeet');
  expect(why(project('flange', undefined, {}, { neckDiameter: 0.2 }))).toBe('stepOrder');
});

// ISO 68-1 basic profile, M48 x 5: 5/8 x 0.8660254 x 5 = 2.70633 mm
test('thread depth', () => expect(threadDepth(5)).toBeCloseTo(2.70633, 5));

// Ring 400 / 150 x 120 mm: two rectangles 125 x 120. Flange: 2 (32 x (142.5-51) + 54 x ((57-51) + (73-51)) / 2)
test('areas of parts without a weld', () => {
  expect(mm2(sectionOf(project('forging')).solids)).toBeCloseTo(30000, 6);
  const flange = { part: { kind: 'flange', ...PARTS.flange } as Part, weld: null };
  expect(mm2(sectionOf(flange).solids)).toBeCloseTo(2 * (32 * 91.5 + (54 * (6 + 22)) / 2), 6);
});

// Section across a 508 x 12.7 mm pipe, without cap: the ring piece of 200 mm width on the outside
test('long weld in a pipe', () => {
  const p = project('pipe-long', 'single-v', flat, { od: 0.508, thickness: 0.0127, width: 0.2 });
  const angle = 100 / 254;
  expect(mm2(sectionOf(p).solids) + weldArea(p)).toBeCloseTo(angle * (254 ** 2 - 241.3 ** 2), 0);
});

// ---- phase 15 ----

test('compound V: two slopes, area by hand', () => {
  // 20 mm, root face 2, gap 3: 10 mm at 37.5 degrees, then 8 mm at 10 degrees.
  const [b, c] = [10 * tan(37.5), 8 * tan(10)];
  expect(weldArea(project('plate', 'compound-v', flat))).toBeCloseTo(
    3 * 20 + 2 * ((10 * b) / 2 + 8 * b + (8 * c) / 2),
    6,
  );
});

test('flare welds: the groove between arcs, area by hand', () => {
  // One rounded edge of radius 12 filled 12 deep: the square less the quarter circle.
  const quarter = 12 * 12 * (1 - Math.PI / 4);
  const full = { fillDepth: 0.012 };
  expect(weldArea(project('plate', 'flare-bevel', full))).toBeCloseTo(quarter, 1);
  expect(weldArea(project('plate', 'flare-v', full))).toBeCloseTo(2 * quarter, 1);
  const why = (values: object) => findProblem(project('plate', 'flare-v', values))?.code;
  expect(why({ fillDepth: 0.013 })).toBe('fillTooDeep');
  expect(why({ radius: 0.021 })).toBe('radiusTooLarge');
});

test('edge weld: a circle segment over both ends', () => {
  const p = project('edge-joint', 'edge', { capHeight: 0.003 }, PARTS['edge-joint']);
  // Chord 12, height 3: r = (6 x 6 + 3 x 3) / (2 x 3)
  const r = 45 / 6;
  const half = Math.asin(6 / r);
  expect(weldArea(p)).toBeCloseTo(r * r * (half - Math.sin(half) * Math.cos(half)), 6);
  expect(findProblem(project('edge-joint', 'edge', { capHeight: 0.007 }, PARTS['edge-joint']))?.code).toBe(
    'capTooHigh',
  );
});

test('buttering moves the plate edge out by its width, and keeps the groove', () => {
  const plain = weldArea(project('plate', 'single-v', flat));
  const p = project('plate', 'single-v', { ...flat, buttering: 0.005 });
  expect(weldArea(p)).toBeCloseTo(plain + 2 * 5 * 20, 6);
  const [left, right] = sure(sectionOf(p).butter);
  expect(sure(left[0]).a[0]).toBeCloseTo(-(0.0015 + 0.018 * tan(30)), 9);
  expect(sure(right[0]).a[0]).toBeCloseTo(0.0015 + 0.018 * tan(30), 9);
});

test('backing strip: joined under the root gap only', () => {
  const p = project('plate', 'single-v', { ...flat, rootGap: 0.006, backing: 0.006, backingWidth: 0.03 });
  const s = sectionOf(p);
  expect(mm2([sure(s.solids[2])])).toBeCloseTo(30 * 6, 6);
  const fused = sure(s.solids[2]).filter((e) => e.role === 'fusion');
  expect(fused.map((e) => Math.abs(e.b[0] - e.a[0]) * 1000)).toEqual([expect.closeTo(6, 9)]);
  const why = (values: object) =>
    findProblem(project('plate', 'single-v', { backing: 0.006, ...values }))?.code;
  expect(why({ hiLo: 0.001 })).toBe('backingNotFlat');
  expect(why({ backingWidth: 0.002 })).toBe('backingTooNarrow');
});

test('an angle between the plates opens the joint and turns the right plate', () => {
  for (const peaking of [5, -5]) {
    const s = sectionOf(project('plate', 'single-v', { ...flat, peaking }));
    const far = sure(sure(s.solids[1]).find((e) => e.role === 'side'));
    expect(Math.hypot(far.b[0] - far.a[0], far.b[1] - far.a[1])).toBeCloseTo(0.02, 9);
    // 100 mm out, 5 degrees: 100 x sin 5 = 8.7 mm down, or up.
    const shift = 0.1 * Math.sin((peaking * Math.PI) / 180);
    const own = peaking > 0 ? 0.02 * (1 - Math.cos((5 * Math.PI) / 180)) : 0;
    expect(far.a[1]).toBeCloseTo(shift + own, 9);
  }
});

test('repair: a circle segment, and weld metal inside it', () => {
  const p = project('plate', 'single-v', {
    ...flat,
    repairDepth: 0.006,
    repairWidth: 0.016,
    repairOffset: 0.03,
  });
  const s = sectionOf(p);
  const r = (64 + 36) / 12;
  const half = Math.asin(8 / r);
  expect(mm2([sure(s.repair)])).toBeCloseTo(r * r * (half - Math.sin(half) * Math.cos(half)), 6);
  expect(metalAt(s, [0.03, 0.003])).toBe('weld');
  expect(metalAt(s, [0.03, 0.007])).toBe('part');
  const why = (values: object) =>
    findProblem(project('plate', 'single-v', { repairDepth: 0.006, ...values }))?.code;
  expect(why({ repairDepth: 0.009 })).toBe('repairTooDeep');
  expect(why({ repairOffset: 0.2 })).toBe('repairOutside');
});

describe('extras: 20 sets of values each give closed outlines', () => {
  const range = {
    peaking: [-10, 10],
    buttering: [0, 0.01],
    backing: [0.002, 0.01],
    repair: [0.001, 0.008],
  } as const;
  test.each(Object.keys(range) as (keyof typeof range)[])('%s', (extra) => {
    const random = series(77);
    const [lo, hi] = range[extra];
    let drawn = 0;
    for (let i = 0; i < 1000 && drawn < 20; i++) {
      const part = (['plate', 'pipe-girth', 'elbow', 'reducer', 'tee', 'head'] as const)[i % 6] ?? 'plate';
      const kind = sure(weldsFor(part)[i % weldsFor(part).length]);
      if (kind.startsWith('flare')) continue;
      const v = lo + (hi - lo) * random();
      const p = project(part, kind, extra === 'repair' ? { repairDepth: v } : { [extra]: v });
      const problem = findProblem(p);
      if (problem) {
        expect(['outlineOpen', 'shapeCrosses', 'wrongValue'], JSON.stringify(p)).not.toContain(problem.code);
        continue;
      }
      sound(p, `${extra} ${part} ${kind} ${v}`);
      drawn++;
    }
    expect(drawn).toBe(20);
  });
});

describe('fittings', () => {
  const y = (p: Project, x: number, top: boolean) =>
    sure(hits([x, top ? -1 : 1], [0, top ? 1 : -1], sectionOf(p).solids.flat())[0]).point[1] * 1000;
  test('elbow: wall and curve on both sides of the bend', () => {
    // Bend radius 305, pipe 219.1: outside radius 414.55, inside 195.45. At 50 mm the circle is this far off.
    const off = (r: number) => r - Math.sqrt(r * r - 2500);
    expect(y(project('elbow', 'single-v'), 0.05, true)).toBeCloseTo(off(414.55), 6);
    expect(y(project('elbow', 'single-v', {}, { bendSide: 'inside' }), 0.05, true)).toBeCloseTo(
      -off(195.45),
      6,
    );
  });
  test('reducer: half the change of the diameter', () => {
    expect(y(project('reducer', 'single-v'), 0.09, true)).toBeCloseTo((219.1 - 168.3) / 2, 6);
  });
  test('head: knuckle and crown touch, and the crown ends on the axis', () => {
    const top = sure(sectionOf(project('head', 'single-v')).solids[1]).filter((e) => e.role === 'scan');
    const arcs = top.filter((e) => e.bulge !== 0).map(arcOf);
    expect(arcs.map((a) => a.r * 1000)).toEqual([190, 190, 920].map((r) => expect.closeTo(r, 6)));
    // Both centres and the place where the arcs meet lie on one line.
    const [k, c] = [sure(arcs[1]), sure(arcs[2])];
    expect(Math.hypot(k.c[0] - c.c[0], k.c[1] - c.c[1])).toBeCloseTo(0.9 - 0.17, 9);
    expect(sure(top.at(-1)).b[1]).toBeCloseTo(0.5, 9);
    // Half a ball
    const ball = project('head', 'single-v', {}, { knuckleRadius: 0.48, crownRadius: 0.48 });
    expect(findProblem(ball)).toBeNull();
    expect(
      findProblem(project('head', 'single-v', {}, { knuckleRadius: 0.17, crownRadius: 0.4 }))?.code,
    ).toBe('headRadii');
  });
  test('flanges: areas by hand', () => {
    // Slip-on: rim 24 wide, hub 16 long. Heights from the pipe: (230 - 114.3) / 2 and (135 - 114.3) / 2.
    const slip = sectionOf(project('flange-slip-on', 'fillet', {}, PARTS['flange-slip-on'])).solids;
    expect(mm2([sure(slip[1])])).toBeCloseTo(24 * 57.85 + 16 * 10.35, 6);
    expect(mm2([sure(slip[0])])).toBeCloseTo(8.6 * (100 + 30), 6);
    // Socket: the same, and the wall of the pipe goes on behind the shoulder, 45 - 18 long.
    const socket = sectionOf(project('flange-socket', 'fillet', {}, PARTS['flange-socket'])).solids;
    expect(mm2([sure(socket[1])])).toBeCloseTo(22 * 52.35 + 23 * 11.85 + 27 * 5.5, 6);
  });
});

test('an edge weld without a gap has metal', () =>
  expect(checkProject(project('edge-joint', 'edge')).map((c) => c.code)).toEqual([]));
