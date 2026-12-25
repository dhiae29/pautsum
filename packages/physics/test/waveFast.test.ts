import { fromTemplate, newFlaw } from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import { drive, Wave2D, waveScene, type WaveScene } from '../src/index.ts';

vi.setConfig({ testTimeout: 120_000 });

/** Largest difference of the two solvers over all fields, as a share of the highest value in the run. */
function apart(fast: Wave2D, plain: Wave2D, steps: number, push: (w: Wave2D) => void) {
  let [top, differ] = [0, 0];
  for (let s = 1; s <= steps; s++) {
    for (const w of [fast, plain]) {
      push(w);
      w.step();
    }
    if (s % 50) continue;
    for (const f of ['vx', 'vz', 'sxx', 'szz', 'sxz'] as const)
      plain[f].forEach((v, k) => {
        top = Math.max(top, Math.abs(v));
        differ = Math.max(differ, Math.abs(v - (fast[f][k] as number)));
      });
  }
  expect(top).toBeGreaterThan(0.01);
  return differ / top;
}
const isFast = (w: Wave2D) => !!(w as unknown as { fast: unknown }).fast;

it('the fast loops give the wave of the plain loops: a weld with a hole and a crack', () => {
  const plate = fromTemplate('plate', 'T');
  const hole = { ...newFlaw(plate, 'hole', 'H'), x: -20e-3, z: 8e-3, diameter: 2e-3 };
  const scene = waveScene({ ...plate, flaws: [hole, newFlaw(plate, 'crack', 'C')] }, 0, {
    exact: false,
    gpu: false,
  }) as WaveScene;
  const [fast, plain] = [new Wave2D(scene.grid), new Wave2D(scene.grid, true)];
  expect([isFast(fast), isFast(plain)]).toEqual([true, false]);
  // Numbers of 32 bits have about 7 digits. Against 64 bits both solvers are within 1e-6 (VALIDATION.md).
  expect(apart(fast, plain, 900, (w) => drive(scene, w))).toBeLessThan(3e-6);
});

it('the fast loops give the wave of the plain loops: water on steel, all sizes of rows', () => {
  for (const nx of [97, 98, 99, 100]) {
    const nz = 90;
    const grid = {
      nx,
      nz,
      cells: Uint8Array.from({ length: nx * nz }, (_, k) => (k < 40 * nx ? 1 : 2)),
      media: [
        { rho: 1000, cL: 1480, cT: 0 },
        { rho: 7850, cL: 5920, cT: 3240 },
      ],
      edge: 10,
      f0: 0.05,
    };
    const push = (w: Wave2D) => {
      const at = 30 * nx + 50;
      const u = (w.steps - 60) / 15;
      w.szz[at] = (w.szz[at] as number) + Math.exp(-u * u);
    };
    expect(apart(new Wave2D(grid), new Wave2D(grid, true), 500, push)).toBeLessThan(3e-6);
  }
});
