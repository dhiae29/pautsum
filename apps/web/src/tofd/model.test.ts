import { describe, it, expect } from 'vitest';
import { mm, us } from '@ultrasim/core';
import { DEFAULT_TOFD, deriveTofd, readFlaw } from './model.ts';

// Hand values (carbon steel cL = 5900 m/s, T = 25 mm, 60°): S = (2T/3)·tan 60° = 28.8675 mm, PCS = 2S.
describe('TOFD workspace model', () => {
  const d = deriveTofd(DEFAULT_TOFD);
  it('PCS for beams crossing at 2T/3 and in-part lateral time 2S/c', () => {
    expect(d.pcs / mm).toBeCloseTo(57.735, 3);
    expect(d.crossDepth / mm).toBeCloseTo(16.667, 3);
    expect((d.geometry.tLateral - d.t0) / us).toBeCloseTo(9.786, 3); // 2·28.8675 / 5.9
  });
  it('a centred crack reads its true depth and height', () => {
    const r = readFlaw({ kind: 'crack', x: DEFAULT_TOFD.blockLength / 2, z: 13 * mm, size: 5 * mm, y0: 0, y1: 0 }, d);
    expect(r.measuredTop / mm).toBeCloseTo(13, 6);
    expect(((r.measuredBottom ?? 0) - r.measuredTop) / mm).toBeCloseTo(5, 6);
    expect(r.hidden).toBe(false);
  });
  it('10 mm off-centre, a 13 mm tip reads 13.688 mm', () => {
    // Half path = (|(S+10, 13)| + |(S−10, 13)|)/2 = 31.951 mm; depth = √(31.951² − S²) = 13.688 mm.
    const r = readFlaw({ kind: 'crack', x: DEFAULT_TOFD.blockLength / 2 + 10 * mm, z: 13 * mm, size: 5 * mm, y0: 0, y1: 0 }, d);
    expect(r.measuredTop / mm).toBeCloseTo(13.688, 3);
  });
  it('a tip 2 mm below the surface is in the lateral-wave dead zone (11.58 mm)', () => {
    const r = readFlaw({ kind: 'pore', x: DEFAULT_TOFD.blockLength / 2, z: 2 * mm, size: 1 * mm, y0: 0, y1: 0 }, d);
    expect(d.dz.lateral / mm).toBeCloseTo(11.582, 3);
    expect(r.hidden).toBe(true);
  });
});
