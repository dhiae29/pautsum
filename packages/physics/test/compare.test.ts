import {
  defaultProject,
  EXTRAS,
  fromTemplate,
  LIBRARY,
  newGroup,
  withWeld,
  type Group,
  type Probe,
  type Project,
  type Weld,
} from '@ultrasim/core';
import { describe, expect, test, vi } from 'vitest';
import { compareTechniques, type TechniqueName } from '../src/index.ts';

vi.setConfig({ testTimeout: 120_000 });

const mm = (v: number) => v / 1000;
const array64 = LIBRARY.find((e) => e.record.name === 'Example array 5 MHz 64 elements')?.record as Probe;
/**
 * 64 elements, 1 mm apart, right on the part. The middle of elements 1 to 16 stands at x = -20 mm. It starts as TFM
 * with a small frame, because the spots of a full frame take seconds.
 */
const base: Group = {
  ...newGroup('1', { ...array64, pitch: mm(1), gap: null }),
  kind: 'tfm',
  frameLeft: mm(-1),
  frameRight: 0,
  frameTop: mm(9),
  frameBottom: mm(10),
  offset: mm(-36),
  first: 1,
  active: 16,
  angle: 45,
  angleFrom: 45,
  angleTo: 70,
  angleStep: 0.5,
  legFrom: 1,
  legTo: 1,
};
/** Plate of 20 mm, square weld 2 mm wide without caps. */
const project = (...groups: Group[]): Project => {
  const p = withWeld(defaultProject('T'), 'square');
  const weld = { ...p.weld, rootGap: mm(2), capHeight: 0, rootHeight: 0, hiLo: 0, haz: mm(10) } as Weld;
  return { ...p, weld, groups };
};
const of = (p: Project, name: TechniqueName) => {
  const row = compareTechniques(p).find((r) => r.technique === name);
  if (!row) throw new Error(name);
  return row;
};
const plain = project(base);
const before = structuredClone(plain);
/** One call takes seconds, so the tests share it. */
const rows = compareTechniques(plain);

describe('technique comparison', () => {
  test('one row for each technique, and the project stays as it was', () => {
    expect(rows.map((r) => r.technique)).toEqual(['tfm', 'linear', 'sector', 'compound']);
    expect(plain).toEqual(before);
  });

  // Linear: 64 - 16 + 1 = 49 places. Sector and compound: 25 / 0.5 + 1 = 51 angles. FMC: each of 16 elements fires once.
  test('beams and firings, by hand', () => {
    expect(rows.map((r) => r.beams)).toEqual([null, 49, 51, 51]);
    expect(rows.map((r) => r.firings)).toEqual([16, 49, 51, 51]);
    const two = compareTechniques(project(base, { ...base, name: '2', side: 'after' }));
    expect(two.map((r) => r.beams)).toEqual([null, 98, 102, 102]);
    expect(two.map((r) => r.firings)).toEqual([32, 98, 102, 102]);
  });

  // Weld: 2 x 20 = 40 mm2. Sector from x = -20: 24.94 of 40 (sum in beams.test.ts) = 62.4 %.
  // Linear and compound: the first beam runs at 45 degrees from x = -20 and cuts off the corner x < z - 20:
  // 1 x 1 / 2 = 0.5 of 40, so 98.75 %.
  test('coverage of the weld, by hand, within 1 percentage point', () => {
    const [tfm, linear, sector, compound] = rows.map((r) => r.coverage);
    expect(tfm).toBeNull();
    expect(Math.abs((linear as number) - 98.75)).toBeLessThan(1);
    expect(Math.abs((sector as number) - 62.4)).toBeLessThan(1);
    expect(Math.abs((compound as number) - 98.75)).toBeLessThan(1);
  });

  // Focus 10 mm deep: way 10 / cos a, aperture 16 cos a, wave 3240 / 5 MHz = 0.648 mm.
  // Width 0.886 x 0.648 x 10 / (16 cos2 a): 0.7177 mm at 45 degrees, 1.4353 mm at 60.
  test('smallest focus, by hand', () => {
    const p = project({ ...base, angle: 60, focusOn: 'depth', focus: mm(10) });
    expect(p.material.cT).toBe(3240);
    const [, linear, sector, compound] = compareTechniques(p).map((r) => r.focalSize);
    expect(sector).toBeCloseTo(0.71766e-3, 7);
    expect(compound).toBeCloseTo(0.71766e-3, 7);
    expect(linear).toBeCloseTo(1.43532e-3, 7);
  });

  test('no focus, or one under the back wall: no focal size', () => {
    const deep = compareTechniques(project({ ...base, focusOn: 'depth', focus: mm(30) }));
    for (const all of [rows, deep]) expect(all.slice(1).map((r) => r.focalSize)).toEqual([null, null, null]);
  });

  // Published size of S21: 32 elements, 0.6 mm apart, L waves, point 30 mm under the middle: 1.694 mm. That case has
  // elements of equal strength. Here they weigh as they hear, and the frame starts 0.5 mm higher (1.7 %).
  test('FMC: the smallest spot in a small frame at the place of S21, within 10 %', () => {
    const p = fromTemplate('plate', 'T');
    const middle = -(64 - 0.5) * 0.6 + 15.5 * 0.6;
    const group: Group = {
      ...newGroup('1', array64),
      kind: 'tfm',
      wave: 'L',
      paths: 'L-L',
      offset: 0,
      first: 1,
      active: 32,
      frameLeft: mm(middle - 0.5),
      frameRight: mm(middle + 0.5),
      frameTop: mm(29.5),
      frameBottom: mm(30.5),
    };
    const row = of(
      {
        ...p,
        part: { kind: 'plate', thickness: 0.2, width: 1 },
        weld: {
          kind: 'square',
          rootGap: 0,
          capHeight: 0,
          rootHeight: 0,
          hiLo: 0,
          haz: 0,
          capShape: 'round',
          ...EXTRAS,
        },
        groups: [group],
      },
      'tfm',
    );
    expect(row.firings).toBe(32);
    expect(Math.abs((row.focalSize as number) / 1.694e-3 - 1)).toBeLessThan(0.1);
  });

  // A sector group becomes FMC as in the app: all 64 elements, frame round the weld. A spot has a size, and with this
  // wide array the smallest one is under two of the longest waves here (0.648 mm).
  test('a sector group as FMC uses all elements and has a spot', () => {
    const row = of(project({ ...base, kind: 'sector' }), 'tfm');
    expect(row).toMatchObject({ beams: null, coverage: null, firings: 64 });
    expect(row.focalSize).toBeGreaterThan(0);
    expect(row.focalSize).toBeLessThan(1.296e-3);
  });

  test('what cannot be worked out is null, never 0', () => {
    const nothing = { beams: null, coverage: null, focalSize: null, firings: null };
    const round = LIBRARY.find((e) => e.record.name === 'Example probe 5 MHz 13 mm')?.record as Probe;
    for (const p of [project(), project(newGroup('1', round)), project({ ...base, probe: null })])
      for (const row of compareTechniques(p)) expect(row).toMatchObject(nothing);
    // Without a bandwidth there is no pulse, so no spot. The other numbers stay.
    const noPulse = { ...base, probe: { ...array64, pitch: mm(1), gap: null, bandwidth: null } };
    expect(of(project(noPulse), 'tfm')).toMatchObject({ focalSize: null, firings: 16 });
    // One place only: a single beam has no coverage (decision 45).
    expect(of(project({ ...base, active: 64 }), 'linear')).toMatchObject({ beams: 1, coverage: null });
  });
});
