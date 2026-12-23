import { expect, test } from 'vitest';
import {
  CHOICES,
  defaultProject,
  flawShape,
  metalAt,
  newFlaw,
  sectionOf,
  seeded,
  type Flaw,
  type FlawKind,
  type Point,
  type Project,
} from '../src/index.ts';

// 20 mm plate, single V with 30 degrees on each side, root gap 3, root face 2, cap 2, root bead 1 mm.
const project = defaultProject('x');
const section = sectionOf(project);
const shape = (kind: FlawKind, values: Partial<Flaw> = {}) =>
  flawShape(section, { ...newFlaw(project, kind, '1'), ...values });
const faces = (kind: FlawKind, values: Partial<Flaw> = {}) => {
  const s = shape(kind, values);
  if (s?.kind !== 'faces') throw new Error(JSON.stringify(s));
  return s;
};

test('a crack inside has two tips, and one that reaches the surface has one', () => {
  expect(faces('crack', { x: 0.03, z: 0.01, height: 0.004 })).toMatchObject({
    points: [
      [0.03, expect.closeTo(0.008, 9)],
      [0.03, expect.closeTo(0.012, 9)],
    ],
    openStart: false,
    openEnd: false,
  });
  const out = faces('crack', { x: 0.03, z: 0.019, height: 0.004 });
  expect(out.openEnd).toBe(true);
  expect(out.points[1]?.[1]).toBeCloseTo(0.02, 9);
  expect(shape('crack', { x: 0.03, z: 0.05 })).toBeNull();
});

test('lack of fusion lies on the fusion face', () => {
  const { points, openStart } = faces('fusion', { z: 0.01, height: 0.004 });
  // Half of the gap, and 8 mm above the root face under 30 degrees.
  const x = -(0.0015 + 0.008 * Math.tan(Math.PI / 6));
  const [a, b] = [points[0] as Point, points.at(-1) as Point];
  expect((a[0] + b[0]) / 2).toBeCloseTo(x, 6);
  expect((a[1] + b[1]) / 2).toBeCloseTo(0.01, 6);
  expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(0.004, 6);
  expect(openStart).toBe(false);
  expect((faces('fusion', { side: 'after', z: 0.01 }).points[0] as Point)[0]).toBeGreaterThan(0);
});

test('a notch starts at the surface, also under a root bead', () => {
  const plain = faces('notch', { x: 0.05 });
  expect(plain.points).toEqual([
    [0.05, expect.closeTo(0.02, 9)],
    [expect.closeTo(0.05, 9), expect.closeTo(0.018, 9)],
  ]);
  expect(plain.openStart).toBe(true);
  expect(plain.openEnd).toBe(false);
  expect(faces('notch', { x: 0 }).points[0]?.[1]).toBeCloseTo(0.021, 6);
});

test('pores stay in their cluster and look the same every time', () => {
  const s = shape('porosity', { x: 0, z: 0.01 });
  if (s?.kind !== 'pores') throw new Error();
  expect(s.pores).toHaveLength(12);
  for (const { at, y } of s.pores) {
    expect(Math.abs(at[0])).toBeLessThanOrEqual(0.003);
    expect(Math.abs(at[1] - 0.01)).toBeLessThanOrEqual(0.002);
    expect(Math.abs(y)).toBeLessThanOrEqual(0.005);
  }
  expect(shape('porosity', { x: 0, z: 0.01 })).toEqual(s);
});

// ---- phase 15 ----

test('every kind of flaw lies in the metal when it is new', () => {
  for (const kind of CHOICES['flaw.kind']) expect(shape(kind), kind).not.toBeNull();
});

test('toe and root cracks start at the ends of the beads', () => {
  // Cap: half the gap, and 18 mm up at 30 degrees. Root: half the gap.
  const cap = 0.0015 + 0.018 * Math.tan(Math.PI / 6);
  const toe = faces('toe', { side: 'after', height: 0.003 });
  expect(toe.points[0]).toEqual([expect.closeTo(cap, 9), expect.closeTo(0, 9)]);
  expect(toe.points[1]).toEqual([expect.closeTo(cap, 9), expect.closeTo(0.003, 9)]);
  expect([toe.openStart, toe.openEnd]).toEqual([true, false]);
  const root = faces('rootCrack', { side: 'before', height: 0.004 });
  expect(root.points[0]).toEqual([expect.closeTo(-0.0015, 9), expect.closeTo(0.02, 9)]);
  expect(root.points[1]?.[1]).toBeCloseTo(0.016, 9);
});

test('a branched crack: a trunk, and two ends as deep as the crack is high', () => {
  const s = shape('branched', { x: 0.04, face: 'bottom', height: 0.006, width: 0.004 });
  if (s?.kind !== 'tree') throw new Error();
  expect(s.rows).toHaveLength(3);
  const tips = s.rows.slice(1).map((r) => r.points[1] as Point);
  expect(tips.map((p) => p[1])).toEqual([expect.closeTo(0.014, 9), expect.closeTo(0.014, 9)]);
  expect(Math.abs((tips[0] as Point)[0] - (tips[1] as Point)[0])).toBeCloseTo(0.004, 9);
  // The trunk has no tip at the fork.
  expect(s.rows[0]).toMatchObject({ openStart: true, openEnd: true });
});

test('hollows: as deep as asked in the middle, and level at both ends', () => {
  const pit = faces('corrosion', { x: 0.04, face: 'bottom', width: 0.02, height: 0.005 });
  expect(Math.min(...pit.points.map((p) => p[1]))).toBeCloseTo(0.015, 9);
  expect((pit.points[0] as Point)[1]).toBeCloseTo(0.02, 9);
  expect(shape('corrosion', { x: 0.04, height: 0.03 })).toBeNull();
  const cut = faces('undercut', { side: 'after', width: 0.002, height: 0.001 });
  expect((cut.points[1] as Point)[1]).toBeCloseTo(0.001, 9);
  expect((cut.points[2] as Point)[0] - (cut.points[0] as Point)[0]).toBeCloseTo(0.002, 9);
});

test('flat cracks: one, or in steps', () => {
  const flat = faces('lamination', { x: 0.04, z: 0.01, width: 0.02, angle: 0 });
  expect(flat.points.map((p) => p[1])).toEqual([expect.closeTo(0.01, 9), expect.closeTo(0.01, 9)]);
  const steps = shape('hic', { x: 0.04, z: 0.01, width: 0.02, height: 0.006, count: 4 });
  if (steps?.kind !== 'tree') throw new Error();
  expect(steps.rows.map((r) => (r.points[0] as Point)[1] * 1000)).toEqual(
    [7, 9, 11, 13].map((v) => expect.closeTo(v, 6)),
  );
});

test('a row of pores lies along the weld, and a tube is as long as asked', () => {
  const row = shape('poreLine', { count: 5, length: 0.02 });
  if (row?.kind !== 'pores') throw new Error();
  expect(row.pores.map((p) => p.y * 1000)).toEqual([-10, -5, 0, 5, 10].map((v) => expect.closeTo(v, 9)));
  const tube = shape('wormhole', { x: 0, z: 0.01, height: 0.008, diameter: 0.002, angle: 90 });
  if (tube?.kind !== 'body') throw new Error();
  const zs = tube.points.map((p) => p[1]);
  expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(0.008, 9);
});

test('lack of fusion on the buttering and in a repair', () => {
  const plain = { ...project, weld: { ...project.weld, buttering: 0.005, repairDepth: 0.006 } } as Project;
  const s = sectionOf(plain);
  const at = (side: Flaw['side'], z: number) => {
    const f = flawShape(s, { ...newFlaw(project, 'fusion', '1'), side, z, height: 0.002 });
    if (f?.kind !== 'faces') throw new Error();
    return (((f.points[0] as Point)[0] + (f.points.at(-1) as Point)[0]) / 2) * 1000;
  };
  const groove = 1.5 + 8 * Math.tan(Math.PI / 6);
  expect(at('butterBefore', 0.01)).toBeCloseTo(-groove, 6);
  expect(at('before', 0.01)).toBeCloseTo(-groove - 5, 6);
  expect(at('repairAfter', 0.003)).toBeGreaterThan(0);
  expect(at('repairBefore', 0.003)).toBeLessThan(0);
  expect(flawShape(section, { ...newFlaw(project, 'fusion', '1'), side: 'butterAfter' })).toBeNull();
});

test('20 sets of values of every kind: points in or on the metal', () => {
  const random = seeded(5);
  const box = (v: number, lo: number, hi: number) => lo + v * (hi - lo);
  for (const kind of CHOICES['flaw.kind']) {
    let found = 0;
    for (let i = 0; i < 400 && found < 20; i++) {
      const s = shape(kind, {
        x: box(random(), -0.06, 0.06),
        z: box(random(), 0.001, 0.019),
        height: box(random(), 0.0005, 0.006),
        width: box(random(), 0.0005, 0.01),
        angle: box(random(), 0, 180),
        face: random() < 0.5 ? 'top' : 'bottom',
        side: random() < 0.5 ? 'before' : 'after',
      });
      if (!s) continue;
      found++;
      const all =
        s.kind === 'tree'
          ? s.rows.flatMap((r) => r.points)
          : s.kind === 'pores'
            ? s.pores.map((p) => p.at)
            : s.kind === 'circle'
              ? [s.at]
              : s.kind === 'disc'
                ? [s.a, s.b]
                : s.points;
      expect(all.flat().every(Number.isFinite), kind).toBe(true);
      if (s.kind === 'faces')
        for (const [x, z] of s.points)
          expect(
            [-1, 1].some((k) => [-1, 1].some((m) => metalAt(section, [x + k * 5e-5, z + m * 5e-5]))),
            `${kind} ${x} ${z}`,
          ).toBe(true);
    }
    expect(found, kind).toBe(20);
  }
});
