import {
  defaultProject,
  sectionOf,
  withPart,
  type Part,
  type PartKind,
  type Point as Point2,
  type Project,
} from '@ultrasim/core';
import { describe, expect, test } from 'vitest';
import {
  DEG,
  delaysFrom,
  flatDelays,
  keptShare,
  metalOf,
  standAt,
  surfaceOf,
  throughSurface,
  trace,
  type Element,
  type Stand,
  type Surface,
} from '../src/index.ts';

const project = (kind: PartKind, values: object = {}): Project => {
  const p = withPart(defaultProject('T'), kind);
  return { ...p, part: { ...p.part, ...values } as Part };
};
const section = (kind: PartKind, values: object = {}) => sectionOf(project(kind, values));
const steel = { cL: 5920, cT: 3240 };
const ray = (from: Point2, angle: number, legs: number) => ({
  from,
  dir: [Math.sin(angle * DEG), Math.cos(angle * DEG)] as const,
  wave: 'T' as const,
  legs,
  ...steel,
});
const mm = (p: readonly number[]) => p.map((v) => expect.closeTo(v / 1e3, 9));

// 20 mm wall, 45 degrees from x = -60: down at -40, up at -20, down again at 0 through the weld.
test('45 degrees in a plate goes from wall to wall', () => {
  const legs = trace(metalOf(section('plate')), ray([-0.06, 0], 45, 2));
  expect(legs.map((l) => l.b)).toEqual([mm([-40, 20]), mm([-20, 0])]);
  expect(legs.map((l) => l.end)).toEqual(['back', 'scan']);
  expect(legs[0]?.length).toBeCloseTo(0.02 * Math.SQRT2, 9);
  expect(legs[0]?.angle).toBeCloseTo(45, 9);
});

test('a weld that is ground flush throws the sound back like the plate', () => {
  const p = project('plate', { thickness: 0.04 });
  const flush = { ...p, weld: { ...p.weld, capHeight: 0, rootHeight: 0 } } as Project;
  const down = [Math.SQRT1_2, Math.SQRT1_2] as const;
  const ray = { from: [-0.04, 0] as const, dir: down, wave: 'T' as const, cL: 5920, cT: 3240, legs: 2 };
  const [one, two] = trace(metalOf(sectionOf(flush)), ray);
  expect(one?.b).toEqual([expect.closeTo(0, 9), expect.closeTo(0.04, 9)]);
  expect(two?.b).toEqual([expect.closeTo(0.04, 9), expect.closeTo(0, 9)]);
});

test('a shear wave that changes at the back wall: asin(5920 / 3240 sin 30) = 66.005 degrees', () => {
  const [, second] = trace(metalOf(section('plate')), { ...ray([-0.09, 0], 30, 2), waves: ['T', 'L'] });
  const [a, b] = [second?.a, second?.b] as [Point2, Point2];
  expect(Math.atan2(b[0] - a[0], a[1] - b[1]) / DEG).toBeCloseTo(66.005, 3);
  // Beyond 33.18 degrees there is no such wave.
  expect(trace(metalOf(section('plate')), { ...ray([-0.09, 0], 34, 2), waves: ['T', 'L'] })).toHaveLength(1);
});

// Turned by 30 degrees at 60 degrees in steel: forwards 20 tan 60 cos 30 = 30 mm, real way 40 mm.
test('a turned probe: shorter on the drawing, the same real way', () => {
  const c = 3240;
  const [x, z] = [Math.sin(60 * DEG) * Math.cos(30 * DEG), Math.cos(60 * DEG)];
  const n = Math.hypot(x, z);
  const across = (Math.sin(60 * DEG) * Math.sin(30 * DEG)) / c;
  const [leg] = trace(metalOf(section('plate')), {
    ...ray([-0.09, 0], 0, 1),
    dir: [x / n, z / n],
    across,
  });
  expect(leg?.b).toEqual(mm([-60, 20]));
  expect(leg?.length).toBeCloseTo(0.04, 9);
  expect(leg?.angle).toBeCloseTo(60, 9);
});

// Pipe of 508 mm: a ray at 45 degrees to the radius meets the bore when sin(i) = R / r sin 45 = 254 / 241.3 x 0.70711
test('in a pipe the angle at the bore is larger', () => {
  const s = section('pipe-long', { od: 0.508, thickness: 0.0127, width: 0.4 });
  const at = standAt(surfaceOf(s, 'top') as Surface, -0.1);
  expect(at.radius).toBeCloseTo(0.254, 9);
  const dir = [0, 1].map((i) => (at.ahead[i as 0] + at.into[i as 0]) / Math.SQRT2) as unknown as Point2;
  const [leg] = trace(metalOf(s), { ...ray([0, 0], 0, 1), from: at.p, dir });
  expect(leg?.angle).toBeCloseTo(Math.asin((254 / 241.3) * Math.SQRT1_2) / DEG, 6);
});

test('share that stays shear at a wall: all at 45 degrees, 8.7 % at 25 degrees', () => {
  expect(keptShare('T', 45, 5920, 3240)).toBeCloseTo(1, 9);
  expect(keptShare('T', 25, 5920, 3240)).toBeCloseTo(0.29454 ** 2, 4);
});

describe('surfaces', () => {
  test('plate: distances from the weld centre, and no standing on the cap', () => {
    const top = surfaceOf(section('plate'), 'top') as Surface;
    expect(standAt(top, -0.05)).toMatchObject({ p: mm([-50, 0]), on: true, radius: 0 });
    expect(standAt(top, 0.005).on).toBe(false);
    const below = standAt(surfaceOf(section('plate'), 'bottom') as Surface, 0.05);
    expect(below).toMatchObject({ p: mm([50, 20]), on: true });
    expect(below.into[1]).toBeCloseTo(-1, 12);
    expect(surfaceOf(section('plate'), 'left')).toBeNull();
  });
  test('pipe: along the curve', () => {
    const top = surfaceOf(section('pipe-long', { od: 0.508 }), 'top') as Surface;
    const at = standAt(top, 0.0635); // a quarter radian
    expect(at.p).toEqual([
      expect.closeTo(0.254 * Math.sin(0.25), 9),
      expect.closeTo(0.254 * (1 - Math.cos(0.25)), 9),
    ]);
    expect(at.into).toEqual([expect.closeTo(-Math.sin(0.25), 9), expect.closeTo(Math.cos(0.25), 9)]);
  });
  test('bolt: only its ends', () => {
    const s = section('bolt');
    expect(surfaceOf(s, 'top')).toBeNull();
    const end = standAt(surfaceOf(s, 'left') as Surface, 0);
    expect(end.p).toEqual(mm([-30, 24]));
    expect(end.into[0]).toBeCloseTo(1, 12);
    expect(standAt(surfaceOf(s, 'right') as Surface, 0).into[0]).toBeCloseTo(-1, 12);
  });
  test('every component that can be scanned has a surface, and its metal side is right', () => {
    for (const kind of [
      'plate',
      'counterbore',
      'taper',
      't-joint',
      'y-joint',
      'k-joint',
      'lap-joint',
      'nozzle-set-on',
      'nozzle-set-in',
      'shaft',
      'stud',
      'flange',
      'forging',
    ] as const) {
      const s = section(kind);
      let count = 0;
      for (const face of ['top', 'bottom', 'left', 'right'] as const) {
        const surface = surfaceOf(s, face);
        for (const p of surface?.pieces ?? []) {
          const { p: at, into } = standAt(surface as Surface, (p.s0 + p.s1) / 2);
          const legs = trace(metalOf(s), { ...ray(at, 0, 1), dir: into });
          expect(legs[0]?.length, `${kind} ${face}`).toBeGreaterThan(1e-3);
          count++;
        }
      }
      expect(count, kind).toBeGreaterThan(0);
    }
  });
});

// Decision 106: the gap between the plates is air. Plates of 12 mm, legs of 8 mm, overlap from x = 0 to 40, no root gap.
describe('lap joint: sound changes plate through weld metal only', () => {
  const metal = metalOf(section('lap-joint'));
  const go = (x: number, z: number, dx: number, dz: number, legs = 1) => {
    const l = Math.hypot(dx, dz);
    return trace(metal, { ...ray([x / 1000, z / 1000], 0, legs), dir: [dx / l, dz / l] });
  };
  const end = (legs: ReturnType<typeof go>, i = 0) => legs[i]?.b.map((v) => v * 1000);
  test('straight down in the overlap: back from the contact face, both ways', () => {
    expect(end(go(20, -12, 0, 1))).toEqual([expect.closeTo(20, 9), expect.closeTo(0, 9)]);
    expect(end(go(20, 12, 0, -1))).toEqual([expect.closeTo(20, 9), expect.closeTo(0, 9)]);
    // The next leg stays in the plate it came from.
    expect(end(go(20, -12, 0, 1, 2), 1)).toEqual([expect.closeTo(20, 9), expect.closeTo(-12, 9)]);
  });
  // 45 degrees up from the back wall. From x = -16 it meets z = 0 at -4, on the leg, passes x = 0 at z = -4, on the other
  // leg, and ends on top of the upper plate at x = 8. From x = -8 it meets z = 0 at 4, beside the weld, and turns back.
  test('through the fillet into the upper plate, but not beside it', () => {
    expect(end(go(-16, 12, 1, -1))).toEqual([expect.closeTo(8, 9), expect.closeTo(-12, 9)]);
    expect(end(go(-8, 12, 1, -1))).toEqual([expect.closeTo(4, 9), expect.closeTo(0, 9)]);
  });
});

describe('delay laws', () => {
  const row = (n: number, pitch: number, angle = 0, h = 0): Element[] =>
    Array.from({ length: n }, (_, i) => [
      i * pitch * Math.cos(angle * DEG),
      h + i * pitch * Math.sin(angle * DEG),
    ]);
  const ns = (d: number[]) => d.map((v) => +(v * 1e9).toFixed(4));

  test('R14: one step of steering', () => {
    const step = (angle: number, c: number) => {
      const d = flatDelays(row(2, 0.6e-3), angle, null, c, c);
      return Math.abs((d[1] as number) - (d[0] as number)) * 1e9;
    };
    expect(step(45, 3240)).toBeCloseTo(130.946, 2);
    expect(step(30, 5920)).toBeCloseTo(50.676, 2);
  });
  test('R15: 16 elements, straight down, focus at 20 mm', () => {
    const d = ns(flatDelays(row(16, 0.6e-3), 0, [4.5e-3, 20e-3], 5920, 5920));
    const half = [0, 20.83, 38.78, 53.81, 65.89, 74.97, 81.04, 84.08];
    [...half, ...half.slice().reverse()].forEach((v, i) =>
      expect(Math.abs((d[i] as number) - v)).toBeLessThan(0.01),
    );
  });
  test('R16: through a 36 degree wedge', () => {
    const d = ns(flatDelays(row(16, 0.6e-3, 36, 8e-3), 55, [47.1402e-3, 25e-3], 2337, 3240));
    [0, 8.4, 15.8, 22.2, 27.6, 31.9, 35.2, 37.3, 38.3, 38.1, 36.7, 34.0, 30.1, 24.9, 18.4, 10.5].forEach(
      (v, i) => expect(Math.abs((d[i] as number) - v)).toBeLessThan(0.1),
    );
  });
  /** A steel cylinder of 50 mm radius with its top at 0. */
  const cylinder = (s: number): Stand => {
    const [x, z] = [Math.sin(s / 0.05), Math.cos(s / 0.05)];
    return { p: [0.05 * x, 0.05 * (1 - z)], ahead: [z, x], into: [-x, z], radius: 0.05, on: true };
  };
  test('R17: water to a steel cylinder of 50 mm radius', () => {
    const found = throughSurface(cylinder, [0.004, -0.01], { to: [-0.003, 0.02] }, 1480, 5920, -0.02, 0.02);
    expect(found.time * 1e6).toBeCloseTo(10.36261, 4);
    expect(found.s / 0.05 / DEG).toBeCloseTo(3.26634, 3);
  });
  test('a curved surface with a large radius gives the delays of a flat one', () => {
    const flat = surfaceOf(section('pipe-long', { od: 10, thickness: 0.02 }), 'top') as Surface;
    const angle = 60;
    const along: Point2 = [Math.sin(angle * DEG), Math.cos(angle * DEG)];
    const elements = row(16, 0.6e-3, 36, 8e-3);
    const through = (aim: { to: Point2 } | { along: Point2 }) =>
      delaysFrom(
        elements.map(
          ([x, h]) =>
            throughSurface((s) => standAt(flat, s), [x - 0.015, -h], aim, 2337, 3240, -0.06, 0.06).time,
        ),
      );
    const expected = flatDelays(elements, angle, null, 2337, 3240);
    // 5 m radius: 40 mm away the surface is 0.16 mm lower, which shifts all delays by less than 15 ns.
    through({ along }).forEach((v, i) =>
      expect(Math.abs(v - (expected[i] as number)) * 1e9).toBeLessThan(15),
    );
  });
  test('delays agree with a plain search along the surface within 1 ns', () => {
    const [c1, c2] = [2337, 3240];
    for (const [angle, focus] of [
      [45, [30e-3, 15e-3]],
      [70, [60e-3, 12e-3]],
      [55, [35e-3, 40e-3]],
    ] as const) {
      const elements = row(32, 0.5e-3, 36, 6e-3);
      const times = elements.map(([x, h]) => {
        let best = Infinity;
        for (let s = -0.02; s < 0.09; s += 2e-6)
          best = Math.min(best, Math.hypot(s - x, h) / c1 + Math.hypot(focus[0] - s, focus[1]) / c2);
        return best;
      });
      const search = delaysFrom(times);
      flatDelays(elements, angle, focus, c1, c2).forEach((d, i) =>
        expect(Math.abs(d - (search[i] as number)) * 1e9).toBeLessThan(0.01),
      );
      const bent = delaysFrom(
        elements.map(([x, h]) => {
          let time = Infinity;
          for (let s = -0.02; s < 0.03; s += 2e-6) {
            const { p } = cylinder(s);
            const to = [0.012, 0.015] as const;
            time = Math.min(
              time,
              Math.hypot(p[0] - x + 0.01, p[1] + h) / c1 + Math.hypot(to[0] - p[0], to[1] - p[1]) / c2,
            );
          }
          return time;
        }),
      );
      const solved = delaysFrom(
        elements.map(
          ([x, h]) =>
            throughSurface(cylinder, [x - 0.01, -h], { to: [0.012, 0.015] }, c1, c2, -0.02, 0.03).time,
        ),
      );
      solved.forEach((d, i) => expect(Math.abs(d - (bent[i] as number)) * 1e9).toBeLessThan(0.01));
    }
  });
});
