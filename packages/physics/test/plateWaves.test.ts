import { describe, expect, it } from 'vitest';
import { grainBend, grainSpeed, platePulse, plateSpeed } from '../src/training/plateWaves.ts';

describe('one even grain direction', () => {
  it('GRN1: gives the closed forms along the grain and at 45 degrees', () => {
    expect(grainSpeed(0, 'L')).toBeCloseTo(Math.sqrt(216e9 / 7900), 6);
    expect(grainSpeed(0, 'T')).toBeCloseTo(Math.sqrt(129e9 / 7900), 6);
    expect(grainSpeed(45, 'L')).toBeCloseTo(Math.sqrt((216e9 + 145e9 + 2 * 129e9) / 2 / 7900), 6);
    expect(grainSpeed(45, 'T')).toBeCloseTo(Math.sqrt((216e9 - 145e9) / 2 / 7900), 6);
  });
  it('GRN2: the beam goes straight on at 0, 45 and 90 degrees, and shear bends more in between', () => {
    for (const wave of ['L', 'T'] as const)
      for (const angle of [0, 45, 90]) expect(grainBend(angle, wave)).toBeCloseTo(0, 6);
    const most = (wave: 'L' | 'T') =>
      Math.max(...Array.from({ length: 91 }, (_, a) => Math.abs(grainBend(a, wave))));
    expect([most('L'), most('T')].map(Math.round)).toEqual([21, 50]);
  });
});

describe('waves in a plate', () => {
  // Steel Q235, https://pmc.ncbi.nlm.nih.gov/articles/PMC6600749, table 1.
  const [cL, cT] = [5856, 3130];
  const plate = 2 * cT * Math.sqrt(1 - (cT / cL) ** 2);
  const of = (family: 'S' | 'A', fd: number) => plateSpeed(family, fd, cL, cT) ?? NaN;
  it('LAM1: meets the thin plate, its bending, the Lame wave and the Rayleigh wave', () => {
    expect(of('S', 50) / plate).toBeCloseTo(1, 4);
    expect(of('A', 10) / Math.sqrt((2 * Math.PI * 10 * plate) / Math.sqrt(12))).toBeCloseTo(1, 2);
    expect(of('S', cT / Math.SQRT2) / (Math.SQRT2 * cT)).toBeCloseTo(1, 6);
    let [lo, hi] = [0.8 * cT, 0.99 * cT];
    for (let i = 0; i < 50; i++) {
      const c = (lo + hi) / 2;
      const x = (c / cT) ** 2;
      if ((2 - x) ** 2 < 4 * Math.sqrt((1 - x) * (1 - x * (cT / cL) ** 2))) lo = c;
      else hi = c;
    }
    for (const fd of [20e3, 500e3]) {
      expect(of('A', fd) / lo).toBeCloseTo(1, 3);
      expect(of('S', fd) / lo).toBeCloseTo(1, 3);
    }
  });
  it('LAM2: a pulse runs as fast as its wave in a thin plate, and twice as fast when the plate bends', () => {
    expect((platePulse('S', 50, cL, cT) ?? NaN) / plate).toBeCloseTo(1, 3);
    expect((platePulse('A', 10, cL, cT) ?? NaN) / of('A', 10)).toBeCloseTo(2, 1);
  });
  it('has no answer for speeds that no steel has', () => {
    expect(plateSpeed('S', 1000, 3000, 3000)).toBeNull();
    expect(plateSpeed('S', 0, cL, cT)).toBeNull();
  });
});
