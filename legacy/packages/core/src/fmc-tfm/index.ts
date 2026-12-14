// Full matrix capture forward model, phased-array beam synthesis and the total focusing method.
// Ported from prototype v0 (`genFMC`, `beam`, `tfmCompute`), converted to the time domain.
//
// Forward model (Born approximation, point scatterers, 2D):
//   h_ij(t) = Σ_p a_p · E_ip · E_jp · 0.02/√(d_ip d_jp) · 10^(−α(d_ip+d_jp)/20) · g(t − t_ip − t_jp)
// with g a Gaussian-windowed burst stored as an analytic pair (cos, sin). Travel times t, amplitudes E and spreading
// distances d come from rays.ts, for contact arrays and through a wedge. Back wall by image source. Reciprocity h_ij = h_ji is used: each pair is computed and stored once.
// TFM (Holmes, Drinkwater & Wilcox, NDT&E Int. 38(8), 2005): I(r) = |Σ_i Σ_j h_ij((|r−x_i| + |r−x_j|)/c)|.
// Beam synthesis: a phased-array beam with relative delays τ_n is B(t) = Σ_i Σ_j h_ij(t − τ_i − τ_j),
// exact under the same linear forward model.
// LIMITS (AUDIT.md P4): one wave mode at a time and illustrative amplitudes, see rays.ts. `interp: 'nearest'` reproduces v0; 'linear' is the default.
import { holeShortcut, type Scatterer } from '../geometry/flaws.ts';
import { imageDepth, pulseSigma } from '../ascan/conventional.ts';
import { interfaceCrossing } from '../refraction/index.ts';
import { elementRays, type ArrayWedge, type Ray } from './rays.ts';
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
  /** Element width (default 0.9 × pitch). */
  width?: number;
  /** −6 dB fractional bandwidth (default 0.6). */
  bandwidth?: number;
  /** Legs to follow: 2 adds the path that skips once off the back wall, out and back (default 1). */
  legs?: number;
  /** Absent = contact array, longitudinal waves. `c` is always the velocity of the wave mode in the part. */
  wedge?: ArrayWedge;
}

/** Number of stored pairs: h_ij = h_ji, so only j ≥ i is kept. */
export const pairCount = (n: number, band: number): number => n * band - (band * (band - 1)) / 2;

/** Where the A-scan of a pair starts. Rows i hold j = i … i + band − 1; the last rows are shorter and packed. */
export function slot(F: FMC, i: number, j: number): number {
  const a = Math.min(i, j), m = Math.max(0, a - (F.n - F.band));
  return (a * F.band - (m * (m - 1)) / 2 + Math.abs(i - j)) * F.K;
}

export function generateFMC(p: FmcParams): FMC {
  const n = p.xs.length, f = p.frequency, c = p.c, dt = 1 / (6 * f), w = p.wedge, T = p.thickness;
  const K = Math.ceil(p.tMax / dt), band = p.band;
  const re = new Float32Array(pairCount(n, band) * K), im = new Float32Array(pairCount(n, band) * K);
  const height = (i: number): number => (w ? (w.heights[i] as number) : 0);
  const rays = elementRays(f, p.width ?? p.pitch * 0.9, c, w);
  // One image point per scatterer and leg; rays[i * P + k] is the ray from element i to image k.
  const pts = Array.from({ length: p.legs ?? 1 }, (_, l) => p.scatterers.map((s) => ({ s, leg: l + 1, z: imageDepth(s.z, l + 1, T) }))).flat(), P = pts.length;
  const to: Ray[] = [];
  for (let i = 0; i < n; i++) for (const q of pts) to.push(rays.to(q.s.x - (p.xs[i] as number), height(i), q.z, q.leg));
  const sq = pulseSigma(f, p.bandwidth ?? 0.6), half = Math.ceil((3 * sq) / dt), att = (q: number): number => 10 ** ((-p.attenuationDbPerM * q) / 20);
  const put = (o: number, t: number, A: number): void => {
    const k0 = Math.round(t / dt);
    for (let k = Math.max(0, k0 - half), e = Math.min(K - 1, k0 + half); k <= e; k++) {
      const x = k * dt - t, g = A * Math.exp(-((x / sq) ** 2)), ph = 2 * Math.PI * f * x;
      re[o + k] = (re[o + k] as number) + g * Math.cos(ph);
      im[o + k] = (im[o + k] as number) + g * Math.sin(ph);
    }
  };
  const F: FMC = { re, im, K, dt, n, band };
  for (let i = 0; i < n; i++) for (let j = i; j < n && j < i + band; j++) {
    const o = slot(F, i, j);
    for (let k = 0; k < P; k++) {
      const ri = to[i * P + k] as Ray, rj = to[j * P + k] as Ray, s = (pts[k] as { s: Scatterer }).s;
      const t = ri.t + rj.t - (s.r ? holeShortcut(s.r, ri.beta, rj.beta) / c : 0);
      if (t >= p.tMax) continue;
      const A = ((s.a * ri.amp * rj.amp * 0.02) / Math.sqrt(ri.spread * rj.spread)) * att(ri.path + rj.path);
      if (Math.abs(A) < 2e-5) continue;
      put(o, t, A);
    }
    const bw = rays.backwall((p.xs[j] as number) - (p.xs[i] as number), height(i), height(j), T);
    put(o, bw.t, 0.6 * bw.amp * Math.sqrt(0.02 / bw.spread) * att(bw.path));
  }
  return F;
}

export interface Beam { re: Float32Array; env: Float32Array; dt: number }

/** Synthesize one phased-array beam from FMC data. `idx` = active elements, `law` = their relative delays (s). */
export function synthesizeBeam(F: FMC, idx: ArrayLike<number>, law: ArrayLike<number>, K2: number, interp: Interp = 'linear'): Beam {
  const re = new Float32Array(K2), im = new Float32Array(K2);
  // h_ij = h_ji and the delay sum is the same both ways, so each pair is added once with weight 2.
  for (let a = 0; a < idx.length; a++) for (let b = a; b < idx.length; b++) {
    const i = idx[a] as number, j = idx[b] as number, g = a === b ? 1 : 2;
    if (Math.abs(i - j) >= F.band) continue;
    const o = slot(F, i, j), s = ((law[a] as number) + (law[b] as number)) / F.dt;
    if (interp === 'nearest') {
      const si = Math.round(s), k0 = Math.max(0, si), k1 = Math.min(K2, F.K + si);
      for (let k = k0; k < k1; k++) { re[k] = (re[k] as number) + g * (F.re[o + k - si] as number); im[k] = (im[k] as number) + g * (F.im[o + k - si] as number); }
    } else {
      // value at fractional source index m − fr, with m = k − floor(s)
      const si = Math.floor(s), fr = s - si, k0 = Math.max(0, si + 1), k1 = Math.min(K2, F.K + si);
      for (let k = k0; k < k1; k++) {
        const m = o + k - si;
        re[k] = (re[k] as number) + g * ((1 - fr) * (F.re[m] as number) + fr * (F.re[m - 1] as number));
        im[k] = (im[k] as number) + g * ((1 - fr) * (F.im[m] as number) + fr * (F.im[m - 1] as number));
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

/** TFM image (linear magnitude, not normalised), through a wedge when `w` is given. Pixel (i, j) centre = (x0 + (i+½)dx, z0 + (j+½)dx). */
export function tfm(F: FMC, xs: ArrayLike<number>, c: number, g: Grid, interp: Interp = 'linear', w?: { c: number; heights: ArrayLike<number> }): Float32Array {
  const n = F.n, NP = g.nx * g.nz, q = new Float32Array(n * NP), out = new Float32Array(NP), scale = 1 / (c * F.dt);
  for (let i = 0; i < n; i++) for (let j = 0; j < g.nz; j++) for (let k = 0; k < g.nx; k++) {
    const dx = g.x0 + (k + 0.5) * g.dx - (xs[i] as number), z = g.z0 + (j + 0.5) * g.dx, h = w ? (w.heights[i] as number) : 0;
    const u = w && h > 0 ? interfaceCrossing(dx, h, z, w.c, c) : 0;
    q[i * NP + j * g.nx + k] = (Math.hypot(dx - u, z) + (w ? (Math.hypot(u, h) * c) / w.c : 0)) * scale;
  }
  // Blocks of 2048 pixels, pair by pair inside a block, so that all the data in use stays in the processor cache.
  const sr = new Float32Array(NP), si = new Float32Array(NP), half = interp === 'nearest' ? 0.5 : 0, last = F.K - 1;
  for (let p0 = 0; p0 < NP; p0 += 2048) {
    const p1 = Math.min(NP, p0 + 2048);
    for (let i = 0; i < n; i++) for (let j = i; j < n && j < i + F.band; j++) { // reciprocity, as in synthesizeBeam
      const m = i === j ? 1 : 2, o = slot(F, i, j), qi = i * NP, qj = j * NP, re = F.re, im = F.im;
      for (let p = p0; p < p1; p++) {
        const s = (q[qi + p] as number) + (q[qj + p] as number) + half, k = s | 0; // s ≥ 0, so this is the floor
        if (k >= last) continue;
        const fr = half ? 0 : s - k, g0 = m * (1 - fr), g1 = m * fr, e = o + k;
        sr[p] = (sr[p] as number) + g0 * (re[e] as number) + g1 * (re[e + 1] as number);
        si[p] = (si[p] as number) + g0 * (im[e] as number) + g1 * (im[e + 1] as number);
      }
    }
  }
  for (let p = 0; p < NP; p++) out[p] = Math.hypot(sr[p] as number, si[p] as number);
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
