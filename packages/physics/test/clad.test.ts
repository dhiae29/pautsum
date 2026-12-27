import {
  fromTemplate,
  newFlaw,
  sectionOf,
  withPart,
  type Flaw,
  type Group,
  type Project,
  type TemplateName,
} from '@ultrasim/core';
import { describe, expect, it, vi } from 'vitest';
import {
  atInterface,
  beam3d,
  bondEcho,
  faceEcho,
  groupSignals,
  metalOf,
  placeOn,
  planGroup,
  trace,
  waveScene,
  type Beam,
  type GroupSignals,
} from '../src/index.ts';

vi.setConfig({ testTimeout: 60_000 });

const DEG = Math.PI / 180;
const dB = (a: number, b: number) => 20 * Math.log10(a / b);
const steel = { cL: 5920, cT: 3240, density: 7850 };
type Clad = NonNullable<Project['clad']>;
const stainless: Clad = { thickness: 6e-3, cL: 5790, cT: 3100, density: 7890 };

/** The middle beams of a template on a plain plate 30 mm thick. */
function plate(template: TemplateName, clad: Clad | null, flaws: Partial<Flaw>[] = [], values = {}): Project {
  const p = withPart(fromTemplate(template, 'T'), 'plain-plate');
  const base: Project = {
    ...p,
    part: { ...p.part, thickness: 0.03, width: 0.4 } as Project['part'],
    material: { ...p.material, ...steel },
    clad,
    groups: [{ ...(p.groups[0] as Group), ...values }],
    flaws: [],
  };
  return { ...base, flaws: flaws.map((f, i) => ({ ...newFlaw(base, f.kind ?? 'hole', `${i}`), ...f })) };
}
const signalsOf = (p: Project): GroupSignals => {
  const s = groupSignals(p, 0);
  if (typeof s === 'string') throw new Error(s);
  return s;
};
/** Highest place of a sheet in one beam between two times, seconds: its height and time. */
function peak(s: GroupSignals, sheet: GroupSignals['walls'], beam: number, from: number, to: number) {
  let best = { h: 0, t: 0 };
  for (let k = Math.ceil(from / s.dt); k < Math.min(s.samples, to / s.dt); k++) {
    const i = beam * s.samples + k;
    const h = Math.hypot(sheet.re[i] as number, sheet.im[i] as number);
    if (h > best.h) best = { h, t: k * s.dt };
  }
  return best;
}

describe('rays through the bond line', () => {
  const metal = metalOf(sectionOf(plate('corrosion', stainless)));
  const go = (wave: 'L' | 'T', angle: number) =>
    trace(metal, {
      from: [0, 0],
      dir: [Math.sin(angle * DEG), Math.cos(angle * DEG)],
      wave,
      cL: steel.cL,
      cT: steel.cT,
      clad: stainless,
      legs: 2,
    });

  it.each([
    ['L', 0],
    ['L', 45],
    ['T', 45],
    ['T', 60],
    ['T', 70],
  ] as const)('%s at %s degrees: place, length and angle by hand', (wave, angle) => {
    const [c1, c2] = wave === 'L' ? [steel.cL, stainless.cL] : [steel.cT, stainless.cT];
    const inside = Math.asin((Math.sin(angle * DEG) * c2) / c1);
    const x1 = 0.024 * Math.tan(angle * DEG);
    const x2 = 0.006 * Math.tan(inside);
    const [down, up] = go(wave, angle);
    expect(down?.via?.[0]?.[0]).toBeCloseTo(x1, 9);
    expect(down?.b[0]).toBeCloseTo(x1 + x2, 9);
    expect(down?.length).toBeCloseTo(0.024 / Math.cos(angle * DEG) + 0.006 / Math.cos(inside), 9);
    expect(down?.angle).toBeCloseTo(inside / DEG, 6);
    expect(down?.clad).toBe(true);
    // The way up is the mirror of the way down.
    expect(up?.b[0]).toBeCloseTo(2 * (x1 + x2), 9);
    expect(up?.b[1]).toBeCloseTo(0, 9);
    expect(up?.clad).toBeUndefined();
  });

  it('a round part bends the beam at the arc by the same law', () => {
    const pipe = {
      ...withPart(plate('corrosion', null), 'pipe-long'),
      clad: { ...stainless, thickness: 4e-3 },
    };
    const { od, thickness } = pipe.part as { od: number; thickness: number };
    const [leg] = trace(metalOf(sectionOf(pipe)), {
      from: [0, 0],
      dir: [Math.sin(30 * DEG), Math.cos(30 * DEG)],
      wave: 'L',
      ...steel,
      clad: pipe.clad,
      legs: 1,
    });
    const [at] = leg?.via ?? [];
    if (!leg || !at) throw new Error('no crossing');
    const r = od / 2 - thickness + 4e-3;
    expect(Math.hypot(at[0], at[1] - od / 2)).toBeCloseTo(r, 9);
    // Bouguer: r sin(angle) / c stays the same on every circle.
    const onOuter = ((od / 2) * Math.sin(30 * DEG)) / steel.cL;
    expect(((od / 2 - thickness) * Math.sin(leg.angle * DEG)) / stainless.cL).toBeCloseTo(onOuter, 9);
  });
});

describe('what the bond line gives back', () => {
  const [part, clad] = [
    { rho: 7850, cL: 5920, cT: 3240 },
    { rho: 7890, cL: 5790, cT: 3100 },
  ];

  it.each([
    ['L', 0],
    ['L', 30],
    ['L', 60],
    ['T', 0],
    ['T', 20],
    ['T', 50],
  ] as const)('with nothing behind it, it is a free face: %s at %s degrees', (wave, angle) => {
    const a = [Math.sin(angle * DEG), Math.cos(angle * DEG)] as const;
    const b = [-a[0], a[1]] as const;
    const one = bondEcho(part, null, wave, a, b, [0, -1]);
    const free = faceEcho(part, wave, a, wave, b, [0, -1]);
    expect(Math.hypot(one[0] - free[0], one[1] - free[1])).toBeLessThan(1e-6 * part.cL);
  });

  it('struck squarely it gives the known share, and the four shares of energy add up', () => {
    const [Z1, Z2] = [part.rho * part.cL, clad.rho * clad.cL];
    const { energy } = atInterface(part, clad, 'L', 0, true);
    expect(energy.RL).toBeCloseTo(((Z1 - Z2) / (Z1 + Z2)) ** 2, 12);
    const free = Math.hypot(...bondEcho(part, null, 'L', [0, 1], [0, 1], [0, -1]));
    const bond = Math.hypot(...bondEcho(part, clad, 'L', [0, 1], [0, 1], [0, -1]));
    expect(bond / free).toBeCloseTo(Math.abs(Z1 - Z2) / (Z1 + Z2), 9);
  });
});

describe('echoes of a clad plate', () => {
  // A crack through the bond line is cut there. Seen edge-on, by a beam along it, the other cut alone moves its very
  // weak echo by 0.8 %, so it is compared with the angle beams.
  it.each([
    ['corrosion', { z: 0.0275, height: 3e-3 }, {}],
    ['plate', { z: 0.024, height: 6e-3 }, { angleFrom: 45, angleTo: 65, angleStep: 10 }],
  ] as const)('a clad of the same metal changes nothing: %s', (template, crack, values) => {
    const flaws: Partial<Flaw>[] = [
      { kind: 'hole', x: 0, z: 0.012, diameter: 2e-3 },
      { kind: 'crack', x: 5e-3, angle: 90, ...crack },
    ];
    const plain = signalsOf(plate(template, null, flaws, values));
    const clad = signalsOf(plate(template, { ...steel, thickness: 6e-3 }, flaws, values));
    const off = (a: GroupSignals['walls'], b: GroupSignals['walls']) => {
      const top = a.re.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(top).toBeGreaterThan(0);
      return a.re.reduce((m, v, i) => Math.max(m, Math.abs(v - (b.re[i] as number))), 0) / top;
    };
    expect(off(plain.walls, clad.walls)).toBeLessThan(1e-4);
    plain.flaws.forEach((f, i) =>
      expect(off(f.sheet, clad.flaws[i]?.sheet as GroupSignals['walls'])).toBeLessThan(1e-6),
    );
  });

  // The same speeds and another density: the beam keeps its shape, so only the shares at the bond line count.
  const heavy: Clad = { ...steel, density: 11775, thickness: 6e-3 };
  const [Z1, Z2] = [7850, 11775];
  const both = (4 * Z1 * Z2) / (Z1 + Z2) ** 2;
  const hole: Partial<Flaw> = { kind: 'hole', x: 0, z: 0.027, diameter: 1.5e-3 };
  const middle = (s: GroupSignals) => s.beams >> 1;
  const at = (depth: number) => [(2 * depth) / steel.cL - 0.7e-6, (2 * depth) / steel.cL + 0.7e-6] as const;

  it('back wall and hole in the clad are weaker by the way in and out: 4 Z1 Z2 / (Z1 + Z2)²', () => {
    const [plain, clad] = [
      signalsOf(plate('corrosion', null, [hole])),
      signalsOf(plate('corrosion', heavy, [hole])),
    ];
    const back = (s: GroupSignals) => peak(s, s.walls, middle(s), ...at(0.03)).h;
    expect(dB(back(clad), back(plain))).toBeCloseTo(20 * Math.log10(both), 1);
    const drilled = (s: GroupSignals) =>
      peak(s, s.flaws[0]?.sheet as GroupSignals['walls'], middle(s), ...at(0.026)).h;
    expect(dB(drilled(clad), drilled(plain))).toBeCloseTo(20 * Math.log10(both), 1);
  });

  it('the bond line gives an echo of its own: (Z2 - Z1) / (Z2 + Z1) of a free wall at that depth', () => {
    const clad = signalsOf(plate('corrosion', heavy));
    const thin = plate('corrosion', null);
    const wall = signalsOf({ ...thin, part: { ...thin.part, thickness: 0.024 } as Project['part'] });
    const [a, b] = [clad, wall].map((s) => peak(s, s.walls, middle(s), ...at(0.024)).h) as [number, number];
    expect(dB(a, b)).toBeCloseTo(20 * Math.log10((Z2 - Z1) / (Z2 + Z1)), 1);
  });

  it('the back wall comes after the time in both metals', () => {
    const slow: Clad = { ...stainless, cL: 5000 };
    const s = signalsOf(plate('corrosion', slow));
    const { t } = peak(s, s.walls, middle(s), 9.5e-6, 12e-6);
    expect(Math.abs(t - 2 * (0.024 / steel.cL + 0.006 / slow.cL))).toBeLessThan(0.05e-6);
  });

  it('a hole on the bent beam is highest in that beam', () => {
    const values = { angleFrom: 40, angleTo: 70, angleStep: 2 };
    const slow: Clad = { ...stainless, cT: 2600, thickness: 0.012 };
    const base = plate('plate', slow, [], values);
    const plan = planGroup(base, base.groups[0] as Group);
    const chosen = plan.beams.findIndex((b) => b.angle === 56);
    const beam = plan.beams[chosen] as Beam;
    const long = (beam.legs[0]?.length ?? 0) * 0.92;
    const place = placeOn(beam, long);
    if (!place) throw new Error('no place');
    expect(place.leg).toBe(0);
    const s = signalsOf(
      plate('plate', slow, [{ kind: 'hole', x: place.x, z: place.z, diameter: 1.5e-3 }], values),
    );
    const sheet = s.flaws[0]?.sheet as GroupSignals['walls'];
    const late = 2 * (0.03 / 2600 / Math.cos(70 * DEG));
    const tops = Array.from({ length: s.beams }, (_, b) => peak(s, sheet, b, 0, late).h);
    expect(Math.abs(tops.indexOf(Math.max(...tops)) - chosen)).toBeLessThanOrEqual(1);
  });
});

it('what the model does not know on a clad part gives a word and no picture', () => {
  const p = plate('corrosion', stainless);
  const trouble = (values: Partial<Group>) =>
    planGroup(p, { ...(p.groups[0] as Group), ...values }).trouble.map((t) => t.code);
  expect(trouble({})).not.toContain('clad');
  expect(trouble({ face: 'bottom' })).toEqual(['clad']);
  expect(trouble({ kind: 'tfm' })).toEqual(['clad']);
  expect(trouble({ skew: 10 })).toEqual(['clad']);
  const group = p.groups[0] as Group;
  expect(beam3d(p, group, planGroup(p, group), {} as never)).toBe('clad');
  expect(waveScene(p, 0, {} as never)).toBe('clad');
  expect(groupSignals({ ...p, groups: [{ ...group, face: 'bottom' }] }, 0)).toBe('noBeams');
});
