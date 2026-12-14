import { describe, expect, it } from 'vitest';
import { DEG, lateralFar, lateralShare, size, surfaceSpeed, tipScatter } from '../src/index.ts';
import { FullWave, spectrumAt } from './fullwave.ts';

const steel = { cL: 5920, cT: 3240 };
const ratio = steel.cT / steel.cL;
const dB = (a: number, b: number) => 20 * Math.log10(a / b);

describe('a force on the free surface', () => {
  // 30 cells for a wavelength of L. The force acts on one place of the surface.
  const cells = 30;
  const w = (2 * Math.PI) / cells;
  const far = [5, 8] as const;
  const grid = new FullWave(26 * cells, 12 * cells, ratio);
  const top = 2;
  grid.free(top, 'below');
  const x0 = 4 * cells;
  const down = far.map((): number[] => []);
  const along = far.map((): number[] => []);
  for (let n = 0; n < (12 * cells) / grid.dt; n++) {
    const t = n * grid.dt - 1.5 * cells;
    grid.step();
    const push = Math.exp(-((t / (0.55 * cells)) ** 2)) * Math.cos(w * t);
    grid.vz[top * grid.nx + x0] = (grid.vz[top * grid.nx + x0] as number) + push;
    far.forEach((r, i) => {
      down[i]?.push(grid.at('vz', x0 + 0.5, top + r * cells));
      along[i]?.push(grid.at('vz', x0 + 0.5 + r * cells, top + 0.5));
    });
  }
  it('W11 the lateral wave has the height and the phase of the branch integral', () => {
    far.forEach((r, i) => {
      const from = (r - 0.2) * cells;
      const to = (r + 3.2) * cells;
      const a = spectrumAt(along[i] as number[], grid.dt, w, from, to);
      const d = spectrumAt(down[i] as number[], grid.dt, w, from, to);
      const got = size(a) / size(d);
      const share = lateralShare(2 * Math.PI * r, 1 / ratio);
      const want = size(share);
      const turned = (Math.atan2(a[1], a[0]) - Math.atan2(d[1], d[0]) - Math.atan2(share[1], share[0])) / DEG;
      // One cell of the grid is 12 degrees.
      expect(Math.abs(((turned + 540) % 360) - 180)).toBeLessThan(12);
      expect(Math.abs(dB(got, want)), `${r} wavelengths: ${got} against ${want}`).toBeLessThan(0.5);
    });
  });
  it('far away the integral becomes the short form', () => {
    expect(size(lateralShare(1e5, 1 / ratio)) / lateralFar(1e5, 1 / ratio)).toBeCloseTo(1, 2);
  });
});

it('W07 the tip of a crack throws L back as the tip formula says', () => {
  // Flat L wave going down on a long flat crack. Observed at 3 wavelengths from its end.
  const cells = 24;
  const w = (2 * Math.PI) / cells;
  const [nx, nz, row, end] = [24 * cells, 12 * cells, 6 * cells, 12 * cells];
  const r = 3 * cells;
  const angles = [120, 130, 140, 150, 160, 200, 210, 220, 230, 240];
  const run = (crack: boolean) => {
    const grid = new FullWave(nx, nz, ratio);
    if (crack) {
      // Two free rows with one empty row of cells between them.
      grid.free(row, 'above', 0, end);
      grid.free(row + 1, 'below', 0, end);
    }
    const z0 = row - 3 * cells;
    const shape = (z: number) => Math.exp(-((z / (0.45 * cells)) ** 2) / 2) * Math.cos(w * z);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        grid.vz[j * nx + i] = shape(j + 0.5 - z0);
        grid.szz[j * nx + i] = -shape(j - z0 - grid.dt / 2);
        grid.sxx[j * nx + i] = -shape(j - z0 - grid.dt / 2) * (1 - 2 * ratio * ratio);
      }
    const heard = angles.map((): number[] => []);
    const came: number[] = [];
    for (let n = 0; n < (3 + 3 + 1.5) * (cells / grid.dt); n++) {
      grid.step();
      came.push(grid.at('vz', end + 3, row + 0.5));
      angles.forEach((a, i) => {
        const [x, z] = [-Math.cos(a * DEG), -Math.sin(a * DEG)];
        const [px, pz] = [end + r * x, row + 0.5 + r * z];
        heard[i]?.push(grid.at('vx', px, pz) * x + grid.at('vz', px, pz) * z);
      });
    }
    return { heard, came, dt: grid.dt };
  };
  const [cracked, whole] = [run(true), run(false)];
  const sent = size(spectrumAt(whole.came, whole.dt, w, 0, 6 * cells));
  const got = angles.map((_, i) => {
    const only = (cracked.heard[i] as number[]).map((v, n) => v - (whole.heard[i]?.[n] as number));
    return (
      size(spectrumAt(only, whole.dt, w, (6 - 1.4) * cells, (6 + 1.4) * cells)) / sent / Math.sqrt(cells / r)
    );
  });
  // The gap of the crack and the short distance disturb both sides the other way round: their mean counts.
  for (let i = 0; i < 5; i++) {
    const mean = ((got[i] as number) + (got[9 - i] as number)) / 2;
    const want = size(tipScatter('L', Math.PI / 2, 'L', (angles[i] as number) * DEG, steel));
    expect(Math.abs(dB(mean, want)), `${angles[i]}: ${mean} against ${want}`).toBeLessThan(0.6);
  }
}, 60_000);

it('W02 the surface wave runs at its known speed within 0.5 %', () => {
  const cells = 20;
  const c = surfaceSpeed(steel) / steel.cL;
  const w = (2 * Math.PI * c) / cells;
  const grid = new FullWave(40 * cells, 8 * cells, ratio);
  grid.free(2, 'below');
  const near: number[] = [];
  const far: number[] = [];
  const period = (2 * Math.PI) / w;
  for (let n = 0; n < (21 * period) / grid.dt; n++) {
    const t = n * grid.dt - 2 * period;
    grid.step();
    const push = Math.exp(-((t / (0.9 * period)) ** 2)) * Math.cos(w * t);
    grid.vz[2 * grid.nx + cells] = (grid.vz[2 * grid.nx + cells] as number) + push;
    near.push(grid.vz[2 * grid.nx + 13 * cells] as number);
    far.push(grid.vz[2 * grid.nx + 17 * cells] as number);
  }
  // Speed of the phase between the two places, each heard in its own time window.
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
}, 60_000);
