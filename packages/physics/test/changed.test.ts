import { describe, expect, it } from 'vitest';
import { mul, plus, size, times, turn } from '../src/complex.ts';
import { DEG, faceEcho, holeChanged, type Complex, type Wave } from '../src/index.ts';

const steel = { cL: 5920, cT: 3240 };
const c = (w: Wave) => (w === 'L' ? steel.cL : steel.cT);
const way = (deg: number) => [Math.cos(deg * DEG), Math.sin(deg * DEG)] as const;

/** Sum over the lit half of a ring of small flat faces: the Kirchhoff rule, PHYSICS.md 6.2 and 7. */
function ring(a: number, b: number, f: number, radius: number): Complex {
  const [da, db] = [way(a), way(b)];
  let sum: Complex = [0, 0];
  const n = 4000;
  for (let i = 0; i < n; i++) {
    const out = way(((i + 0.5) * 360) / n);
    if (da[0] * out[0] + da[1] * out[1] >= 0) continue;
    const k = mul(faceEcho(steel, 'L', da, 'T', db, out), [0, f / 2]);
    const p = [radius * out[0], radius * out[1]] as const;
    const late = (da[0] * p[0] + da[1] * p[1]) / c('L') + (db[0] * p[0] + db[1] * p[1]) / c('T');
    sum = plus(sum, times(mul(k, turn(2 * Math.PI * f * late)), (2 * Math.PI * radius) / n));
  }
  return sum;
}

describe('a hole that changes L into T', () => {
  it('a hole far wider than the wave gives what its lit side gives, with the same phase', () => {
    // b: the way a shear wave of the receiver would come.
    for (const [a, b] of [
      [90, 130],
      [90, 50],
      [20, 80],
    ] as const) {
      const f = 5e6;
      const radius = 6e-3;
      const want = ring(a, b, f, radius);
      const S = holeChanged((b + 180 - a) * DEG, f, radius, steel);
      // A shear wave that leaves counts its movement the other way round, as in case S11.
      const got = times(mul(S, turn(-Math.PI / 4)), -(steel.cT ** 2));
      expect(size(plus(got, times(want, -1))) / size(want), `${a} ${b}: ${got} against ${want}`).toBeLessThan(
        0.08,
      );
    }
  });
  it('gives a number at every size that can be typed, and nothing straight on or straight back', () => {
    for (const f of [0.1e6, 5e6, 100e6])
      for (const r of [0.15e-3, 1.5e-3, 25e-3]) {
        expect(holeChanged(1, f, r, steel).every(Number.isFinite), `${f} ${r}`).toBe(true);
        expect(size(holeChanged(0, f, r, steel))).toBeLessThan(1e-9);
      }
  });
});
