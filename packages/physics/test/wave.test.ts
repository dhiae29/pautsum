import { expect, it, vi } from 'vitest';
import { DEG, surfaceSpeed, Wave2D, type WaveMedium } from '../src/index.ts';
import { spectrumAt } from './fullwave.ts';

vi.setConfig({ testTimeout: 300_000 });

const steel: WaveMedium = { rho: 7850, cL: 5920, cT: 3240 };

/** Speed of a wave in grid units: the fastest cL is 1. */
const unit = (c: number, media: WaveMedium[]) => c / Math.max(...media.map((m) => m.cL));

it('W09 less than 1 % comes back from the absorbing edges, L and T, 0 to 60 degrees', () => {
  // 10 points per shear wavelength: the preview grid.
  const media = [steel];
  const f0 = unit(steel.cT, media) / 10;
  // Same source and receivers on a small grid (edges near) and a large one (edges too far to answer in time).
  const record = (n: number, steps: number) => {
    const cells = new Uint8Array(n * n).fill(1);
    const grid = new Wave2D({ nx: n, nz: n, cells, media, edge: 10, f0 });
    const c = Math.floor(n / 2);
    // Receivers 40 cells from the source, the source 70 cells from the left edge of the small grid.
    const spots = [0, 30, 60].map(
      (a) => [c - Math.round(40 * Math.cos(a * DEG)), c + Math.round(40 * Math.sin(a * DEG))] as const,
    );
    const out = spots.map((): number[] => []);
    const sigma = 1 / (2 * f0);
    for (let s = 0; s < steps; s++) {
      grid.step();
      const t = (s + 1) * grid.dt - 4 * sigma;
      const push = Math.exp(-((t / sigma) ** 2) / 2) * Math.cos(2 * Math.PI * f0 * t);
      // A force along x and one along z at the source.
      const k = c * n + c;
      grid.vx[k] = (grid.vx[k] as number) + push;
      grid.vz[k] = (grid.vz[k] as number) + push;
      spots.forEach(([i, j], r) =>
        out[r]?.push(Math.hypot(grid.vx[j * n + i] as number, grid.vz[j * n + i] as number)),
      );
    }
    return out;
  };
  // The large grid: no edge answers within these steps.
  const steps = 600;
  const small = record(160, steps);
  const large = record(480, steps);
  small.forEach((trace, r) => {
    const ref = large[r] as number[];
    const top = Math.max(...ref);
    const worst = Math.max(...trace.map((v, s) => Math.abs(v - (ref[s] as number))));
    expect(worst / top, `receiver ${r}`).toBeLessThan(0.01);
  });
});

it('W02 the surface wave runs at its known speed within 0.5 %', () => {
  const media = [steel];
  const cells = 20;
  const c = unit(surfaceSpeed(steel), media);
  const w = (2 * Math.PI * c) / cells;
  const [nx, nz, top] = [40 * cells, 8 * cells, 24];
  const map = new Uint8Array(nx * nz);
  map.fill(1, top * nx);
  const grid = new Wave2D({ nx, nz, cells: map, media, edge: 20, f0: w / (2 * Math.PI), round: true });
  const near: number[] = [];
  const far: number[] = [];
  const period = (2 * Math.PI) / w;
  // vz nearest the surface: half a cell below the face.
  const row = top * nx;
  for (let n = 0; n < (21 * period) / grid.dt; n++) {
    const t = n * grid.dt - 2 * period;
    grid.step();
    const push = Math.exp(-((t / (0.9 * period)) ** 2)) * Math.cos(w * t);
    grid.vz[row + cells] = (grid.vz[row + cells] as number) + push;
    near.push(grid.vz[row + 13 * cells] as number);
    far.push(grid.vz[row + 17 * cells] as number);
  }
  const way = 4 * cells;
  const phase = (v: number[], from: number) => {
    const middle = from / c + 2 * period;
    const [re, im] = spectrumAt(v, grid.dt, w, middle - 2.5 * period, middle + 2.5 * period);
    return Math.atan2(im, re);
  };
  const turned = phase(far, 16 * cells) - phase(near, 12 * cells);
  const want = (w * way) / c;
  const got = turned + 2 * Math.PI * Math.round((want - turned) / (2 * Math.PI));
  expect(Math.abs(want / got - 1)).toBeLessThan(0.005);
});
