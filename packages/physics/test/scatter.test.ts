import { describe, expect, it } from 'vitest';
import { mul, size, turn } from '../src/complex.ts';
import {
  DEG,
  faceEcho,
  holeScatter,
  surfaceSpeed,
  tipScatter,
  type Complex,
  type Wave,
} from '../src/index.ts';

const steel = { cL: 5920, cT: 3240 };
const near = (got: number, want: number, rel: number) =>
  expect(Math.abs(got / want - 1), `${got} against ${want}`).toBeLessThan(rel);

describe('hole', () => {
  // S01, S02: values of the Bristol MATLAB code, quoted in the tests of arim.
  const soft = { cL: 6000, cT: 3000 };
  const same = (got: Complex, re: number, im: number) =>
    expect(Math.hypot(got[0] - re, got[1] - im) / Math.hypot(re, im)).toBeLessThan(1e-5);
  it('S01 gives the published values for L', () => {
    same(holeScatter('L', Math.PI, 2e6, 0.5e-3, soft), -0.206384, 0.336645);
    same(holeScatter('L', 60 * DEG, 2e6, 0.5e-3, soft), 0.085889, 0.204054);
  });
  it('S02 gives the published value for T', () =>
    same(holeScatter('T', 12 * DEG, 2e6, 0.5e-3, soft), 0.18191, -0.257603));
  it('S03 a 3 mm hole at 5 MHz', () => {
    near(size(holeScatter('L', 0, 5e6, 1.5e-3, steel)), 0.78475, 1e-4);
    near(size(holeScatter('T', 0, 5e6, 1.5e-3, steel)), 1.19275, 1e-4);
  });
});

describe('hole of any size', () => {
  it('gives a number at every frequency and size that can be typed', () => {
    for (const wave of ['L', 'T'] as const)
      for (const f of [0.1e6, 5e6, 15e6, 50e6, 100e6])
        for (const r of [0.15e-3, 1.5e-3, 5e-3, 25e-3])
          for (const turned of [0, 1, Math.PI])
            expect(holeScatter(wave, turned, f, r, steel).every(Number.isFinite), `${wave} ${f} ${r}`).toBe(
              true,
            );
  });
  it('a hole far wider than the wave is a mirror: S goes to sqrt(r / 2 / wavelength)', () => {
    for (const wave of ['L', 'T'] as const) {
      const c = wave === 'L' ? steel.cL : steel.cT;
      near(size(holeScatter(wave, 0, 50e6, 25e-3, steel)), Math.sqrt((25e-3 * 50e6) / c / 2), 0.01);
    }
  });
});

describe('crack tip', () => {
  it('W01 surface wave speed', () => {
    expect(surfaceSpeed(steel)).toBeCloseTo(2997.78, 1);
    expect(surfaceSpeed({ cL: 5900, cT: 3230 })).toBeCloseTo(2988.44, 1);
  });
  it('S10 is the same when source and receiver change places', () => {
    near(size(tipScatter('L', 60 * DEG, 'L', 130 * DEG, steel)), 0.534188, 1e-5);
    near(size(tipScatter('L', 130 * DEG, 'L', 60 * DEG, steel)), 0.534188, 1e-5);
    near(
      size(tipScatter('T', 60 * DEG, 'T', 100 * DEG, steel)),
      size(tipScatter('T', 100 * DEG, 'T', 60 * DEG, steel)),
      1e-9,
    );
  });
  // Vertical crack between two TOFD probes at 60 degrees. The upper tip has its face below it.
  const upper = tipScatter('L', 120 * DEG, 'L', 240 * DEG, steel);
  const lower = tipScatter('L', 60 * DEG, 'L', 300 * DEG, steel);
  it('S12 TOFD tips at 60 degrees', () => {
    near(size(upper), 0.0822, 0.005);
    near(size(lower), 0.1053, 0.005);
  });
  it('S13 upper and lower tip have opposite phase', () => {
    const between = Math.atan2(upper[1], upper[0]) - Math.atan2(lower[1], lower[0]);
    expect(Math.abs(Math.cos(between) + 1)).toBeLessThan(1e-6);
  });
  it('S25 L in and T out', () => {
    const want = { 120: 0.236, 130: 0.201, 140: 0.1636 };
    for (const [to, v] of Object.entries(want))
      near(size(tipScatter('L', 90 * DEG, 'T', +to * DEG, steel)), v, 0.005);
    near(
      size(tipScatter('L', 90 * DEG, 'T', 130 * DEG, steel)) /
        size(tipScatter('T', 130 * DEG, 'L', 90 * DEG, steel)),
      3.3385,
      0.005,
    );
  });
});

/** Waves by their angle from the face normal. Face along x, metal above (z < 0), normal up. */
const arriving = (deg: number) => [Math.sin(deg * DEG), Math.cos(deg * DEG)] as const;
const face = (wa: Wave, a: number, wb: Wave, b: number) =>
  faceEcho(steel, wa, arriving(a), wb, arriving(b), [0, -1]);

describe('flat face', () => {
  it('S09 an echo has the factor 2 cos(angle) for both waves', () => {
    for (const [w, c] of [
      ['L', steel.cL],
      ['T', steel.cT],
    ] as const)
      for (const deg of [0, 10, 20, 30, 45, 60])
        expect(
          Math.abs(size(face(w, deg, w, deg)) / c - 2 * Math.cos(deg * DEG)),
          `${w} ${deg}`,
        ).toBeLessThan(2e-3);
  });
  it('S11 the wave from its edge meets the tip formula near the mirror direction, with its phase', () => {
    // Echo of an endless half face from the edge on: kernel i omega / 4 pi times 1 / (i q), PHYSICS.md 6.4.
    const check = (wa: Wave, a: number, wb: Wave, b: number, rel: number) => {
      const c = (w: Wave) => (w === 'L' ? steel.cL : steel.cT);
      // Receiver angles are those of the wave it would send. Face from x = 0 to +infinity.
      const q = Math.sin(a * DEG) / c(wa) + Math.sin(b * DEG) / c(wb);
      const kernel = face(wa, a, wb, b);
      const edge = mul([0, 1 / (4 * Math.PI * q)], mul(kernel, [0, 1]));
      // Angles from the face, which points to +x. The wave that comes along (sin a, cos a) has its source at the back.
      const tip = tipScatter(wa, (90 + a) * DEG, wb, (90 + b) * DEG, steel);
      // The tip formula counts the movement of a leaving shear wave the other way round.
      const want = mul(tip, mul([(wa === wb ? 1 : -1) * c(wb) ** 2, 0], turn(-Math.PI / 4)));
      expect(Math.hypot(edge[0] - want[0], edge[1] - want[1]) / size(want), `${wa}${wb} ${a}`).toBeLessThan(
        rel,
      );
    };
    check('L', 30, 'L', -30.1, 0.01);
    check('T', 20, 'T', -20.1, 0.01);
    // Shear beyond the critical angle of 33.2 degrees.
    for (const a of [40, 50, 60, 70]) check('T', a, 'T', -a - 0.1, 0.01);
    // Mirror direction of the other wave: sin(b) / cT = sin(a) / cL.
    check('L', 30, 'T', -(Math.asin((0.5 * steel.cT) / steel.cL) / DEG + 0.1), 0.01);
    check('T', 15, 'L', -(Math.asin((Math.sin(15 * DEG) * steel.cL) / steel.cT) / DEG + 0.1), 0.01);
  });
});
