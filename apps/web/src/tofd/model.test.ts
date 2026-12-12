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
    const r = readFlaw({ kind: 'crack', x: 0, z: 13 * mm, size: 5 * mm, y0: 0, y1: 0 }, d);
    expect(r.measuredTop / mm).toBeCloseTo(13, 6);
    expect(((r.measuredBottom ?? 0) - r.measuredTop) / mm).toBeCloseTo(5, 6);
    expect(r.hidden).toBe(false);
  });
  it('10 mm off-centre, a 13 mm tip reads 13.688 mm', () => {
    // Half path = (|(S+10, 13)| + |(S−10, 13)|)/2 = 31.951 mm; depth = √(31.951² − S²) = 13.688 mm.
    const r = readFlaw({ kind: 'crack', x: 10 * mm, z: 13 * mm, size: 5 * mm, y0: 0, y1: 0 }, d);
    expect(r.measuredTop / mm).toBeCloseTo(13.688, 3);
  });
  it('a tip 2 mm below the surface is in the lateral-wave dead zone (11.58 mm)', () => {
    const r = readFlaw({ kind: 'pore', x: 0, z: 2 * mm, size: 1 * mm, y0: 0, y1: 0 }, d);
    expect(d.dz.lateral / mm).toBeCloseTo(11.582, 3);
    expect(r.hidden).toBe(true);
  });
  it('a 21 mm deep pore 10 mm off-centre reads 21.85 mm, inside the back-wall dead zone (from 21.43 mm)', () => {
    const at = (x: number) => readFlaw({ kind: 'pore', x, z: 21 * mm, size: 1 * mm, y0: 0, y1: 0 }, d);
    expect(at(10 * mm).measuredTop / mm).toBeCloseTo(21.85, 2);
    expect(at(10 * mm).hidden).toBe(true);
    expect(at(0).hidden).toBe(false);
  });
  it('a surface-breaking crack is in the lateral-wave dead zone', () => {
    expect(readFlaw({ kind: 'crack', x: 0, z: 0, size: 15 * mm, y0: 0, y1: 0 }, d).hidden).toBe(true);
  });
  it('thick walls need no block length: 100 mm at 60° gives PCS 230.94 mm and no warning', () => {
    const thick = deriveTofd({ ...DEFAULT_TOFD, thickness: 100 * mm });
    expect(thick.pcs / mm).toBeCloseTo(230.94, 2);
    expect(thick.warnings).toEqual([]);
  });
  it('flaws stay inside a wall made thinner, without losing their depth', () => {
    expect(deriveTofd({ ...DEFAULT_TOFD, thickness: 10 * mm }).flaws[0]?.z).toBeCloseTo(9.5 * mm, 12);
    expect(d.flaws[0]?.z).toBeCloseTo(13 * mm, 12);
  });
});
