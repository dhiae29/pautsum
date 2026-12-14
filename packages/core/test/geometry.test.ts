import { expect, test } from 'vitest';
import {
  arcEdge,
  arcOf,
  area,
  contains,
  crossesItself,
  hits,
  isClosed,
  line,
  lines,
  reversed,
  type Point,
} from '../src/index.ts';

const square = [...lines('scan', [0, 0], [2, 0], [2, 2], [0, 2]), line([0, 2], [0, 0], 'side')];
const disc = [arcEdge([0, 0], 1, 0, Math.PI, 'bore'), arcEdge([0, 0], 1, Math.PI, 2 * Math.PI, 'bore')];

test('an arc gives its centre, radius and sweep back', () => {
  for (const [from, to] of [
    [0, 1],
    [2, -1.5],
    [-1, 3.5],
  ] as const) {
    const { c, r, sweep } = arcOf(arcEdge([3, -2], 1.5, from, to, 'bore'));
    expect(c[0]).toBeCloseTo(3, 9);
    expect(c[1]).toBeCloseTo(-2, 9);
    expect(r).toBeCloseTo(1.5, 9);
    expect(sweep).toBeCloseTo(to - from, 9);
  }
});

test('area: square 4, disc pi, in both directions', () => {
  expect(area(square)).toBeCloseTo(4, 12);
  expect(area(disc)).toBeCloseTo(Math.PI, 9);
  expect(area(reversed(disc))).toBeCloseTo(Math.PI, 9);
});

// By hand: from (-2, 0) along +x a unit circle is met at -1 and 1. At height 0.6 the half chord is 0.8.
test('a ray meets a line and a circle where it should', () => {
  expect(hits([-2, 0.6], [1, 0], disc).map((h) => h.point[0])).toEqual([
    expect.closeTo(-0.8, 9),
    expect.closeTo(0.8, 9),
  ]);
  expect(hits([1, 1], [0, 1], square).map((h) => h.point[1])).toEqual([expect.closeTo(2, 12)]);
  expect(hits([3, 3], [1, 0], square)).toEqual([]);
});

test('inside, closed and crossing', () => {
  expect(contains(square, [1, 1])).toBe(true);
  expect(contains(square, [3, 1])).toBe(false);
  expect(contains(disc, [0.7, 0.7])).toBe(true);
  expect(contains(disc, [0.72, 0.72])).toBe(false);
  expect(isClosed(square)).toBe(true);
  expect(isClosed(square.slice(1))).toBe(false);
  expect(crossesItself(square)).toBe(false);
  const bow: Point[] = [
    [0, 0],
    [2, 2],
    [2, 0],
    [0, 2],
    [0, 0],
  ];
  expect(crossesItself(lines('side', ...bow))).toBe(true);
});
