import {
  defaultProject,
  LIBRARY,
  newGroup,
  sectionOf,
  withPart,
  withWeld,
  type Group,
  type Part,
  type PartKind,
  type Probe,
  type Project,
  type Wedge,
  type WeldKind,
  type Weld,
} from '@ultrasim/core';
import { describe, expect, test } from 'vitest';
import {
  coverageOf,
  DEG,
  delaysFrom,
  delaysOf,
  planGroup,
  readBeam,
  standAt,
  surfaceOf,
  type Beam,
  type GroupPlan,
  type Surface,
} from '../src/index.ts';

const record = <T>(name: string) => LIBRARY.find((e) => e.record.name === name)?.record as T;
const array64 = record<Probe>('Example array 5 MHz 64 elements');
const wedge64 = record<Wedge>('Example wedge 55° shear for 64 elements');
const round = record<Probe>('Example probe 5 MHz 13 mm');
const tofd = record<Probe>('Example TOFD probe 5 MHz 6 mm');
const mm = (v: number) => v / 1000;

function project(
  groups: Group[],
  {
    part = 'plate',
    size = {},
    weld = 'square',
    shape = {},
  }: { part?: PartKind; size?: object; weld?: WeldKind; shape?: object } = {},
): Project {
  let p = withPart(defaultProject('T'), part);
  p = { ...p, part: { ...p.part, ...size } as Part };
  p = withWeld(p, weld);
  return { ...p, weld: { ...(p.weld as Weld), ...shape } as Weld, groups };
}
const only = (p: Project) => planGroup(p, p.groups[0] as Group);
const on = (g: Group, change: Partial<Group>): Group => ({ ...g, ...change });

describe('sector', () => {
  const g = on(newGroup('1', array64, wedge64), { offset: mm(10), first: 1, active: 16 });
  // Middle of elements 1 to 16: 7.5 pitches up the 36 degree slope. Front of the wedge at -10 mm.
  test('place of a beam, by hand', () => {
    const pitch = array64.pitch as number;
    const [x, h] = [
      7.5 * pitch * Math.cos(36 * DEG),
      (wedge64.height as number) + 7.5 * pitch * Math.sin(36 * DEG),
    ];
    const beam = only(project([g])).beams.find((b) => b.angle === 55) as Beam;
    const inWedge = Math.asin((Math.sin(55 * DEG) * 2337) / 3240);
    expect(beam.s).toBeCloseTo(-mm(10) - (wedge64.front as number) + x + h * Math.tan(inWedge), 9);
    expect(beam.wedgePath).toBeCloseTo(h / Math.cos(inWedge), 9);
    expect(beam.legs).toHaveLength(2);
    expect(beam.legs[0]?.angle).toBeCloseTo(55, 6);
    expect(beam.size).toBeCloseTo(
      (16 * pitch * Math.cos(inWedge - 36 * DEG) * Math.cos(55 * DEG)) / Math.cos(inWedge),
      9,
    );
  });
  test('from the other side everything is mirrored', () => {
    const a = only(project([g])).beams;
    const b = only(project([on(g, { side: 'after' })])).beams;
    b.forEach((beam, i) => {
      expect(beam.entry[0]).toBeCloseTo(-(a[i] as Beam).entry[0], 9);
      expect(beam.legs[1]?.b[0]).toBeCloseTo(-((a[i] as Beam).legs[1]?.b[0] as number), 9);
    });
  });
  test('26 angles from 45 to 70, and no beam that the wedge cannot make', () => {
    expect(only(project([g])).beams).toHaveLength(26);
    const steep = only(project([on(g, { wave: 'L', angleFrom: 80, angleTo: 89, angleStep: 3 })]));
    expect(
      steep.beams.length + steep.trouble.reduce((n, t) => n + (t.code === 'noWave' ? t.count : 0), 0),
    ).toBe(4);
  });
  test.each([
    ['flat', project([on(g, { focusOn: 'path', focus: mm(30) })])],
    [
      'curved',
      project([on(g, { focusOn: 'path', focus: mm(30) })], {
        part: 'pipe-long',
        size: { od: mm(400), thickness: mm(20), width: mm(300) },
      }),
    ],
  ])('delays on a %s part agree with a plain search, within 1 ns', (_, p) => {
    const group = p.groups[0] as Group;
    const plan = only(p);
    const surface = surfaceOf(sectionOf(p), 'top') as Surface;
    for (const angle of [45, 60, 70]) {
      const beam = plan.beams.find((b) => b.angle === angle) as Beam;
      const leg = beam.legs[0] as Beam['legs'][number];
      const t = mm(30) / Math.hypot(leg.b[0] - leg.a[0], leg.b[1] - leg.a[1]);
      const focus = [leg.a[0] + (leg.b[0] - leg.a[0]) * t, leg.a[1] + (leg.b[1] - leg.a[1]) * t] as const;
      const times = (plan.shapes[0]?.elements ?? []).slice(0, 16).map(([x, z]) => {
        let best = Infinity;
        for (let s = beam.s - 0.03; s < beam.s + 0.03; s += 1e-5) {
          const { p: at } = standAt(surface, s);
          best = Math.min(
            best,
            Math.hypot(at[0] - x, at[1] - z) / 2337 + Math.hypot(focus[0] - at[0], focus[1] - at[1]) / 3240,
          );
        }
        return best;
      });
      const search = delaysFrom(times);
      const delays = delaysOf(p, group, beam) as number[];
      expect(delays).toHaveLength(16);
      delays.forEach((d, i) =>
        expect(Math.abs(d - (search[i] as number)) * 1e9, `${angle} ${i}`).toBeLessThan(1),
      );
    }
  });
});

test('linear scan: 64 elements, 16 at a time, one by one: 49 beams, one pitch apart', () => {
  const { beams } = only(
    project([on(newGroup('1', array64), { kind: 'linear', active: 16, step: 1, angle: 45 })]),
  );
  expect(beams).toHaveLength(49);
  expect((beams[1] as Beam).s - (beams[0] as Beam).s).toBeCloseTo(array64.pitch as number, 9);
});

test('compound scan: low angles from the back, high angles from the front', () => {
  const { beams } = only(project([on(newGroup('1', array64, wedge64), { kind: 'compound', active: 16 })]));
  expect(beams[0]?.elements).toEqual([1, 16]);
  expect(beams.at(-1)?.elements).toEqual([49, 64]);
});

test('a single probe: angle from its own wedge, and places while it moves', () => {
  const wedge = record<Wedge>('Example wedge 60° shear for a 13 mm probe');
  const plan = only(project([on(newGroup('1', round, wedge), { travel: mm(20) })]));
  expect(plan.beams[0]?.angle).toBeCloseTo(59.89, 1);
  expect(plan.beams).toHaveLength(11);
  expect((plan.beams[0] as Beam).s - (plan.beams[10] as Beam).s).toBeCloseTo(mm(20), 9);
});

// Example wedge 20 degrees, 2337 m/s: asin(sin 20 x 5920 / 2337) = 60.05. In the wedge w = 0.4674 mm, half angle
// asin(0.7051 x 0.4674 / 6) = 3.149: from 16.851 to 23.149 degrees, in steel 47.25 to 84.79.
test('TOFD: both exit points at half the distance, and the cone by hand', () => {
  const wedge = record<Wedge>('Example TOFD wedge 60° for a 6 mm probe');
  const plan = only(project([on(newGroup('1', tofd, wedge), { pcs: mm(58), offset: 0 })]));
  expect(plan.beams.map((b) => b.s)).toEqual([expect.closeTo(-0.029, 9), expect.closeTo(0.029, 9)]);
  expect(plan.beams[0]?.angle).toBeCloseTo(60.05, 1);
  expect(plan.cone?.low).toBeCloseTo(47.25, 1);
  expect(plan.cone?.high).toBeCloseTo(84.79, 1);
});

test('tandem on a square face: 2 (T - d) tan(angle) between the probes', () => {
  const plan = only(
    project([on(newGroup('1', round), { kind: 'tandem', angle: 45, depth: mm(6), offset: 0 })]),
  );
  expect(plan.zone).toEqual([expect.closeTo(-mm(1), 6), expect.closeTo(mm(6), 9)]);
  const [a, b] = plan.beams as [Beam, Beam];
  expect(Math.abs(a.s - b.s)).toBeCloseTo(2 * mm(14), 6);
  expect(b.s).toBeCloseTo(-mm(1) - mm(6), 6);
});

test('what is missing is said, not guessed', () => {
  const p = project([newGroup('1', array64, { ...wedge64, height: null })]);
  expect(only(p)).toMatchObject({ beams: [], trouble: [{ code: 'needs', fields: ['wedge.height'] }] });
  expect(only(project([newGroup('1')])).trouble).toEqual([{ code: 'noProbe' }]);
  const near = only(project([on(newGroup('1', array64, wedge64), { offset: 0 })]));
  expect(near.trouble).toContainEqual({ code: 'overCap' });
});

// Square weld, gap 2 mm, flush, 10 mm HAZ on each side, plate 20 mm: weld x from -1 to 1, HAZ from 1 to 11.
describe('coverage against sums by hand, within 1 percentage point', () => {
  const flush = {
    weld: 'square',
    shape: { rootGap: mm(2), capHeight: 0, rootHeight: 0, hiLo: 0, haz: mm(10) },
  } as const;
  const contact: Probe = { ...array64, pitch: mm(1), gap: null };
  const base = on(newGroup('1', contact), { active: 16, legFrom: 1, legTo: 1 });
  const cover = (g: Group, more = {}) => {
    const p = project([g], { ...flush, ...more });
    const c = coverageOf(p, [only(p)]);
    return c ? { weld: c.weld * 100, haz: (c.haz ?? 0) * 100, c } : null;
  };
  const near = (value: number) => ({
    asymmetricMatch: (v: number) => Math.abs(v - value) < 1,
    toString: () => `${value} ± 1`,
  });

  test('straight down, up to the weld centre: one half', () => {
    const g = on(base, { kind: 'linear', wave: 'L', angle: 0, offset: -mm(8) });
    expect(cover(g)).toMatchObject({ weld: near(50), haz: near(50) });
  });
  // Entry at x = -20. With u = x + 20: between u / tan 70 and u / tan 45.
  // Left: 0.63603 (19^2 - 9^2) / 2 = 89.04. Right: 200 - 0.36397 (31^2 - 21^2) / 2 = 105.37. Of 400: 48.6 %.
  // Weld, u from 19 to 21: 19.5 + 20 - 0.36397 x 40 = 24.94 of 40: 62.4 %.
  test('sector from 45 to 70 degrees, first leg', () => {
    const g = on(base, { first: 49, angleFrom: 45, angleTo: 70, offset: mm(12) });
    expect(cover(g)).toMatchObject({ weld: near(62.4), haz: near(48.6) });
  });
  // Entry from -78 to -30. Second leg: x + z from -38 to 10. Weld 20 of 40. Left 159.5, right 40.5 of 400.
  test('linear scan at 45 degrees, after one skip', () => {
    const g = on(base, { kind: 'linear', angle: 45, offset: mm(22), legTo: 2 });
    expect(cover(g)).toMatchObject({ weld: near(50), haz: near(50) });
  });
  // 4 elements, w = 1.184 mm: the beam is 0.886 x 1.184 s / 4 = 0.26226 s wide. Beams 2 mm apart: closed from 7.626 mm.
  test('beams that are too far apart leave a gap', () => {
    const g = on(base, { kind: 'linear', wave: 'L', angle: 0, active: 4, step: 2, offset: -mm(30) });
    expect(cover(g)).toMatchObject({ weld: near(61.87), haz: near(61.87) });
  });
  // D 3 mm, no wedge: cone 60 -+ 16.16 degrees. Pulse 1.6085 / 3 MHz = 0.5362 us: 1.587 mm of half way.
  // near sqrt(30.4546^2 - 28.8675^2) = 9.703, far sqrt(36.6010^2 - 28.8675^2) = 22.500: 12.797 of 25 mm = 51.2 %
  test('TOFD: between the two dead zones', () => {
    const probe: Probe = { ...tofd, diameter: mm(3), bandwidth: 0.6 };
    const g = on(newGroup('1', probe), { pcs: mm(57.735), angle: 60, offset: 0 });
    expect(cover(g, { size: { thickness: mm(25) } })).toMatchObject({ weld: near(51.2) });
    const unknown = cover(on(g, { probe: { ...probe, bandwidth: null } }));
    expect(unknown).toMatchObject({ weld: 0, c: { skipped: [{ group: 0, why: 'noPulse' }] } });
  });
  // 60 degrees on a face that stands straight: 30 degrees from square. On a 30 degree bevel, first leg: 60 + 30 = 90 - 0.
  test('angle on the fusion face', () => {
    const straight = cover(on(base, { kind: 'linear', angle: 60, offset: mm(0), legTo: 2 }));
    for (const a of straight?.c.faces[0]?.angles.filter((v) => v !== null) ?? [])
      expect(a).toBeCloseTo(30, 6);
    const v = cover(on(base, { kind: 'linear', angle: 60, offset: mm(15), legTo: 2 }), {
      weld: 'single-v',
      shape: { bevel: 30 },
    });
    const best = v?.c.faces.flatMap((f) => f.angles.filter((a): a is number => a !== null)) ?? [];
    expect(Math.min(...best)).toBeCloseTo(0, 6);
  });
});

test('every component, weld and face: plans without a crash', () => {
  const g = newGroup('1', array64, wedge64);
  for (const part of [
    'plate',
    'pipe-girth',
    'pipe-long',
    'counterbore',
    'taper',
    't-joint',
    'lap-joint',
    'nozzle-set-on',
    'shaft',
    'bolt',
    'flange',
    'forging',
  ] as const)
    for (const face of ['top', 'bottom', 'left', 'right'] as const) {
      const p = { ...withPart(defaultProject('T'), part), groups: [on(g, { face })] };
      const plan = only(p);
      for (const b of plan.beams)
        for (const l of b.legs) expect(Number.isFinite(l.length + l.angle), `${part} ${face}`).toBe(true);
      coverageOf(p, [plan]);
    }
});

test('eight groups are fast enough to drag', () => {
  const g = newGroup('1', array64, wedge64);
  const p = project(
    Array.from({ length: 8 }, (_, i) => on(g, { offset: mm(10 + i) })),
    { weld: 'single-v' },
  );
  const run = () => p.groups.map((x) => planGroup(p, x));
  for (let i = 0; i < 5; i++) coverageOf(p, run());
  const t = performance.now();
  const plans = run();
  const a = performance.now();
  coverageOf(p, plans);
  // Far above what it takes (2 ms and 60 ms), so that only a real fault is found on a busy computer.
  expect(a - t).toBeLessThan(16);
  expect(performance.now() - a).toBeLessThan(1000);
});

// Leg 1 from (0, 0) to (20, 20) mm as T, leg 2 back up to (40, 0) as L. Each leg is 20 √2 = 28.2843 mm.
describe('the place under the pointer', () => {
  const leg = (a: [number, number], b: [number, number], wave: 'L' | 'T') =>
    ({ a: a.map(mm), b: b.map(mm), wave, length: mm(20 * Math.SQRT2) }) as unknown as Beam['legs'][number];
  const bent = { legs: [leg([0, 0], [20, 20], 'T'), leg([20, 20], [40, 0], 'L')] };
  const beside = { legs: [leg([2, 0], [22, 20], 'T')] };
  const plan = { beams: [bent, beside] } as unknown as GroupPlan;
  const steel = { cL: 5920, cT: 3240 };
  const at = (
    x: number,
    z: number,
    room: number,
    chosen: number,
    speeds: Parameters<typeof readBeam>[1] = steel,
  ) => readBeam(plan, speeds, [mm(x), mm(z)], mm(room), chosen);
  test('path and time, each leg at its own speed', () => {
    // Half of leg 2: 28.2843 + 14.1421 mm; 28.2843 / 3.24 + 14.1421 / 5.92 = 11.1186 µs.
    const found = at(30, 10, 1, 1);
    expect(found).toMatchObject({ beam: 0, leg: 1 });
    expect(found?.path).toBeCloseTo(mm(42.4264), 7);
    expect((found?.time ?? 0) * 1e6).toBeCloseTo(11.1186, 3);
  });
  test('the nearest beam, but the chosen one when it is near enough', () => {
    expect(at(10, 10, 3, 0)?.beam).toBe(0);
    expect(at(10, 10, 3, 1)?.beam).toBe(1);
    expect(at(10, 10, 1, 1)?.beam).toBe(0);
  });
  test('nothing near: null. A missing speed: no time, but a path', () => {
    expect(at(30, 0, 2, 0)).toBeNull();
    expect(at(30, 10, 1, 0, { cL: null, cT: 3240 })).toMatchObject({ time: null });
    expect(at(30, 10, 1, 0, { cL: null, cT: 3240 })?.path).toBeCloseTo(mm(42.4264), 7);
  });
  test('a turned probe: the real length, not the one on the drawing', () => {
    const g = on(newGroup('1', array64, wedge64), { skew: 20 });
    const p = project([g]);
    const beam = only(p).beams[0] as Beam;
    const { a, b, length } = beam.legs[0] as Beam['legs'][number];
    const half = readBeam(only(p), p.material, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 1e-6, 0);
    expect(half?.path).toBeCloseTo(length / 2, 9);
  });
});
