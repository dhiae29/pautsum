import { expect, test } from 'vitest';
import {
  area,
  blockEdges,
  blockOutline,
  BLOCKS,
  crossesItself,
  isClosed,
  notchLine,
  parseBlock,
  placeIn,
  readBlock,
  writeBlock,
} from '../src/index.ts';

const mm = (v: number) => v / 1000;
const common = {
  id: 'own:block:Test',
  name: 'Test',
  maker: null,
  source: 'https://example.com/block',
  date: '2026-12-22',
  note: null,
  typed: [],
};
const flat = (values: object = {}) => ({
  ...common,
  kind: 'flat',
  length: mm(200),
  width: mm(40),
  thickness: mm(20),
  holes: [],
  notches: [],
  flatHoles: [],
  ...values,
});
/** 60 degrees of a ring, outside radius 100 mm, wall 20 mm. */
const curved = (values: object = {}) =>
  flat({ kind: 'curved', radius: mm(100), length: (mm(100) * Math.PI) / 3, ...values });
const hole = (diameter: number | null, depth: number | null, position: number | null) => ({
  diameter: diameter && mm(diameter),
  depth: depth && mm(depth),
  position: position && mm(position),
});
const notch = (depth: number, angle: number, position: number, values: object = {}) => ({
  face: 'top',
  length: mm(10),
  depth: mm(depth),
  angle,
  position: mm(position),
  ...values,
});
/** null: accepted. Otherwise the reason and the field. */
const fault = (raw: unknown) => {
  const r = parseBlock(raw);
  return r.ok ? null : `${r.reason} ${r.field}`;
};
const read = (raw: unknown) => {
  const r = parseBlock(raw);
  if (!r.ok) throw new Error(`${r.reason} ${r.field}`);
  return r;
};

test('a full record comes back as it was, with nothing missing', () => {
  const raw = curved({ holes: [hole(3, 10, 0)], notches: [notch(2, 90, 20)] });
  expect(parseBlock(raw)).toEqual({ ok: true, block: raw, missing: [] });
});

test('flat outline: four corners, in metres', () => {
  const { block } = read(flat());
  expect(blockOutline(block)).toEqual([
    [-0.1, 0],
    [0.1, 0],
    [0.1, 0.02],
    [-0.1, 0.02],
  ]);
  expect(blockEdges(block)?.map((e) => e.role)).toEqual(['scan', 'side', 'back', 'side']);
});

test('curved outline: corners and area by hand', () => {
  const { block } = read(curved());
  const edges = blockEdges(block) ?? [];
  expect(isClosed(edges)).toBe(true);
  expect(crossesItself(edges)).toBe(false);
  // 30 degrees each way: x = R sin 30, z = R - r cos 30
  const corners = [
    [-50, 13.39746],
    [50, 13.39746],
    [40, 30.7179677],
    [-40, 30.7179677],
  ];
  edges.forEach((e, i) => {
    expect(e.a[0] * 1000).toBeCloseTo(corners[i]?.[0] as number, 5);
    expect(e.a[1] * 1000).toBeCloseTo(corners[i]?.[1] as number, 5);
  });
  // (R^2 - r^2) a / 2 = (10000 - 6400) x pi / 6
  expect(area(edges) * 1e6).toBeCloseTo(1884.955592, 5);
  const points = blockOutline(block) ?? [];
  // The middle of the outer arc is the origin; every point lies on one of the two circles.
  expect(Math.min(...points.map(([, z]) => z))).toBeCloseTo(0, 9);
  for (const [x, z] of points) {
    const r = Math.hypot(x, z - 0.1);
    expect(Math.min(Math.abs(r - 0.1), Math.abs(r - 0.08))).toBeLessThan(1e-9);
  }
});

test('a wall as thick as the radius is a solid piece, a thicker one is impossible', () => {
  const { block } = read(curved({ thickness: mm(100) }));
  const edges = blockEdges(block) ?? [];
  expect(isClosed(edges)).toBe(true);
  // R^2 a / 2
  expect(area(edges) * 1e6).toBeCloseTo((1e4 * Math.PI) / 6, 5);
  expect(fault(curved({ thickness: mm(100.1) }))).toBe('wallTooThick thickness');
});

test('the outer arc cannot be longer than the circle', () => {
  expect(fault(curved({ length: mm(628.3) }))).toBeNull();
  expect(fault(curved({ length: mm(628.4) }))).toBe('lengthTooLong length');
});

test('a hole must lie in the block with its whole circle', () => {
  const at = (...h: Parameters<typeof hole>) => fault(flat({ holes: [hole(3, 10, 0), hole(...h)] }));
  expect(at(3, 1.6, 0)).toBeNull();
  expect(at(3, 1.4, 0)).toBe('holeOutside holes.1');
  expect(at(3, 18.4, 0)).toBeNull();
  expect(at(3, 18.6, 0)).toBe('holeOutside holes.1');
  expect(at(3, 10, -98.4)).toBeNull();
  expect(at(3, 10, -98.6)).toBe('holeOutside holes.1');
});

test('hole near the end of a curved block: distance (R - depth) sin a', () => {
  // 25 degrees from the middle, so 5 degrees from the end: 90 mm x sin 5 = 7.8440 mm
  const at = (radius: number) => fault(curved({ holes: [hole(2 * radius, 10, (25 * Math.PI * 100) / 180)] }));
  expect(at(7.843)).toBeNull();
  expect(at(7.845)).toBe('holeOutside holes.0');
});

test('a notch must stay in the metal: reach along the surface is depth / tan(angle)', () => {
  const at = (...n: Parameters<typeof notch>) => fault(flat({ notches: [notch(...n)] }));
  expect(at(5, 45, 94.99)).toBeNull();
  expect(at(5, 45, 95.01)).toBe('notchOutside notches.0');
  expect(at(5, 135, 95.01)).toBeNull();
  expect(at(5, 45, 95.01, { face: 'bottom' })).toBe('notchOutside notches.0');
  expect(at(19.99, 90, 0)).toBeNull();
  expect(at(20, 90, 0)).toBe('notchOutside notches.0');
  expect(at(5, 90, 100.1)).toBe('notchOutside notches.0');
  expect(at(5, 90, 0, { length: mm(40) })).toBeNull();
  expect(at(5, 90, 0, { length: mm(40.1) })).toBe('notchOutside notches.0');
  for (const angle of [0, 180]) expect(at(5, angle, 0)).toBe('notchOutside notches.0');
});

test('notch in a curved block', () => {
  const at = (values: object, ...n: Parameters<typeof notch>) =>
    fault(curved({ ...values, notches: [notch(...n)] }));
  for (const face of ['top', 'bottom']) {
    expect(at({}, 19.99, 90, 40, { face }), face).toBeNull();
    expect(at({}, 20, 90, 40, { face }), face).toBe('notchOutside notches.0');
  }
  // A line at angle a passes the axis at R cos a: 80.9 mm at 36 degrees, 78.8 mm at 38 degrees. The bore is at 80.
  // Both tips lie in metal, but the second notch has crossed the bore on its way.
  const long = { length: mm(600) };
  expect(at(long, 60, 36, 0)).toBeNull();
  expect(at(long, 60, 38, 0)).toBe('notchOutside notches.0');
  // A solid piece has no inner surface to start from.
  expect(at({ thickness: mm(100) }, 5, 90, 0, { face: 'bottom' })).toBe('notchOutside notches.0');
  expect(at({}, 5, 0, 0)).toBe('notchOutside notches.0');
});

test('a missing number is null and named, never filled in', () => {
  const r = read(curved({ radius: null, width: null, holes: [hole(3, null, 0)] }));
  expect(r.missing).toEqual(['radius', 'width', 'holes.0.depth']);
  expect(r.block).toMatchObject({ radius: null, width: null, holes: [{ depth: null }] });
  expect(blockEdges(r.block)).toBeNull();
  expect(blockOutline(r.block)).toBeNull();
});

test('what is impossible with the known numbers is found although others are missing', () => {
  expect(fault(flat({ length: null, holes: [hole(null, 21, null)] }))).toBe('holeOutside holes.0');
  expect(fault(flat({ holes: [hole(21, null, null)] }))).toBe('holeOutside holes.0');
  expect(fault(curved({ thickness: null, holes: [hole(3, 101, 0)] }))).toBe('holeOutside holes.0');
  expect(fault(flat({ notches: [notch(21, 90, 0, { angle: null })] }))).toBe('notchOutside notches.0');
  expect(fault(flat({ thickness: null, holes: [hole(3, 400, 0)] }))).toBeNull();
});

test('anything else gives a reason and does not throw', () => {
  for (const raw of [undefined, null, 1, 'x', [], {}]) expect(parseBlock(raw).ok).toBe(false);
  expect(fault(flat({ kind: 'cube' }))).toBe('invalid kind');
  expect(fault(flat({ thickness: NaN }))).toBe('invalid thickness');
  expect(fault(flat({ thickness: 20 }))).toBe('invalid thickness');
  expect(fault(flat({ source: 'javascript:alert(1)' }))).toBe('invalid source');
  expect(fault(flat({ holes: [{ ...hole(3, 10, 0), diameter: -1 }] }))).toBe('invalid holes.0.diameter');
  expect(fault(flat({ holes: Array(101).fill(hole(3, 10, 0)) }))).toBe('invalid holes');
});

test('radius block: outline and area by hand', () => {
  // Radius 100 around x = 50 on a block of 300 x 60: the arc ends at 50 + 80 (3-4-5)
  const { block } = read(flat({ kind: 'radius', radius: mm(100), length: mm(300), thickness: mm(60) }));
  const edges = blockEdges(block) ?? [];
  expect(isClosed(edges)).toBe(true);
  expect(crossesItself(edges)).toBe(false);
  expect(edges[2]?.a[0]).toBeCloseTo(0.13, 9);
  // 200 x 60 + 80 x 60 / 2 + 100^2 asin(0.6) / 2
  expect(area(edges) * 1e6).toBeCloseTo(12000 + 2400 + 5000 * Math.asin(0.6), 4);
  expect(fault(flat({ kind: 'radius', radius: mm(19) }))).toBe('badRadius radius');
  expect(fault(flat({ kind: 'radius', radius: mm(200) }))).toBe('badRadius radius');
});

test('a hole must stay inside the arc of a radius block', () => {
  // Middle of the arc at x = 0; a hole 40 deep and 80 along is 89.44 mm away
  const at = (r: number) =>
    fault(flat({ kind: 'radius', radius: mm(100), thickness: mm(100), holes: [hole(2 * r, 40, 80)] }));
  expect(at(10.5)).toBeNull();
  expect(at(10.6)).toBe('holeOutside holes.0');
});

test('a flat-bottomed hole keeps metal over it and beside it', () => {
  const at = (...h: Parameters<typeof hole>) => fault(flat({ flatHoles: [hole(...h)] }));
  expect(at(3, 19.9, 0)).toBeNull();
  expect(at(3, 20, 0)).toBe('flatHoleOutside flatHoles.0');
  expect(at(3, 10, 98.4)).toBeNull();
  expect(at(3, 10, 98.6)).toBe('flatHoleOutside flatHoles.0');
  // On the bore of the ring the half length is 100 pi / 6 x 0.8 = 41.888 mm; 5 mm on top is 4 mm there.
  const near = (d: number) => fault(curved({ flatHoles: [hole(d, 10, (100 * Math.PI) / 6 - 5)] }));
  expect(near(7.9)).toBeNull();
  expect(near(8.1)).toBe('flatHoleOutside flatHoles.0');
});

test('places and notches for the drawing', () => {
  const { block } = read(curved({ notches: [notch(5, 45, 0)] }));
  // 90 degrees of arc along a radius of 100 mm would be 157 mm; 30 degrees: x = 90 sin 30, z = 100 - 90 cos 30
  const [x, z] = placeIn(block, (mm(100) * Math.PI) / 6, mm(10));
  expect(x * 1000).toBeCloseTo(45, 9);
  expect(z * 1000).toBeCloseTo(22.0577137, 6);
  const [a, b] = notchLine(block, block.notches[0] as (typeof block.notches)[number]) ?? [];
  expect(a?.map((v) => v * 1000 + 0)).toEqual([0, 0]);
  expect((b?.[0] ?? 0) * 1000).toBeCloseTo(5, 9);
  expect((b?.[1] ?? 0) * 1000).toBeCloseTo(5, 9);
});

test('the blocks to start from are possible, whole and have names of their own', () => {
  for (const b of BLOCKS) expect(parseBlock(b), b.name).toEqual({ ok: true, block: b, missing: [] });
  expect(new Set(BLOCKS.map((b) => b.id)).size).toBe(BLOCKS.length);
  for (const b of BLOCKS) expect(!b.source === !b.date).toBe(true);
});

test('a file of a block comes back as it was; anything else gives a reason', () => {
  const { block } = read(curved({ holes: [hole(3, 10, 0)] }));
  expect(readBlock(writeBlock(block))).toEqual({ ok: true, block });
  for (const text of ['', 'x', 'null', '[]', JSON.stringify(block)])
    expect(readBlock(text)).toEqual({ ok: false, reason: 'notBlock' });
  expect(readBlock(writeBlock(block).replace('"version": 1', '"version": 2'))).toEqual({
    ok: false,
    reason: 'newer',
  });
  expect(readBlock(writeBlock({ ...block, thickness: 0.3 }))).toEqual({ ok: false, reason: 'wallTooThick' });
});
