// Pulse-echo A-scan for a single-element contact probe. Ported from prototype v0 (`utScan`).
// Time of flight: t = 2s/c, where s is the one-way sound path (ROADMAP.md 3.3).
// LIMITS (AUDIT.md P2, P3, P4, P7): no wedge (refracted angle given directly), spreading loss
// 0.035/(s + 0.015) is a fitted curve, directivity is a Gaussian fitted to the −6 dB angle,
// back-wall and main-bang amplitudes are illustrative. Timing is exact; amplitudes are not.
import type { Scatterer } from '../geometry/flaws.ts';
import { beamSpread6dB } from '../probe/index.ts';

export interface PulseEchoParams {
  probeX: number;
  /** Refracted beam angle in the part (rad); 0 = straight beam. */
  angle: number;
  /** Velocity of the wave mode in the part (m/s). */
  c: number;
  crystalD: number;
  frequency: number;
  /** Display range as one-way sound path (m). */
  range: number;
  thickness: number;
  attenuationDbPerM: number;
  scatterers: Scatterer[];
}

export interface Trace {
  data: Float32Array;
  /** Sample interval (s). */
  dt: number;
  /** Time of the first sample (s). */
  t0: number;
}

/** Gaussian-windowed tone burst added in place: A·exp(−(τ/σ)²)·cos(2πfτ). */
export function addBurst(v: Float32Array, t0: number, dt: number, tc: number, A: number, f: number, sigma: number): void {
  const w = Math.ceil((3 * sigma) / dt), k0 = Math.round((tc - t0) / dt);
  for (let k = Math.max(0, k0 - w), e = Math.min(v.length - 1, k0 + w); k <= e; k++) {
    const d = t0 + k * dt - tc;
    v[k] = (v[k] as number) + A * Math.exp(-((d / sigma) ** 2)) * Math.cos(2 * Math.PI * f * d);
  }
}

export function pulseEchoAScan(p: PulseEchoParams): Trace {
  const { c, frequency: f, thickness: T } = p;
  const dt = 1 / (6 * f), K = Math.ceil((2 * p.range) / c / dt) + 1, v = new Float32Array(K);
  const sg = Math.sin(beamSpread6dB(p.crystalD, f, c)), sigma = 0.84 / f;
  const add = (t: number, A: number): void => addBurst(v, 0, dt, t, A, f, sigma);
  add(0, 3);
  add(1.4 / f, 1.6);
  const ux = Math.sin(p.angle), uz = Math.cos(p.angle);
  const att = (s: number): number => 10 ** ((-p.attenuationDbPerM * 2 * s) / 20);
  const hit = (px: number, pz: number, a: number): void => {
    const dx = px - p.probeX, d = Math.hypot(dx, pz);
    if (d < 1e-3 || d > p.range + 3e-3) return;
    const cs = (dx * ux + pz * uz) / d;
    if (cs <= 0) return;
    const sn = Math.sqrt(Math.max(0, 1 - cs * cs)), dir = Math.exp(-1.386 * (sn / sg) ** 2);
    if (dir < 1e-3) return;
    add((2 * d) / c, (a * dir * 0.035) / (d + 0.015) * att(d));
  };
  for (const s of p.scatterers) {
    hit(s.x, s.z, s.a);
    if (p.angle !== 0) hit(s.x, 2 * T - s.z, s.a * 0.8); // second leg via back-wall mirror image
  }
  if (p.angle === 0) for (let n = 1; n * T < p.range + 3e-3; n++) add((2 * n * T) / c, ((3 * 0.035) / (T + 0.015)) * 0.6 ** (n - 1) * att(n * T));
  return { data: v, dt, t0: 0 };
}

/** Index of the largest |sample| between times ta and tb. */
export function peakIndex(tr: Trace, ta: number, tb: number): { index: number; time: number; value: number } {
  let m = -1, k = -1;
  const i0 = Math.max(0, Math.floor((ta - tr.t0) / tr.dt)), i1 = Math.min(tr.data.length, Math.ceil((tb - tr.t0) / tr.dt));
  for (let i = i0; i < i1; i++) { const q = Math.abs(tr.data[i] as number); if (q > m) { m = q; k = i; } }
  return { index: k, time: tr.t0 + k * tr.dt, value: m };
}
