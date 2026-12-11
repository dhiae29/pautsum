// TOFD geometry and A-scan synthesis. Ported from prototype v0 (`tofdGeo`, `tofdScan`).
// Geometry (ROADMAP.md 3.5), half separation S = PCS/2, wedge delay t0:
//   lateral wave  t = 2S/cL + t0
//   back wall     t = 2√(S² + T²)/cL + t0
//   tip at depth d: t = 2√(S² + d²)/cL + t0   ⇔   d = √((cL(t − t0)/2)² − S²)
// Mode-converted back wall (L down, S up): minimum travel time by Fermat's principle.
// LIMITS (AUDIT.md P6, P8): probe directivity is a Gaussian 26° wide; tip diffraction and lateral-wave
// amplitudes are illustrative; a crack reaching the back wall does not shadow it. Timing is exact.
import { addBurst, type Trace } from '../ascan/index.ts';
import type { Flaw } from '../geometry/flaws.ts';
import { flawPoints } from '../geometry/flaws.ts';
import type { GrainSeed } from '../geometry/flaws.ts';

export interface TofdSetup {
  pcs: number;
  xc: number;
  thickness: number;
  cL: number;
  cS: number;
  /** Nominal beam angle (rad). */
  angle: number;
  frequency: number;
  /** Wedge delay (s). Prototype v0 had none; defaults to 0. */
  t0?: number;
}

export interface TofdGeometry {
  S: number;
  xe: number;
  xr: number;
  tLateral: number;
  tBackwall: number;
  tModeConverted: number;
  windowStart: number;
  windowEnd: number;
}

/** PCS that makes the beam axes cross at `fraction` of the wall thickness: 2·fraction·T·tan θ. */
export const optimalPcs = (T: number, angle: number, fraction = 2 / 3): number => 2 * fraction * T * Math.tan(angle);

export const tipTime = (depth: number, S: number, c: number, t0 = 0): number => (2 * Math.hypot(S, depth)) / c + t0;

/** Depth from arrival time, or NaN when the time is earlier than the lateral wave. */
export function depthFromTime(t: number, S: number, c: number, t0 = 0): number {
  const q = ((c * (t - t0)) / 2) ** 2 - S * S;
  return q >= 0 ? Math.sqrt(q) : NaN;
}

export function tofdGeometry(s: TofdSetup): TofdGeometry {
  const S = s.pcs / 2, T = s.thickness, xe = s.xc - S, xr = s.xc + S, t0 = s.t0 ?? 0;
  let tmc = Infinity;
  for (let i = 0; i <= 2000; i++) {
    const xb = xe + ((xr - xe) * i) / 2000;
    tmc = Math.min(tmc, Math.hypot(xb - xe, T) / s.cL + Math.hypot(xr - xb, T) / s.cS);
  }
  const tl = (2 * S) / s.cL + t0, tb = (2 * Math.hypot(S, T)) / s.cL + t0;
  return { S, xe, xr, tLateral: tl, tBackwall: tb, tModeConverted: tmc + t0, windowStart: Math.max(0, tl - 1.2e-6), windowEnd: tmc + t0 + 1.2e-6 };
}

export interface TofdScanParams {
  setup: TofdSetup;
  geometry: TofdGeometry;
  /** Probe position along the weld (m). */
  y: number;
  flaws: Flaw[];
  grain: GrainSeed[];
  grainLevel: number;
  blockLength: number;
  attenuationDbPerM: number;
}

export function tofdAScan(p: TofdScanParams): Trace {
  const s = p.setup, G = p.geometry, f = s.frequency, T = s.thickness, t0 = s.t0 ?? 0;
  const dt = 1 / (f * 20), K = Math.ceil((G.windowEnd - G.windowStart) / dt), v = new Float32Array(K), sigma = 0.45 / f;
  const add = (t: number, A: number): void => addBurst(v, G.windowStart, dt, t, A, f, sigma);
  const nominal = s.angle / (Math.PI / 180);
  const dir = (aDeg: number): number => Math.exp(-(((aDeg - nominal) / 26) ** 2));
  const att = (path: number): number => 10 ** ((-p.attenuationDbPerM * path) / 20);
  const bwAngle = Math.atan2(G.S, T) / (Math.PI / 180);
  add(G.tLateral, 0.5);
  add(G.tBackwall, -1.1 * dir(bwAngle) ** 2 * att((G.tBackwall - t0) * s.cL));
  add(G.tModeConverted, -0.3 * dir(bwAngle));
  const one = (px: number, pz: number, dy: number, A: number): void => {
    const de = Math.hypot(px - G.xe, pz, dy), dr = Math.hypot(px - G.xr, pz, dy);
    const ae = Math.atan2(Math.hypot(px - G.xe, dy), pz) / (Math.PI / 180), ar = Math.atan2(Math.hypot(px - G.xr, dy), pz) / (Math.PI / 180);
    add((de + dr) / s.cL + t0, (A * dir(ae) * dir(ar) * 0.1) / (de + dr) * att(de + dr) * Math.exp(-((dy / 9e-3) ** 2)));
  };
  for (const fl of p.flaws) {
    const dy = p.y - Math.min(Math.max(p.y, fl.y0), fl.y1);
    for (const q of flawPoints(fl, T)) {
      if (fl.kind === 'crack' && !q.tip) continue;
      one(q.x, q.z, dy, q.a * q.ph * (q.corner ? 0.4 : 1));
    }
  }
  if (p.grainLevel > 0) for (const q of p.grain) {
    const dy = p.y - q.w * 0.1;
    if (Math.abs(dy) > 4e-3) continue;
    one(q.u * p.blockLength, 0.4e-3 + q.v * (T - 0.8e-3), 0, q.a * p.grainLevel * Math.exp(-((dy / 1.6e-3) ** 2)));
  }
  return { data: v, dt, t0: G.windowStart };
}
