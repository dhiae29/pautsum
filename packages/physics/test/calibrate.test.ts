import { BLOCKS, parseBlock, type CalibrationBlock } from '@ultrasim/core';
import { expect, test } from 'vitest';
import {
  delayFrom,
  gainFor,
  mistaken,
  shownHeight,
  shownPath,
  shownWay,
  speedFrom,
  stepsFrom,
  targetsOf,
  tofdTargets,
  type Setting,
} from '../src/index.ts';

const mm = (v: number) => v / 1000;
const block = (values: object): CalibrationBlock => {
  const r = parseBlock({ ...BLOCKS[0], holes: [], notches: [], flatHoles: [], ...values });
  if (!r.ok) throw new Error(`${r.reason} ${r.field}`);
  return r.block;
};
const hole = (depth: number, position = 0) => ({ diameter: mm(3), depth: mm(depth), position: mm(position) });
const flat = (values: object = {}) =>
  block({ kind: 'flat', length: mm(200), width: mm(40), thickness: mm(50), ...values });

test('flat block: path to a hole by hand', () => {
  // 20 / cos 60 - 1.5 = 38.5 and 10 / cos 60 - 1.5 = 18.5 mm, the shorter first
  const found = targetsOf(flat({ holes: [hole(20), hole(10, 40)] }), 60);
  expect(found.map((t) => [t.kind, t.index, Number((t.path * 1000).toFixed(6))])).toEqual([
    ['hole', 1, 18.5],
    ['hole', 0, 38.5],
  ]);
  expect(targetsOf(flat({ holes: [hole(20)] }), -60)).toHaveLength(1);
});

test('a hole that no place on the surface reaches is left out', () => {
  // 40 tan 70 = 109.9 mm: more than the 100 mm to either end. Nearer to one end the other side has room.
  expect(targetsOf(flat({ holes: [hole(40)] }), 70)).toEqual([]);
  expect(targetsOf(flat({ holes: [hole(40, 60)] }), 70)).toHaveLength(1);
});

test('curved block: the path closes the triangle with the axis', () => {
  const [t] = targetsOf(
    block({
      kind: 'curved',
      radius: mm(100),
      length: mm(150),
      width: mm(40),
      thickness: mm(30),
      holes: [hole(15)],
    }),
    45,
  );
  // 70.710678 - sqrt(85^2 - 70.710678^2) - 1.5 = 70.710678 - 47.169906 - 1.5
  expect((t?.path ?? 0) * 1000).toBeCloseTo(22.040772, 5);
  // Too steep a beam passes above the hole: 100 sin 60 = 86.6 > 85
  expect(
    targetsOf(
      block({
        kind: 'curved',
        radius: mm(100),
        length: mm(150),
        width: mm(40),
        thickness: mm(30),
        holes: [hole(15)],
      }),
      60,
    ),
  ).toEqual([]);
});

test('radius and back wall count only where the beam meets them squarely', () => {
  const v1 = block({ kind: 'radius', length: mm(300), width: mm(25), thickness: mm(100), radius: mm(100) });
  expect(targetsOf(v1, 45)).toEqual([{ kind: 'radius', index: 0, path: 0.1, radius: 0 }]);
  const low = block({ kind: 'radius', length: mm(300), width: mm(25), thickness: mm(60), radius: mm(100) });
  // 100 cos 45 = 70.7: the back wall at 60 comes first. 100 cos 60 = 50.
  expect(targetsOf(low, 45)).toEqual([]);
  expect(targetsOf(low, 60)).toHaveLength(1);
  expect(targetsOf(flat(), 0)).toEqual([{ kind: 'back', index: 0, path: 0.05, radius: 0 }]);
});

test('TOFD: half the way of the lateral wave and of the back wall', () => {
  // 3-4-5: half of 80 mm and a wall of 30 mm
  const found = tofdTargets(flat({ thickness: mm(30) }), mm(80));
  expect(found.map((t) => t.path)).toEqual([0.04, 0.05]);
  expect(tofdTargets(flat(), mm(200))).toEqual([]);
});

const truth: Setting = { speed: 3240, delay: 12e-6, gain: 0, steps: 10_000 };

test('a wrong setting shows a wrong path, by hand', () => {
  // 50 mm: 12 + 30.864198 us. Read with 3400 m/s and 11 us: 31.864198 x 3.4 / 2 = 54.169136 mm
  expect(shownPath(0.05, truth, { ...truth, speed: 3400, delay: 11e-6 }) * 1000).toBeCloseTo(54.169136, 5);
  expect(shownPath(0.05, truth, truth)).toBeCloseTo(0.05, 12);
});

test('each step finds the number that was set wrong on purpose', () => {
  for (const c of [0, 0.2, 0.49, 0.5, 0.7, 0.999]) {
    const wrong = mistaken(truth, [c, 1 - c, c, 1 - c]);
    expect(Math.abs(wrong.speed / truth.speed - 1)).toBeGreaterThan(0.019);
    expect(Math.abs(wrong.delay - truth.delay)).toBeGreaterThan(0.29e-6);
    expect(Math.abs(wrong.gain)).toBeGreaterThanOrEqual(4);
    expect(Math.abs(wrong.steps / truth.steps - 1)).toBeGreaterThan(0.029);

    const known = [0.0185, 0.0385] as const;
    const read = (set: Setting) => known.map((p) => shownPath(p, truth, set)) as [number, number];
    let set = { ...wrong, speed: speedFrom(known, read(wrong), wrong.speed) };
    expect(set.speed).toBeCloseTo(truth.speed, 6);
    set = { ...set, delay: delayFrom(known[0], read(set)[0], set) };
    expect(set.delay * 1e6).toBeCloseTo(truth.delay * 1e6, 6);
    read(set).forEach((p, i) => expect(p).toBeCloseTo(known[i] as number, 9));

    set = { ...set, gain: set.gain + gainFor(shownHeight(1, set)) };
    expect(set.gain).toBeCloseTo(0, 9);
    set = { ...set, steps: stepsFrom(0.1, shownWay(0.1, truth, set), set) };
    expect(set.steps).toBeCloseTo(truth.steps, 6);
  }
});

test('half the height needs 6.02 dB', () => expect(gainFor(0.4)).toBeCloseTo(6.0206, 4));
