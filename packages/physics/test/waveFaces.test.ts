import { describe, expect, it, vi } from 'vitest';
/** W05 and W06: plane waves on a free face and on water against steel, against the exact coefficients. */
import { atInterface, DEG, size, Wave2D, WAVE_DT, type WaveMedium } from '../src/index.ts';

vi.setConfig({ testTimeout: 300_000 });

const steel: WaveMedium = { rho: 7850, cL: 5920, cT: 3240 };
const water: WaveMedium = { rho: 1000, cL: 1480, cT: 0 };

interface Layered {
  /** Width of the repeating grid, in cells. */
  nx: number;
  nz: number;
  /** Medium of each row, 0 empty. */
  row: (j: number) => number;
  media: WaveMedium[];
  /** One wave type, as a potential: P from a gradient, S from a curl. */
  source: { wave: 'P' | 'S'; row: number };
  /** Angular frequency and horizontal wave number, in grid units. */
  w: number;
  kx: number;
  /** Rows where divergence and curl are taken. */
  rows: number[];
  steps: number;
}

/**
 * A plane wave of one horizontal wave number: the grid repeats every nx cells, so kx is exact. Every receiver row
 * keeps the kx part of the divergence (only L has one) and of the curl (only T) at every step.
 */
function layered(o: Layered) {
  const { nx, nz, w, kx } = o;
  const cells = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) cells.fill(o.row(j), j * nx, (j + 1) * nx);
  const grid = new Wave2D({ nx, nz, cells, media: o.media, edge: 20, f0: w / (2 * Math.PI), round: true });
  const sigma = (2.5 * 2 * Math.PI) / w;
  const t0 = 4 * sigma;
  const heard = o.rows.map(() => ({ div: [] as [number, number][], curl: [] as [number, number][] }));
  for (let n = 0; n < o.steps; n++) {
    grid.step();
    const t = (n + 1) * grid.dt;
    const g = Math.exp(-(((t - t0) / sigma) ** 2) / 2);
    if (g > 1e-6)
      for (let dj = -6; dj <= 6; dj++) {
        const j = o.source.row + dj;
        const h = g * Math.exp(-((dj / 2) ** 2));
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          // P: phi at the sxx places (i + 1/2, j); S: psi at the sxz places (i, j + 1/2).
          if (o.source.wave === 'P') {
            const phi = (q: number) => h * Math.cos(kx * (q + 0.5) - w * t);
            const below = (q: number) =>
              g * Math.exp(-(((dj + 1) / 2) ** 2)) * Math.cos(kx * (q + 0.5) - w * t);
            grid.vx[k] = (grid.vx[k] as number) + phi(i) - phi(i - 1);
            grid.vz[k] = (grid.vz[k] as number) + below(i) - phi(i);
          } else {
            const psi = (q: number) => h * Math.cos(kx * q - w * t);
            const above = (q: number) => g * Math.exp(-(((dj - 1) / 2) ** 2)) * Math.cos(kx * q - w * t);
            grid.vx[k] = (grid.vx[k] as number) + psi(i) - above(i);
            grid.vz[k] = (grid.vz[k] as number) - (psi(i + 1) - psi(i));
          }
        }
      }
    o.rows.forEach((j, r) => {
      let [dr, di, cr, ci] = [0, 0, 0, 0];
      for (let i = 0; i < nx; i++) {
        // The same fourth-order differences as the solver: then the sizes follow from w and c alone.
        const k = j * nx + i;
        const col = (s: number) => j * nx + ((i + s + nx) % nx);
        const [vx, vz] = [grid.vx, grid.vz];
        const d = (a: Float32Array, p: number, q: number, r: number, s: number) =>
          (9 / 8) * ((a[p] as number) - (a[q] as number)) - (1 / 24) * ((a[r] as number) - (a[s] as number));
        const div = d(vx, col(1), k, col(2), col(-1)) + d(vz, k, k - nx, k + nx, k - 2 * nx);
        const curl = d(vx, k + nx, k, k + 2 * nx, k - nx) - d(vz, k, col(-1), col(1), col(-2));
        dr += div * Math.cos(kx * (i + 0.5));
        di -= div * Math.sin(kx * (i + 0.5));
        cr += curl * Math.cos(kx * i);
        ci -= curl * Math.sin(kx * i);
      }
      heard[r]?.div.push([dr, di]);
      heard[r]?.curl.push([cr, ci]);
    });
  }
  return { heard, sigma };
}

/** Size at w of a whole complex recording: the record starts and ends in silence, so it needs no window. */
const full = (v: [number, number][], w: number) => {
  let [re, im] = [0, 0];
  v.forEach(([a, b], n) => {
    const [c, s] = [Math.cos(w * n), Math.sin(w * n)];
    re += a * c - b * s;
    im += a * s + b * c;
  });
  return Math.hypot(re, im);
};
const minus = (a: [number, number][], b: [number, number][]) =>
  a.map(
    ([x, y], n) => [x - (b[n] as [number, number])[0], y - (b[n] as [number, number])[1]] as [number, number],
  );

/** Speed of a wave in grid units: the fastest cL is 1. */
const unit = (c: number, media: WaveMedium[]) => c / Math.max(...media.map((m) => m.cL));

describe('W05 a plane wave meets the free surface', () => {
  // 30 points per shear wavelength. The face is second order: at 24 points R_LS at L 60 degrees is 0.011 off
  // (DECISIONS 83).
  for (const [wave, angle, nx, want] of [
    ['L', 30, 110, { same: 0.68223, other: 0.93778 }],
    ['L', 60, 64, { same: 0.16688, other: 1.00431 }],
    ['T', 25, 71, { same: 0.29454, other: 0.84435 }],
  ] as const)
    it(`${wave} at ${angle} degrees: both reflections within 0.01 of the exact values`, () => {
      const media = [steel];
      const c = unit(wave === 'L' ? steel.cL : steel.cT, media);
      const other = unit(wave === 'L' ? steel.cT : steel.cL, media);
      const kx = (2 * Math.PI) / nx;
      const w = (kx * c) / Math.sin(angle * DEG);
      const top = 24;
      const lambda = (2 * Math.PI * c) / w;
      const [rx, sx] = [top + Math.round(lambda), top + Math.round(2 * lambda)];
      const vz = c * Math.cos(angle * DEG);
      const sinOther = Math.sin(angle * DEG) * (other / c);
      const vo = other * Math.sqrt(1 - sinOther * sinOther);
      const sigma = (2.5 * 2 * Math.PI) / w;
      // Long enough for the slow, steep low-frequency end of the pulse.
      const steps = Math.ceil(
        (1.6 * ((sx - top) / vz + (rx - top) / Math.min(vz, vo)) + 12 * sigma) / WAVE_DT,
      );
      // The same run with and without the surface: the difference is the reflected wave alone. Without the surface,
      // more metal on top keeps the echo of the absorbing edge out of the record. Always padded: with no pad the two
      // runs are the same grid, and the difference is zero.
      const pad = Math.ceil(5 * sigma * vz);
      const [face, open] = [0, pad].map(
        (p) =>
          layered({
            nx,
            nz: sx + 60 + p,
            row: (j) => (p || j >= top ? 1 : 0),
            media,
            source: { wave: wave === 'L' ? 'P' : 'S', row: sx + p },
            w,
            kx,
            rows: [rx + p],
            steps,
          }).heard[0] as { div: [number, number][]; curl: [number, number][] },
      ) as [
        { div: [number, number][]; curl: [number, number][] },
        { div: [number, number][]; curl: [number, number][] },
      ];
      const [mine, theirs] = wave === 'L' ? (['div', 'curl'] as const) : (['curl', 'div'] as const);
      const inc = full(open[mine], w * WAVE_DT);
      const same = full(minus(face[mine], open[mine]), w * WAVE_DT);
      const conv = full(minus(face[theirs], open[theirs]), w * WAVE_DT);
      // Size of displacement: divergence is w A / cL, curl w A / cT.
      expect(Math.abs(same / inc - want.same), 'same wave').toBeLessThan(0.01);
      expect(Math.abs((conv / inc) * (other / c) - want.other), 'other wave').toBeLessThan(0.01);
    });
});

it('W06 a plane wave from water into steel at 10 degrees: within 0.01 of R07', () => {
  const media = [water, steel];
  const exact = atInterface(water, steel, 'L', Math.sin(10 * DEG) / water.cL).amplitude;
  const cw = unit(water.cL, media);
  const [cl, ct] = [unit(steel.cL, media), unit(steel.cT, media)];
  const nx = 138;
  const kx = (2 * Math.PI) / nx;
  const w = (kx * cw) / Math.sin(10 * DEG);
  const lambda = (2 * Math.PI * cw) / w;
  const [sx, rx] = [30, 30 + Math.round(lambda)];
  const face = rx + Math.round(lambda);
  const st = (kx / w) * ct;
  const vt = ct * Math.sqrt(1 - st * st);
  const below = face + 40;
  const vw = cw * Math.cos(10 * DEG);
  const sigma = (2.5 * 2 * Math.PI) / w;
  const steps = Math.ceil(
    ((face - sx) / vw + Math.max((face - rx) / vw, (below - face) / vt) + 9 * sigma) / WAVE_DT,
  );
  const [both, water1] = [face, Infinity].map(
    (f) =>
      layered({
        nx,
        nz: below + 60,
        row: (j) => (j < f ? 1 : 2),
        media,
        source: { wave: 'P', row: sx },
        w,
        kx,
        rows: [rx, below],
        steps,
      }).heard,
  ) as [{ div: [number, number][]; curl: [number, number][] }[], { div: [number, number][] }[]];
  const inc = full((water1[0] as { div: [number, number][] }).div, w * WAVE_DT);
  const back = full(
    minus((both[0] as { div: [number, number][] }).div, (water1[0] as { div: [number, number][] }).div),
    w * WAVE_DT,
  );
  const inSteel = both[1] as { div: [number, number][]; curl: [number, number][] };
  const tl = full(inSteel.div, w * WAVE_DT);
  const tt = full(inSteel.curl, w * WAVE_DT);
  expect(Math.abs(back / inc - size(exact.RL)), 'reflected').toBeLessThan(0.01);
  expect(Math.abs((tl * cl) / (inc * cw) - size(exact.TL)), 'L in steel').toBeLessThan(0.01);
  expect(Math.abs((tt * ct) / (inc * cw) - size(exact.TT)), 'T in steel').toBeLessThan(0.01);
});
