/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { emptyElements, latticeOf, pairAt, pixelsOf, tfmRows } from '../src/index.ts';
import { readMat, type MatValue } from './mat.ts';

vi.setConfig({ testTimeout: 120_000 });

const field = (v: MatValue | undefined, name: string): MatValue => {
  if (v?.kind !== 'struct' || !v.fields[name]) throw new Error(`no ${name}`);
  return v.fields[name];
};
const values = (v: MatValue) => {
  if (v.kind !== 'number') throw new Error('not numbers');
  return v.re;
};

/** In place, length a power of 2: X_b = sum x_s exp(-2 pi i b s / N). */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j] as number, re[i] as number];
      [im[i], im[j]] = [im[j] as number, im[i] as number];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const [c, s] = [Math.cos((-2 * Math.PI) / size), Math.sin((-2 * Math.PI) / size)];
    for (let start = 0; start < n; start += size) {
      let [wr, wi] = [1, 0];
      for (let k = 0; k < size / 2; k++) {
        const [a, b] = [start + k, start + k + size / 2];
        const [xr, xi] = [re[b] as number, im[b] as number];
        const [tr, ti] = [xr * wr - xi * wi, xr * wi + xi * wr];
        re[b] = (re[a] as number) - tr;
        im[b] = (im[a] as number) - ti;
        re[a] = (re[a] as number) + tr;
        im[a] = (im[a] as number) + ti;
        [wr, wi] = [wr * c - wi * s, wr * s + wi * c];
      }
    }
  }
}

/**
 * Case S23 (PHYSICS.md): the open recording of Velichko and Croxford 2018 (test/data/README.md). Aluminium, 64
 * elements, 0.6 mm apart, 5 MHz. The speed comes from the elastic constants in the paper; the thickness of the block
 * and the time offset of the recording from its back wall, over all element pairs. Then TFM, direct L.
 */
it('S23: a real recording shows the 1 mm hole at 20 mm, within 0.5 mm', () => {
  const file = readMat(
    new Uint8Array(readFileSync(new URL('./data/velichko-croxford-2018-hole-1mm-fmc.mat', import.meta.url))),
  );
  const exp = file.exp_data;
  const xs = values(field(field(exp, 'array'), 'el_xc'));
  const [tx, rx, time, raw] = ['tx', 'rx', 'time', 'time_data'].map((k) => values(field(exp, k))) as [
    Float64Array,
    Float64Array,
    Float64Array,
    Float64Array,
  ];
  const [n, N, f0] = [xs.length, time.length, 5e6];
  const fs = 1 / ((time[1] as number) - (time[0] as number));
  expect([n, N, fs]).toEqual([64, 512, 25e6]);
  // Longitudinal speed of the paper's aluminium: E 69 GPa, Poisson 0.334, 2700 kg/m3. sqrt(E(1-v)/(rho(1+v)(1-2v))).
  const c = Math.sqrt((69e9 * (1 - 0.334)) / (2700 * (1 + 0.334) * (1 - 2 * 0.334)));

  // Spectrum of every trace, then the signal with its carrier taken out: RF = Re(v exp(-2 pi i f0 t)), as in Trace.
  const trace = new Map<string, number>();
  tx.forEach((t, k) => trace.set(`${t} ${rx[k]}`, k));
  const spectra = Array.from({ length: tx.length }, (_, k) => {
    const re = Float64Array.from(raw.subarray(k * N, (k + 1) * N));
    const im = new Float64Array(N);
    fft(re, im);
    return { re, im };
  });
  const bins: number[] = [];
  for (let b = 1; b < N / 2; b++) if ((b * fs) / N >= 0.5e6 && (b * fs) / N <= 10e6) bins.push(b);
  /** v at times first + s dt: sum over b of 2 conj(X_b) / N exp(-2 pi i (f_b - f0) t). */
  const baseband = (i: number, j: number, first: number, dt: number, count: number) => {
    const { re, im } = spectra[trace.get(`${i + 1} ${j + 1}`) as number] as {
      re: Float64Array;
      im: Float64Array;
    };
    const out = new Float64Array(2 * count);
    for (const b of bins) {
      const q = -2 * Math.PI * ((b * fs) / N - f0);
      const [xr, xi] = [(2 * (re[b] as number)) / N, (-2 * (im[b] as number)) / N];
      let [wr, wi] = [Math.cos(q * first), Math.sin(q * first)];
      const [cr, ci] = [Math.cos(q * dt), Math.sin(q * dt)];
      for (let s = 0; s < count; s++) {
        out[2 * s] = (out[2 * s] as number) + xr * wr - xi * wi;
        out[2 * s + 1] = (out[2 * s + 1] as number) + xr * wi + xi * wr;
        [wr, wi] = [wr * cr - wi * ci, wr * ci + wi * cr];
      }
    }
    return out;
  };

  // Back wall: the top of its echo between 14 and 19 us, pairs of different elements.
  const picks: { dx: number; t: number }[] = [];
  for (let i = 0; i < n; i += 3)
    for (let j = i + 3; j < n; j += 3) {
      const v = baseband(i, j, 14e-6, 10e-9, 501);
      let best = 0;
      for (let s = 1; s < 501; s++)
        if (
          Math.hypot(v[2 * s] as number, v[2 * s + 1] as number) >
          Math.hypot(v[2 * best] as number, v[2 * best + 1] as number)
        )
          best = s;
      picks.push({ dx: (xs[j] as number) - (xs[i] as number), t: 14e-6 + best * 10e-9 });
    }
  let used = picks;
  let fit = { err: Infinity, d: 0, zero: 0 };
  const fitAll = () => {
    fit = { err: Infinity, d: 0, zero: 0 };
    for (let d = 40e-3; d <= 60e-3; d += 0.005e-3) {
      const r = used.map((p) => p.t - (2 * Math.hypot(d, p.dx / 2)) / c);
      const zero = r.reduce((a, b) => a + b, 0) / r.length;
      const err = r.reduce((a, b) => a + (b - zero) ** 2, 0);
      if (err < fit.err) fit = { err, d, zero };
    }
  };
  fitAll();
  const rms = () => Math.sqrt(fit.err / used.length);
  used = used.filter((p) => Math.abs(p.t - (2 * Math.hypot(fit.d, p.dx / 2)) / c - fit.zero) < 3 * rms());
  fitAll();
  // The back wall follows one curve: within 30 ns over all pairs (found: 15.8 ns, 49.66 mm, 0.150 us).
  expect(rms()).toBeLessThan(30e-9);

  // Element data, h_ij and h_ji averaged, at the true times (recorded time minus the offset).
  const data = emptyElements(n, f0, 2e-6, 12e-6);
  const [cz, sz] = [Math.cos(2 * Math.PI * f0 * fit.zero), Math.sin(2 * Math.PI * f0 * fit.zero)];
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      const a = baseband(i, j, data.start + fit.zero, data.dt, data.samples);
      const b = baseband(j, i, data.start + fit.zero, data.dt, data.samples);
      const o = 2 * data.samples * pairAt(n, i, j);
      for (let s = 0; s < data.samples; s++) {
        // The carrier was taken out at the recorded time: turn it to the true time.
        const [x, y] = [
          ((a[2 * s] as number) + (b[2 * s] as number)) / 2,
          ((a[2 * s + 1] as number) + (b[2 * s + 1] as number)) / 2,
        ];
        data.values[o + 2 * s] = x * cz - y * sz;
        data.values[o + 2 * s + 1] = x * sz + y * cz;
      }
    }
  const g = pixelsOf({
    frameLeft: -8e-3,
    frameRight: 8e-3,
    frameTop: 14e-3,
    frameBottom: 26e-3,
    pixel: 0.05e-3,
  });
  const L = latticeOf(g);
  const times = new Float32Array(n * L.nx * L.nz);
  for (let e = 0; e < n; e++)
    for (let r = 0; r < L.nz; r++)
      for (let q = 0; q < L.nx; q++)
        times[(e * L.nz + r) * L.nx + q] =
          (Math.hypot(L.x0 + q * L.dx - (xs[e] as number), L.z0 + r * L.dz) / c - data.start / 2) / data.dt;
  const image = tfmRows(data, times, times, true, g);
  let best = 0;
  image.forEach((v, k) => (v > (image[best] as number) ? (best = k) : 0));
  const x = g.left + ((best % g.width) + 0.5) * g.pixel;
  const z = g.top + (Math.floor(best / g.width) + 0.5) * g.pixel;
  // Found: (-0.02, 19.78) mm. The echo comes from the top of the hole; 20 mm is its depth as the record names it.
  expect(Math.abs(x)).toBeLessThan(0.5e-3);
  expect(Math.abs(z - 20e-3)).toBeLessThan(0.5e-3);
});
