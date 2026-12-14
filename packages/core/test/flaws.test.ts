import { expect, test } from 'vitest';
import {
  defaultProject,
  flawShape,
  newFlaw,
  sectionOf,
  type Flaw,
  type FlawKind,
  type Point,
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
