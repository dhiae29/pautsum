/* eslint-disable @typescript-eslint/no-non-null-assertion -- places that the test itself put there */
import {
  fromTemplate,
  LIBRARY,
  newGroup,
  type Group,
  type Probe,
  type Project,
  type Wedge,
} from '@ultrasim/core';
import { describe, expect, it, vi } from 'vitest';
import { mul } from '../src/complex.ts';
import { acrossAt, arriving, fansOf, fieldAt } from '../src/beams/field.ts';
import {
  atInterface,
  beam3d,
  depths3,
  field3d,
  planGroup,
  stationsOf,
  type Beam3,
  type Layers,
  type Pieces,
} from '../src/index.ts';

vi.setConfig({ testTimeout: 60_000 });

const dB = (a: number, b: number) => 20 * Math.log10(a / b);

/** A round face as rings of small pieces. */
function disc(radius: number, h: number, rings: number): Pieces {
  const at: number[] = [];
  for (let i = 0; i < rings; i++) {
    const r = ((i + 0.5) * radius) / rings;
    const n = Math.ceil((2 * Math.PI * r) / (radius / rings));
    for (let j = 0; j < n; j++) {
      const turn = (2 * Math.PI * j) / n;
      at.push(r * Math.cos(turn), r * Math.sin(turn), h, (2 * Math.PI * r * (radius / rings)) / n);
    }
  }
  return {
    at: Float64Array.from(at),
    element: new Int32Array(at.length / 4),
    sides: [
      [0, 0, 0],
      [0, 0, 0],
    ],
  };
}
const water = { rho: 1000, cL: 1480, cT: 0 };
const steel = { rho: 7850, cL: 5920, cT: 3240 };
const layers = (l: Partial<Layers>): Layers => ({
  above: water,
  part: steel,
  wave: 'L',
  wall: null,
  foot: null,
  loss: null,
  ...l,
});

describe('small pieces of a face, through a flat surface', () => {
  it('V3D1: one fluid on both sides gives the closed form on the axis of a round probe', () => {
    // O'Neil 1949, flat case: |p| = 2 |sin(k (sqrt(z^2 + a^2) - z) / 2)|. Here z is the whole way.
    const [a, f, h] = [5e-3, 2e6, 4e-3];
    const k = (2 * Math.PI * f) / water.cL;
    const fluid = layers({ part: { ...water, cT: 1e-3 } });
    for (const z of [10e-3, 25e-3, 40e-3, 80e-3]) {
      const [got] = field3d(disc(a, h, 50), fluid, [0], [1], f, Float64Array.of(0, 0, z - h));
      const want = 2 * Math.abs(Math.sin((k * (Math.hypot(z, a) - z)) / 2));
      expect(got).toBeCloseTo(want, 1.5);
    }
  });

  it('V3D2: far behind water and steel, it is the piston at the water path plus steel path x speed ratio', () => {
    // On the axis every ray is almost straight: the steel counts as c2 / c1 times as much water, and the pressure
    // passes with the coefficient for straight down.
    const [a, f, h, z] = [3e-3, 2e6, 30e-3, 40e-3];
    const [got] = field3d(disc(a, h, 40), layers({}), [0], [1], f, Float64Array.of(0, 0, z));
    const way = h + (z * steel.cL) / water.cL;
    const k = (2 * Math.PI * f) / water.cL;
    const T = Math.hypot(...atInterface(water, steel, 'L', 0).amplitude.TL);
    expect(dB(got as number, 2 * T * Math.sin((k * (Math.hypot(way, a) - way)) / 2))).toBeCloseTo(0, 1);
  });

  it('V3D3: a deeper place after the far wall is the same as with one thick part, straight down', () => {
    // Straight down a free wall sends everything back.
    const at = Float64Array.of(0, 0, 30e-3);
    const [thick] = field3d(disc(3e-3, 20e-3, 30), layers({}), [0], [1], 2e6, at);
    const [folded] = field3d(disc(3e-3, 20e-3, 30), layers({ wall: 20e-3 }), [0], [1], 2e6, at);
    expect(dB(folded as number, thick as number)).toBeCloseTo(0, 1);
  });

  it('loss takes its dB from the way in the part', () => {
    const at = Float64Array.of(0, 0, 50e-3);
    const run = (loss: Layers['loss']) =>
      field3d(disc(1e-3, 20e-3, 10), layers({ loss }), [0], [1], 2e6, at)[0];
    expect(dB(run([10, 0]) as number, run(null) as number)).toBeCloseTo(-10 * 2 * 0.05, 2);
  });
});

/** A flat plate with one group. */
function plate(change: Partial<Group>, thickness = 40e-3): Project {
  const p = fromTemplate('plate', 'T');
  return {
    ...p,
    part: { ...p.part, thickness, width: 1.5 } as Project['part'],
    groups: [{ ...(p.groups[0] as Group), ...change }],
  };
}
const turned = (p: Project, steer: number): Project => ({
  ...p,
  groups: [{ ...(p.groups[0] as Group), steer }],
});
const run = (p: Project, ask: { beam?: number; depth?: number }): Beam3 => {
  const g = p.groups[0] as Group;
  const b = beam3d(p, g, planGroup(p, g), { beam: 0, depth: 25e-3, ...ask });
  if (typeof b === 'string') throw new Error(b);
  return b;
};

describe('a beam of the plan', () => {
  it('V3D4: agrees with the field in the plane of the drawing, along the beam and beside it', () => {
    const p = plate({ angleFrom: 55, angleTo: 55, focusOn: 'none' });
    const g = p.groups[0] as Group;
    const plan = planGroup(p, g);
    const s = stationsOf(p, g, plan);
    if (typeof s === 'string') throw new Error(s);
    const { tx, shots } = s.stations[0]!;
    const beam = plan.beams[0]!;
    const fans = fansOf(tx, ['T']);
    const half = tx.strips[0]!.half;
    const f = 5e6;
    const flat = (x: number, y: number, z: number) => {
      const a = fieldAt(
        tx,
        arriving(tx, fans, 0, [beam.entry[0] + beam.way * x, beam.entry[1] + z]),
        shots[0]!.tx,
        Float64Array.of(f),
      )!;
      return Math.hypot(...mul([a.re[0]!, a.im[0]!], acrossAt(tx, half, a.across, f, y)));
    };
    const b = run(p, { depth: 25e-3 });
    const { level } = b;
    const at = (x: number, y: number) => {
      const i = Math.round((x - level.x0) / level.dx);
      const j = Math.round((y - level.y0) / level.dy);
      const v = flat(level.x0 + i * level.dx, level.y0 + j * level.dy, 25e-3);
      return { ours: level.dB[i + j * level.nx]!, flat: 2 * dB(v, 1) };
    };
    const mid = 25e-3 * Math.tan((55 * Math.PI) / 180);
    const zero = at(mid, 0);
    const seen = [-4e-3, -2e-3, 0, 2e-3, 4e-3].flatMap((dx) =>
      [0, 2e-3, 4e-3].map((y) => {
        const v = at(mid + dx, y);
        return { dx, y, ours: v.ours - zero.ours, flat: v.flat - zero.flat };
      }),
    );
    for (const v of seen) if (v.flat > -20) expect(Math.abs(v.ours - v.flat)).toBeLessThan(0.3);
  });

  const matrix = LIBRARY.find((e) => e.record.name.startsWith('5M16x4-A11'))!.record as Probe;
  it('V3D5: a matrix probe turns its beam to the skew asked for, and a row cannot', () => {
    const wedge = (fromTemplate('plate', 'T').groups[0] as Group).wedge as Wedge;
    const base = newGroup('M', matrix, wedge);
    // Far from the probe: near it the strongest place wanders inside the broad beam.
    const p = plate({ ...base, active: 8, first: 1, angleFrom: 50, angleTo: 50, focusOn: 'none' }, 0.2);
    for (const steer of [0, 10, -10]) {
      const b = run(turned(p, steer), { depth: 0.15 });
      expect(Math.abs(b.skew - steer)).toBeLessThan(1);
      expect(Math.abs(b.angle - 50)).toBeLessThan(3);
    }
    // Rows 2 mm apart, wavelength 0.648 mm: sin 50 sin(skew) may be half of 0.648 / 2 at most. At -15 degrees the
    // lobe to the other side, at -0.198 + 0.324 = 0.126 across and 0.740 ahead, is the stronger one: 9.7 degrees.
    const over = run(turned(p, -15), { depth: 0.15 });
    expect(over.limit).toBeCloseTo(12.2, 1);
    expect(Math.abs(over.skew - 9.7)).toBeLessThan(0.5);
    expect(run(plate({ angleFrom: 50, angleTo: 50, steer: 15 }), {}).skew).toBeCloseTo(0, 1);
  });

  it('V3D6: a focus makes the beam of a matrix probe narrow in both directions', () => {
    const wedge = (fromTemplate('plate', 'T').groups[0] as Group).wedge as Wedge;
    const base = { ...newGroup('M', matrix, wedge), active: 16, first: 1, angleFrom: 45, angleTo: 45 };
    const wide = run(plate({ ...base, focusOn: 'none' }), { depth: 12e-3 });
    const narrow = run(plate({ ...base, focusOn: 'depth', focus: 12e-3 }), { depth: 12e-3 });
    expect(narrow.across!).toBeLessThan(wide.across!);
    expect(narrow.along!).toBeLessThan(wide.along!);
  });

  it('V3D7: the halves of a dual matrix probe meet in the middle', () => {
    const probe = LIBRARY.find((e) => e.record.name.startsWith('4DM2x32(16x2)-A27'))!.record as Probe;
    const plain = (fromTemplate('plate', 'T').groups[0] as Group).wedge as Wedge;
    const wedge = { ...plain, angle: 20, height: 5e-3, front: 25e-3, length: 45e-3, side: 5e-3, roof: 5 };
    const base = newGroup('D', probe, wedge);
    const p = plate({
      ...base,
      wave: 'L',
      active: 16,
      first: 1,
      angleFrom: 60,
      angleTo: 60,
      focusOn: 'none',
    });
    const b = run(p, { depth: 15e-3 });
    expect(Math.abs(b.skew)).toBeLessThan(0.5);
    const { level } = b;
    const row = Math.round((b.level.ny - 1) / 2);
    // The same on both sides of the middle, because what one half sends the other one hears.
    for (let i = 0; i < level.nx; i += 5)
      expect(level.dB[i + (row - 9) * level.nx]).toBeCloseTo(level.dB[i + (row + 9) * level.nx]!, 3);
  });

  it('says why there is none', () => {
    const p = plate({});
    const g = p.groups[0] as Group;
    const plan = planGroup(p, g);
    const ask = { beam: 0, depth: 0.01 };
    expect(beam3d(p, { ...g, probe: null }, plan, ask)).toBe('noBeams');
    expect(beam3d({ ...p, material: { ...p.material, density: null } }, g, plan, ask)).toBe('noDensity');
    expect(beam3d(p, { ...g, kind: 'tfm' }, plan, ask)).toBe('kind');
  });

  it('follows the beam as deep as the legs go between parallel walls', () => {
    const p = plate({ legTo: 2 }, 20e-3);
    const d = depths3(planGroup(p, p.groups[0] as Group).beams[0]!);
    expect(d.wall).toBeCloseTo(0.02, 6);
  });
});
