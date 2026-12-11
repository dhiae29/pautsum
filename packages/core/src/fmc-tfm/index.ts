// Full matrix capture forward model, phased-array beam synthesis and the total focusing method.
// Ported from prototype v0 (`genFMC`, `beam`, `tfmCompute`), converted to the time domain.
//
// Forward model (Born approximation, point scatterers, 2D):
//   h_ij(t) = Σ_p a_p · E(θ_ip) · E(θ_jp) · 0.02/√(d_ip d_jp) · 10^(−α(d_ip+d_jp)/20) · g(t − (d_ip+d_jp)/c)
// with g a Gaussian-windowed burst stored as an analytic pair (cos, sin), and E(θ) = cos θ · sinc(π w sin θ / λ).
// Back wall by image source. Reciprocity h_ij = h_ji is used: each pair is computed once.
// TFM (Holmes, Drinkwater & Wilcox, NDT&E Int. 38(8), 2005): I(r) = |Σ_i Σ_j h_ij((|r−x_i| + |r−x_j|)/c)|.
// Beam synthesis: a phased-array beam with relative delays τ_n is B(t) = Σ_i Σ_j h_ij(t − τ_i − τ_j),
// exact under the same linear forward model.
// LIMITS (AUDIT.md P4, P9, P10): contact array, L waves only, illustrative amplitudes; the element
// factor is a fluid-style approximation. `interp: 'nearest'` reproduces v0; 'linear' is the default.
import type { Scatterer } from '../geometry/flaws.ts';
import { focalLaw } from '../focal-laws/index.ts';

export type Interp = 'nearest' | 'linear';

export interface FMC {
  re: Float32Array;
  im: Float32Array;
  /** Samples per A-scan. */
  K: number;
  dt: number;
  n: number;
  /** Pairs with |i − j| < band are stored. band = n stores the full matrix. */
  band: number;
  B: number;
}

export interface FmcParams {
  xs: ArrayLike<number>;
  pitch: number;
  band: number;
  tMax: number;
  c: number;
  frequency: number;
  thickness: number;
  attenuationDbPerM: number;
  scatterers: Scatterer[];
}

export const slot = (F: FMC, i: number, j: number): number => (i * F.B + (j - i + F.band - 1)) * F.K;

export function generateFMC(p: FmcParams): FMC {
  const n = p.xs.length, f = p.frequency, c = p.c, lam = c / f, dt = 1 / (6 * f);
  const K = Math.ceil(p.tMax / dt), band = p.band, B = 2 * band - 1;
  const re = new Float32Array(n * B * K), im = new Float32Array(n * B * K);
  const pts = p.scatterers, P = pts.length, el = p.pitch * 0.9, T = p.thickness;
  const ef = (sn: number, cs: number): number => { const ar = (Math.PI * el * sn) / lam; return cs * (Math.abs(ar) < 1e-9 ? 1 : Math.sin(ar) / ar); };
  const D = new Float64Array(n * P), E = new Float64Array(n * P);
  for (let i = 0; i < n; i++) for (let k = 0; k < P; k++) {
    const s = pts[k] as Scatterer, dx = s.x - (p.xs[i] as number), d = Math.hypot(dx, s.z);
    D[i * P + k] = d; E[i * P + k] = ef(dx / d, s.z / d);
  }
  const sq = 0.9 / f, w = Math.ceil((3 * sq) / dt), att = (q: number): number => 10 ** ((-p.attenuationDbPerM * q) / 20);
  const put = (o: number, t: number, A: number): void => {
    const k0 = Math.round(t / dt);
    for (let k = Math.max(0, k0 - w), e = Math.min(K - 1, k0 + w); k <= e; k++) {
      const x = k * dt - t, g = A * Math.exp(-((x / sq) ** 2)), ph = 2 * Math.PI * f * x;
      re[o + k] = (re[o + k] as number) + g * Math.cos(ph);
      im[o + k] = (im[o + k] as number) + g * Math.sin(ph);
    }
  };
  const F: FMC = { re, im, K, dt, n, band, B };
  for (let i = 0; i < n; i++) for (let j = i; j < n && j < i + band; j++) {
    const o = slot(F, i, j);
    for (let k = 0; k < P; k++) {
      const di = D[i * P + k] as number, dj = D[j * P + k] as number, q = di + dj;
      if (q / c >= p.tMax) continue;
      const A = ((pts[k] as Scatterer).a * (E[i * P + k] as number) * (E[j * P + k] as number) * 0.02) / Math.sqrt(di * dj) * att(q);
      if (Math.abs(A) < 2e-4) continue;
      put(o, q / c, A);
    }
    const h = Math.abs((p.xs[i] as number) - (p.xs[j] as number)) / 2, Lb = Math.hypot(h, T), e = ef(h / Lb, T / Lb);
    put(o, (2 * Lb) / c, 0.6 * e * e * Math.sqrt(0.02 / (2 * Lb)) * att(2 * Lb));
    if (j !== i) { const o2 = slot(F, j, i); re.copyWithin(o2, o, o + K); im.copyWithin(o2, o, o + K); }
  }
  return F;
}

export interface Beam { re: Float32Array; env: Float32Array; dt: number }

/** Synthesize one phased-array beam from FMC data. `idx` = active elements, `law` = their relative delays (s). */
export function synthesizeBeam(F: FMC, idx: ArrayLike<number>, law: ArrayLike<number>, K2: number, interp: Interp = 'linear'): Beam {
  const re = new Float32Array(K2), im = new Float32Array(K2);
  for (let a = 0; a < idx.length; a++) for (let b = 0; b < idx.length; b++) {
    const i = idx[a] as number, j = idx[b] as number;
    if (Math.abs(i - j) >= F.band) continue;
    const o = slot(F, i, j), s = ((law[a] as number) + (law[b] as number)) / F.dt;
    if (interp === 'nearest') {
      const si = Math.round(s), k0 = Math.max(0, si), k1 = Math.min(K2, F.K + si);
      for (let k = k0; k < k1; k++) { re[k] = (re[k] as number) + (F.re[o + k - si] as number); im[k] = (im[k] as number) + (F.im[o + k - si] as number); }
    } else {
      // value at fractional source index m − fr, with m = k − floor(s)
      const si = Math.floor(s), fr = s - si, k0 = Math.max(0, si + 1), k1 = Math.min(K2, F.K + si);
      for (let k = k0; k < k1; k++) {
        const m = o + k - si;
        re[k] = (re[k] as number) + (1 - fr) * (F.re[m] as number) + fr * (F.re[m - 1] as number);
        im[k] = (im[k] as number) + (1 - fr) * (F.im[m] as number) + fr * (F.im[m - 1] as number);
      }
    }
  }
  const env = new Float32Array(K2);
  for (let k = 0; k < K2; k++) env[k] = Math.hypot(re[k] as number, im[k] as number);
  return { re, env, dt: F.dt };
}

/** Sectorial scan: one synthesized beam per angle (rad), all elements active, optional focus (sound path, m). */
export function sectorScan(F: FMC, xs: ArrayLike<number>, xc: number, angles: number[], focus: number, c: number, rMax: number, interp: Interp = 'linear'): Beam[] {
  const idx = Array.from({ length: xs.length }, (_, i) => i), K2 = Math.ceil((2 * rMax) / c / F.dt);
  return angles.map((a) => synthesizeBeam(F, idx, focalLaw(xs, xc, a, focus, c), K2, interp));
}

export interface Grid { x0: number; z0: number; dx: number; nx: number; nz: number }

/** TFM image (linear magnitude, not normalised). Pixel (i, j) centre = (x0 + (i+½)dx, z0 + (j+½)dx). */
export function tfm(F: FMC, xs: ArrayLike<number>, c: number, g: Grid, interp: Interp = 'linear'): Float32Array {
  const n = F.n, NP = g.nx * g.nz, q = new Float64Array(n * NP), out = new Float32Array(NP), scale = 1 / (c * F.dt);
  for (let i = 0; i < n; i++) for (let j = 0; j < g.nz; j++) for (let k = 0; k < g.nx; k++)
    q[i * NP + j * g.nx + k] = Math.hypot(g.x0 + (k + 0.5) * g.dx - (xs[i] as number), g.z0 + (j + 0.5) * g.dx) * scale;
  for (let p = 0; p < NP; p++) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const qi = q[i * NP + p] as number;
      for (let j = 0; j < n; j++) {
        if (Math.abs(i - j) >= F.band) continue;
        const s = qi + (q[j * NP + p] as number), o = slot(F, i, j);
        if (interp === 'nearest') {
          const k = Math.floor(s + 0.5);
          if (k < F.K) { re += F.re[o + k] as number; im += F.im[o + k] as number; }
        } else {
          const k = Math.floor(s), fr = s - k;
          if (k + 1 < F.K) {
            re += (1 - fr) * (F.re[o + k] as number) + fr * (F.re[o + k + 1] as number);
            im += (1 - fr) * (F.im[o + k] as number) + fr * (F.im[o + k + 1] as number);
          }
        }
      }
    }
    out[p] = Math.hypot(re, im);
  }
  return out;
}

/** Location of the brightest pixel, optionally only above depth zMax. */
export function imagePeak(img: Float32Array, g: Grid, zMax = Infinity): { x: number; z: number; value: number } {
  let m = -1, bi = 0, bj = 0;
  for (let j = 0; j < g.nz; j++) {
    if (g.z0 + (j + 0.5) * g.dx > zMax) continue;
    for (let i = 0; i < g.nx; i++) { const v = img[j * g.nx + i] as number; if (v > m) { m = v; bi = i; bj = j; } }
  }
  return { x: g.x0 + (bi + 0.5) * g.dx, z: g.z0 + (bj + 0.5) * g.dx, value: m };
}
