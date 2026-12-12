// TOFD for a symmetric probe pair on a flat plate (ROADMAP.md 3.5). Half separation S = PCS/2, wedge delay t0.
//   lateral wave  t = 2S/cL + t0
//   back wall     t = 2√(S² + T²)/cL + t0
//   tip at depth d on the pair centre: t = 2√(S² + d²)/cL + t0   ⇔   d = √((cL(t − t0)/2)² − S²)
//   tip offset dy along the scan:      t = 2√(S² + d² + dy²)/cL + t0   (the D-scan hyperbola)
// Mode-converted back wall (L down, S up): minimum travel time by Fermat's principle.
// Phase (Bloodworth & Debroise, "Using phase relationships in non-symmetric ToFD configurations", e-Journal of NDT,
// July 2023, https://www.ndt.net/?id=28269): in a conventional symmetric set-up the upper-tip signal is opposite in
// phase to the lateral wave and the lower tip has the same phase; the rule can fail for non-symmetric pairs, so only
// symmetric pairs are modelled. Lateral wave and back wall are opposite: the back wall is a free-surface reflection
// (pressure coefficient −1 at normal incidence).
// Dead zones (derived from the formulas above): a tip is resolved from the lateral wave or the back wall when its
// arrival is at least one pulse duration τ away. τ is the −20 dB width of the Gaussian pulse envelope,
// τ = 2σ√(2 ln 10), σ from the −6 dB bandwidth (ascan/conventional.ts).
// LIMITS: timing is exact. Amplitudes are illustrative: probe directivity is the circular-piston 2J1(x)/x of the
// effective crystal width, tip and lateral-wave strengths are constants (not diffraction coefficients), and shadowing
// by cracks is geometric over the first Fresnel zone.
import { addBurst, type Trace } from '../ascan/index.ts';
import { pulseSigma } from '../ascan/conventional.ts';
import { jinc } from '../probe/piston.ts';
import type { Flaw } from '../geometry/flaws.ts';
import { flawPoints, holeShortcut } from '../geometry/flaws.ts';
import type { GrainSeed } from '../geometry/flaws.ts';

export interface TofdSetup {
  pcs: number;
  xc: number;
  thickness: number;
  cL: number;
  cS: number;
  /** Refracted beam angle in the part (rad). */
  angle: number;
  frequency: number;
  /** Wedge delay (s), two-way. */
  t0?: number;
  /** −6 dB fractional bandwidth (default 0.6). */
  bandwidth?: number;
  /** Effective crystal width seen from the part (m), for directivity (default 6 mm). */
  dEff?: number;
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

/** Arrival time of a diffractor at depth d, offset dy along the scan from the pair centre (hyperbola). */
export const hyperbolaTime = (depth: number, S: number, dy: number, c: number, t0 = 0): number => (2 * Math.hypot(S, depth, dy)) / c + t0;

/** Exact arrival from a point (x, z, dy) for transmitter at xe and receiver at xr. */
export const pointTime = (x: number, z: number, dy: number, G: TofdGeometry, c: number, t0 = 0): number =>
  (Math.hypot(x - G.xe, z, dy) + Math.hypot(x - G.xr, z, dy)) / c + t0;

/** Depth from arrival time, or NaN when the time is earlier than the lateral wave. */
export function depthFromTime(t: number, S: number, c: number, t0 = 0): number {
  const q = ((c * (t - t0)) / 2) ** 2 - S * S;
  return q >= 0 ? Math.sqrt(q) : NaN;
}

/** Depth change for a time step dt at depth d: ∂d/∂t = c√(S² + d²)/(2d). */
export const depthPerTime = (d: number, S: number, c: number, dt: number): number => (c * Math.hypot(S, d) * dt) / (2 * d);

/** −20 dB duration of the Gaussian pulse envelope (s). */
export const pulseDuration = (f: number, bandwidth: number): number => 2 * pulseSigma(f, bandwidth) * Math.sqrt(2 * Math.LN10);

export interface DeadZones {
  /** Depth below the surface hidden under the lateral wave (m). */
  lateral: number;
  /** Height above the back wall hidden by the back-wall echo (m). */
  backwall: number;
  tau: number;
}

export function deadZones(s: TofdSetup): DeadZones {
  const S = s.pcs / 2, c = s.cL, T = s.thickness, tau = pulseDuration(s.frequency, s.bandwidth ?? 0.6), h = (c * tau) / 2;
  const lateral = Math.min(T, Math.sqrt((S + h) ** 2 - S * S));
  const inner = Math.hypot(S, T) - h;
  const backwall = inner > S ? T - Math.sqrt(inner * inner - S * S) : T;
  return { lateral, backwall, tau };
}

export function tofdGeometry(s: TofdSetup): TofdGeometry {
  const S = s.pcs / 2, T = s.thickness, xe = s.xc - S, xr = s.xc + S, t0 = s.t0 ?? 0;
  let tmc = Infinity;
  for (let i = 0; i <= 2000; i++) {
    const xb = xe + ((xr - xe) * i) / 2000;
    tmc = Math.min(tmc, Math.hypot(xb - xe, T) / s.cL + Math.hypot(xr - xb, T) / s.cS);
  }
  const tl = (2 * S) / s.cL + t0, tb = (2 * Math.hypot(S, T)) / s.cL + t0;
  const margin = Math.max(1.2e-6, 4 * pulseSigma(s.frequency, s.bandwidth ?? 0.6));
  return { S, xe, xr, tLateral: tl, tBackwall: tb, tModeConverted: tmc + t0, windowStart: Math.max(0, tl - margin), windowEnd: tmc + t0 + margin };
}

export interface TofdScanParams {
  setup: TofdSetup;
  geometry: TofdGeometry;
  /** Probe position along the weld (m). */
  y: number;
  flaws: Flaw[];
  grain: GrainSeed[];
  grainLevel: number;
  /** Scan length along the weld (m); grain is spread over it. */
  scanLength: number;
  attenuationDbPerM: number;
}

const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/**
 * Fraction of the back-wall echo blocked by cracks: straight legs xe → xb → xr through reflection points xb across
 * the first Fresnel zone (radius √(λL/2), L = one leg) are blocked where a crack crosses them; scaled by the crack's
 * overlap with the zone along the scan.
 */
export function backwallShadow(s: TofdSetup, G: TofdGeometry, y: number, flaws: Flaw[]): number {
  const T = s.thickness, lam = s.cL / s.frequency, r = Math.sqrt((lam * Math.hypot(G.S, T)) / 2), N = 41;
  let open = 1;
  for (const fl of flaws) {
    if (fl.kind !== 'crack') continue;
    const zt = fl.z, zb = Math.min(fl.z + fl.size, T), xf = fl.x;
    const fy = overlap(y - r, y + r, fl.y0, fl.y1) / (2 * r);
    if (fy <= 0) continue;
    let blocked = 0;
    for (let i = 0; i < N; i++) {
      const xb = s.xc - r + (2 * r * i) / (N - 1);
      let hit = false;
      if (xf > G.xe && xf < xb) { const z = (T * (xf - G.xe)) / (xb - G.xe); hit = z >= zt && z <= zb; }
      if (!hit && xf > xb && xf < G.xr) { const z = (T * (G.xr - xf)) / (G.xr - xb); hit = z >= zt && z <= zb; }
      if (hit) blocked++;
    }
    open *= 1 - (blocked / N) * fy;
  }
  return 1 - open;
}

/** Fraction of the lateral wave blocked by cracks breaking (or within one wavelength of) the scanning surface. */
export function lateralShadow(s: TofdSetup, G: TofdGeometry, y: number, flaws: Flaw[]): number {
  const lam = s.cL / s.frequency, r = Math.sqrt((lam * G.S) / 2);
  let open = 1;
  for (const fl of flaws) {
    if (fl.kind !== 'crack' || fl.x <= G.xe || fl.x >= G.xr) continue;
    const depthFactor = Math.max(0, Math.min(1, 1 - fl.z / lam));
    open *= 1 - depthFactor * (overlap(y - r, y + r, fl.y0, fl.y1) / (2 * r));
  }
  return 1 - open;
}

export function tofdAScan(p: TofdScanParams): Trace {
  const s = p.setup, G = p.geometry, f = s.frequency, t0 = s.t0 ?? 0, lam = s.cL / f, dEff = s.dEff ?? 6e-3;
  const dt = 1 / (f * 20), K = Math.ceil((G.windowEnd - G.windowStart) / dt), v = new Float32Array(K), sigma = pulseSigma(f, s.bandwidth ?? 0.6);
  const add = (t: number, A: number): void => addBurst(v, G.windowStart, dt, t, A, f, sigma);
  const ux = Math.sin(s.angle), uz = Math.cos(s.angle);
  // One-way directivity of a probe at x0 whose beam axis is (±ux, uz), toward a point (px, pz, dy).
  const dir = (x0: number, sx: number, px: number, pz: number, dy: number): number => {
    const r = Math.hypot(px - x0, pz, dy); if (r < 1e-9) return 0;
    const cs = ((px - x0) * sx * ux + pz * uz) / r; if (cs <= 0) return 0;
    return Math.abs(jinc((Math.PI * dEff * Math.sqrt(Math.max(0, 1 - cs * cs))) / lam));
  };
  const both = (px: number, pz: number, dy: number): number => dir(G.xe, 1, px, pz, dy) * dir(G.xr, -1, px, pz, dy);
  const att = (path: number): number => 10 ** ((-p.attenuationDbPerM * path) / 20);
  const bw = both(s.xc, s.thickness, 0);
  add(G.tLateral, 0.5 * (1 - lateralShadow(s, G, p.y, p.flaws)));
  add(G.tBackwall, -1.1 * bw * att((G.tBackwall - t0) * s.cL) * (1 - backwallShadow(s, G, p.y, p.flaws)));
  add(G.tModeConverted, -0.3 * Math.sqrt(bw));
  const one = (px: number, pz: number, dy: number, A: number, r = 0): void => {
    const de = Math.hypot(px - G.xe, pz, dy), dr = Math.hypot(px - G.xr, pz, dy);
    const near = r ? holeShortcut(r, Math.atan2(px - G.xe, pz), Math.atan2(px - G.xr, pz)) : 0;
    add((de + dr - near) / s.cL + t0, ((A * both(px, pz, dy) * 0.1) / (de + dr)) * att(de + dr));
  };
  for (const fl of p.flaws) {
    const dy = p.y - Math.min(Math.max(p.y, fl.y0), fl.y1);
    for (const q of flawPoints(fl, s.thickness)) {
      if (fl.kind === 'crack' && (!q.tip || q.corner || q.z < 0.05e-3)) continue; // surface- or back-wall-breaking ends have no tip
      one(q.x, q.z, dy, q.a * q.ph, q.r);
    }
  }
  if (p.grainLevel > 0) for (const q of p.grain) {
    const dy = p.y - q.w * p.scanLength;
    if (Math.abs(dy) > 4e-3) continue;
    one(G.xe + q.u * s.pcs, 0.4e-3 + q.v * (s.thickness - 0.8e-3), 0, q.a * p.grainLevel * Math.exp(-((dy / 1.6e-3) ** 2)));
  }
  return { data: v, dt, t0: G.windowStart };
}

/** D-scan: one A-scan per scan position, rows in order of `ys`. */
export function tofdDScan(p: Omit<TofdScanParams, 'y'>, ys: number[]): { rows: Float32Array; samples: number; dt: number; t0: number } {
  const first = tofdAScan({ ...p, y: ys[0] ?? 0 }), n = first.data.length, rows = new Float32Array(n * ys.length);
  rows.set(first.data, 0);
  for (let i = 1; i < ys.length; i++) rows.set(tofdAScan({ ...p, y: ys[i] as number }).data.subarray(0, n), i * n);
  return { rows, samples: n, dt: first.dt, t0: first.t0 };
}
