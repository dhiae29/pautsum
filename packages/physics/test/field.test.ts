import type { Section } from '@ultrasim/core';
import { describe, expect, it } from 'vitest';
import { size } from '../src/complex.ts';
import { contactDirectivity, type Scene } from '../src/beams/fan.ts';
import { acrossAt, arriving, cut, fansOf, fieldAt, fresnel, type Emitter } from '../src/beams/field.ts';
import { atInterface, DEG, metalOf, refract } from '../src/index.ts';

const steel = { cL: 5920, cT: 3240, rho: 7850 };
/** A very large plate of any thickness. */
const plate = (thick: number): Section =>
  ({
    solids: [
      [
        { a: [-5, 0], b: [5, 0], bulge: 0, role: 'scan' },
        { a: [5, 0], b: [5, thick], bulge: 0, role: 'side' },
        { a: [5, thick], b: [-5, thick], bulge: 0, role: 'back' },
        { a: [-5, thick], b: [-5, 0], bulge: 0, role: 'side' },
      ],
    ],
    welds: [],
    haz: [],
    hazAreas: [],
    dims: [],
    focus: [0, 0, 0, 0],
  }) as unknown as Section;
const sceneOf = (thick: number, wedge: Scene['wedge']): Scene => ({
  metal: metalOf(plate(thick)),
  part: steel,
  wedge,
  into: [0, 1],
  foot: null,
  plain: false,
});
const one = { delays: [0], weights: [1] };
const dB = (a: number, b: number) => 20 * Math.log10(a / b);

/** A round probe in water over "steel" that is water too: a piston in a fluid, with an exact answer on its axis. */
const water = { cL: 5920, cT: 0, rho: 1000 };
function piston(diameter: number, part: number, gap: number): Emitter {
  return {
    scene: { ...sceneOf(5, water), part: { ...water, cT: 1e-3 } },
    strips: Array.from({ length: part }, (_, i) => {
      const at = ((i + 0.5) / part - 0.5) * diameter;
      return {
        p: [at, -gap] as const,
        out: [0, 1] as const,
        width: diameter / part,
        half: Math.sqrt((diameter / 2) ** 2 - at * at),
        element: 0,
      };
    }),
    round: true,
    side: 0,
    slant: 0,
    loss: null,
  };
}

describe('round probe', () => {
  const axis = (z: number, parts: number) => {
    const e = piston(10e-3, parts, 1e-3);
    const at = fieldAt(e, arriving(e, fansOf(e, ['L']), 0, [0, z - 1e-3]), one, Float64Array.of(5e6));
    // Units of the pressure at the face: k / 2 pi times the sum of exp(i k r) / r.
    return (size([at?.re[0] ?? 0, at?.im[0] ?? 0]) * 5e6) / 5920;
  };
  it('B03 on its axis agrees with the exact formula within 0.1 dB', () => {
    for (const [z, want] of [
      [20.816e-3, 2],
      [40e-3, 1.4704],
      [100e-3, 0.6509],
    ] as const)
      expect(Math.abs(dB(axis(z, 40), want)), `${z}`).toBeLessThan(0.1);
  });
  it('B04 has its half value and its first zero at the known angles', () => {
    const e = piston(10e-3, 80, 1e-3);
    const fans = fansOf(e, ['L']);
    const R = 4;
    const at = (deg: number) => {
      const p = [R * Math.sin(deg * DEG), R * Math.cos(deg * DEG) - 1e-3] as const;
      const v = fieldAt(e, arriving(e, fans, 0, p), one, Float64Array.of(5e6));
      return size([v?.re[0] ?? 0, v?.im[0] ?? 0]);
    };
    expect(Math.abs(dB(at(4.789), at(0)) + 6.02)).toBeLessThan(0.06);
    expect(at(8.303) / at(0)).toBeLessThan(0.005);
  });
});

describe('contact', () => {
  it('B07 L against direction', () => {
    const d = (deg: number) => size(contactDirectivity('L', deg * DEG, steel));
    for (const [deg, want] of [
      [30, -1.34],
      [45, -3.06],
      [60, -5.52],
    ] as const)
      expect(Math.abs(dB(d(deg), d(0)) - want)).toBeLessThan(0.01);
  });
  it('B08 T against direction', () => {
    const d0 = size(contactDirectivity('L', 0, steel));
    const t = (deg: number) => size(contactDirectivity('T', deg * DEG, steel)) / d0;
    expect(t(45) / 1.7464).toBeCloseTo(1, 3);
    expect(t(37.2) / 1.985).toBeCloseTo(1, 3);
  });
});

describe('wedge', () => {
  it('finds the same arrival time and spreading as the formula for one flat interface', () => {
    const plastic = { cL: 2337, cT: 1157, rho: 1050 };
    const e: Emitter = {
      scene: sceneOf(1, plastic),
      strips: cut(0.1e-3, 5e-3, [0, -10e-3], [1, 0], [0, 1], 0, false, 1e-3, 10e-3),
      round: false,
      side: 0,
      slant: 0,
      loss: null,
    };
    const fans = fansOf(e, ['T']);
    for (const deg of [10, 45, 60]) {
      const a1 = (refract(deg, 3240, 2337) as number) * DEG;
      const r1 = 10e-3 / Math.cos(a1);
      const r2 = 30e-3;
      const p = [10e-3 * Math.tan(a1) + r2 * Math.sin(deg * DEG), r2 * Math.cos(deg * DEG)] as const;
      const [got, ...more] = arriving(e, fans, 0, p);
      expect(more).toHaveLength(0);
      expect(Math.abs((got?.time ?? 0) - (r1 / 2337 + r2 / 3240))).toBeLessThan(2e-11);
      expect((got?.across ?? 0) / (r1 * 2337 + r2 * 3240)).toBeCloseTo(1, 4);
      const grow = (3240 * Math.cos(a1) ** 2) / (2337 * Math.cos(deg * DEG) ** 2);
      const { TT } = atInterface(plastic, steel, 'L', Math.sin(a1) / 2337).amplitude;
      const want = (0.1e-3 * size(TT)) / Math.sqrt(r1 + grow * r2);
      expect(Math.abs(size([got?.re ?? 0, got?.im ?? 0]) / want - 1)).toBeLessThan(2e-3);
    }
  });
  it('a skip is the mirror image of the direct way', () => {
    const e: Emitter = {
      scene: sceneOf(20e-3, null),
      strips: cut(0.1e-3, 5e-3, [0, 0], [1, 0], [0, 1], 0, false, 1e-3, 0),
      round: false,
      side: 0,
      slant: 0,
      loss: null,
    };
    const got = arriving(e, fansOf(e, ['T', 'T']), 1, [30e-3, 5e-3])[0];
    const r = Math.hypot(30e-3, 35e-3);
    expect(Math.abs((got?.time ?? 0) - r / 3240)).toBeLessThan(1e-11);
  });
});

it('Fresnel integrals agree with the published table', () => {
  // Abramowitz and Stegun, table 7.7: C(1), S(1), C(3), S(3).
  expect(fresnel(1)[0]).toBeCloseTo(0.7798934, 6);
  expect(fresnel(1)[1]).toBeCloseTo(0.4382591, 6);
  expect(fresnel(3)[0]).toBeCloseTo(0.6057208, 2);
  expect(fresnel(-3)[1]).toBeCloseTo(-0.496313, 2);
});

it('dual probes: the beams of two leaning sides cross', () => {
  const e = { ...piston(10e-3, 12, 1e-3), round: false, side: -5e-3, slant: 0 };
  // 5 mm to the side, leaning to the middle: at this range the middle plane gets what an element there would give.
  const Q = 0.05 * 5920;
  const there = size(acrossAt({ ...e, side: 0 }, 3e-3, Q, 5e6, 0));
  expect(size(acrossAt({ ...e, slant: 5e-3 / Q }, 3e-3, Q, 5e6, 0)) / there).toBeCloseTo(1, 9);
  expect(size(acrossAt(e, 3e-3, Q, 5e6, 0)) / there).toBeLessThan(0.7);
});
