// Conventional (single-element) pulse-echo A-scan on a flat plate, straight or angle beam.
//
// Pulse: Gaussian-windowed tone burst g(t) = exp(−t²/σ²) cos 2πf t. Its spectrum is Gaussian with
// −6 dB full width B·f when σ = 2√(ln 2) / (π B f) (direct Fourier transform; checked in validation).
//
// Echo amplitudes relative to the pressure at the crystal face, far field (s ≥ N), on axis
// (derived from the far-field piston on-axis pressure π a²/(λ r); Krautkrämer, Ultrasonic Testing of
// Materials, DGS chapter, gives the same distance laws):
//   back wall            H = π D² / (8 λ s)                       (−6 dB per doubling of s)
//   flat-bottom hole, d  H = π² D² d² / (16 λ² s²)                  (−12 dB per doubling)
//   side-drilled hole, d H = (π D² / (4 λ s)) · √(d / (8 s))        (−9 dB per doubling;
//                         geometric-optics reflection from a cylinder, valid for k d/2 ≫ 1)
// Off-axis: pulse-echo directivity (2J1(x)/x)², x = π D sin θ / λ. A flat-bottom hole re-radiates with its
// own piston pattern about its face normal. Attenuation 10^(−α·2s/20). Skip legs by mirror images in the
// plate surfaces, each shear bounce scaled by |R_SS(β)| (refraction/interfaces.ts).
// Angle beams: the crystal seen from the part is D·cos β / cos α wide in the incidence plane, and the wedge
// path l_w shortens the near field by l_w·c_w/c (equal Fresnel number; paraxial).
//
// LIMITS (shown in the UI): near field (s < N) amplitudes are held at their value at N, not modelled;
// 2D in the incidence plane; |R| only (phase shift of total reflection ignored); longitudinal angle beams
// stop at the first leg; transmission and wedge attenuation are single factors; grain noise is illustrative.
import { addBurst, type Trace } from './index.ts';
import { directivityPE, jinc } from '../probe/piston.ts';
import { freeSurfaceSV } from '../refraction/interfaces.ts';
import type { GrainSeed } from '../geometry/flaws.ts';

export type Reflector = { kind: 'sdh' | 'fbh'; x: number; z: number; d: number };

export interface ConventionalSetup {
  frequency: number;
  /** −6 dB fractional bandwidth, e.g. 0.6 for 60 %. */
  bandwidth: number;
  crystalD: number;
  /** Velocity of the chosen wave mode in the part. */
  cPart: number;
  cL: number;
  cS: number | null;
  mode: 'L' | 'S';
  /** Refracted beam angle in the part (rad). */
  beta: number;
  /** Wedge path on the beam axis, wedge velocity and wedge angle; null for a contact straight probe. */
  wedge: { path: number; c: number; angle: number } | null;
  /** Two-way interface amplitude factor (energy transmission, see interfaces.ts); 1 for direct contact. */
  transmission: number;
  /** Index point position along the surface (m). */
  indexX: number;
  thickness: number;
  attenuationDbPerM: number;
  reflectors: Reflector[];
  /** Displayed sound-path range (m). */
  range: number;
  backwall: boolean;
  /** Number of beam legs to follow (1 = direct only). */
  legs: number;
  grain?: { seeds: GrainSeed[]; level: number; blockLength: number };
}

export interface Echo { kind: 'sdh' | 'fbh' | 'backwall' | 'grain'; s: number; amp: number; leg: number }

export interface ConventionalResult {
  /** Signed RF trace relative to the face pressure, time zero at beam entry into the part. */
  trace: Trace;
  lambda: number;
  /** Crystal width seen from the part in the incidence plane. */
  dEff: number;
  /** Near field in the part, after the wedge correction (m, ≥ 0). */
  nearField: number;
  echoes: Echo[];
}

/** Pulse width parameter σ (s) for a −6 dB fractional bandwidth B. */
export const pulseSigma = (f: number, B: number): number => (2 * Math.sqrt(Math.LN2)) / (Math.PI * B * f);

/** A centred burst of n samples (for tests and pulse plots). */
export function burst(f: number, B: number, dt: number, n: number): Float32Array {
  const v = new Float32Array(n);
  addBurst(v, 0, dt, (n / 2) * dt, 1, f, pulseSigma(f, B));
  return v;
}

/** Leg n image depth of a point at depth z in a plate of thickness T (n = 1 is the direct path). */
export const imageDepth = (z: number, n: number, T: number): number => (n % 2 ? (n - 1) * T + z : n * T - z);

export function conventionalAScan(p: ConventionalSetup): ConventionalResult {
  const f = p.frequency, c = p.cPart, lambda = c / f, T = p.thickness;
  const cosA = p.wedge ? Math.cos(p.wedge.angle) : 1;
  const dEff = p.wedge ? (p.crystalD * Math.cos(p.beta)) / cosA : p.crystalD;
  const nearField = Math.max(0, (dEff * dEff) / (4 * lambda) - (p.wedge ? (p.wedge.path * p.wedge.c) / c : 0));
  const dt = 1 / (20 * f), K = Math.ceil((2 * p.range) / c / dt) + 1, v = new Float32Array(K), sigma = pulseSigma(f, p.bandwidth);
  const echoes: Echo[] = [];
  const add = (s: number, A: number, kind: Echo['kind'], leg: number): void => {
    if (s > p.range + 3 * sigma * c) return;
    addBurst(v, 0, dt, (2 * s) / c, -A, f, sigma); // free-boundary reflectors invert the phase
    if (kind !== 'grain') echoes.push({ kind, s, amp: A, leg });
  };
  const att = (s: number): number => 10 ** ((-p.attenuationDbPerM * 2 * s) / 20);
  const ux = Math.sin(p.beta), uz = Math.cos(p.beta), k = (2 * Math.PI) / lambda;
  const bounce = p.mode === 'S' && p.cS !== null ? (() => { const r = freeSurfaceSV(p.beta, p.cL, p.cS); return Math.hypot(r.re, r.im); })() : 1;
  const legs = p.mode === 'L' && p.beta !== 0 ? 1 : p.beta === 0 ? 1 : Math.max(1, p.legs);
  const far = (s: number): number => Math.max(s, nearField, lambda);
  const sdhLaw = (s: number, d: number): number => ((Math.PI * dEff * dEff) / (4 * lambda * far(s))) * Math.sqrt(d / (8 * far(s)));
  const fbhLaw = (s: number, d: number): number => (Math.PI ** 2 * dEff ** 2 * d * d) / (16 * lambda ** 2 * far(s) ** 2);
  const point = (x: number, z: number, d: number, kind: 'sdh' | 'fbh' | 'grain', gainLin: number): void => {
    for (let n = 1; n <= legs; n++) {
      const zi = imageDepth(z, n, T), dx = x - p.indexX, s = Math.hypot(dx, zi);
      if (s < 1e-4) continue;
      const cs = (dx * ux + zi * uz) / s;
      if (cs <= 0) continue;
      const dir = directivityPE(Math.acos(Math.min(1, cs)), dEff, lambda);
      if (dir < 1e-4) continue;
      let A: number;
      if (kind === 'fbh') A = fbhLaw(s, d) * jinc(k * (d / 2) * (Math.abs(dx) / s)) ** 2;
      else if (kind === 'sdh') A = sdhLaw(s, d);
      else A = sdhLaw(s, 1e-3) * (1e-3 / far(s)) * 10;
      add(s, gainLin * A * dir * att(s) * p.transmission * bounce ** (2 * (n - 1)), kind, n);
    }
  };
  if (p.wedge === null && p.beta === 0) addBurst(v, 0, dt, 0, 1, f, sigma); // initial pulse (transmitter)
  for (const r of p.reflectors) point(r.x, r.z, r.d, r.kind, 1);
  if (p.backwall && p.beta === 0) {
    for (let n = 1; n * T <= p.range + 1e-3; n++) add(n * T, ((Math.PI * dEff * dEff) / (8 * lambda * far(n * T))) * att(n * T) * p.transmission, 'backwall', n);
  }
  if (p.grain && p.grain.level > 0) {
    for (const q of p.grain.seeds) point(q.u * p.grain.blockLength, 0.4e-3 + q.v * (T - 0.8e-3), 0, 'grain', q.a * p.grain.level);
  }
  return { trace: { data: v, dt, t0: 0 }, lambda, dEff, nearField, echoes };
}
