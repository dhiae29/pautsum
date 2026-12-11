// Rectangular crystal.
// Near field (Evident, "A Review of Conventional Beam Characteristics",
// https://ims.evidentscientific.com/en/learn/ndt-tutorials/transducers/characteristics, checked 2026-12-11):
//   N = k L² f / (4c), k from the ratio short/long side (table below). The page's formula is an image; that L
//   is the long side is confirmed independently here by the exact on-axis field (validation case rect-near-field).
// Exact on-axis field of any flat piston, by integrating the Rayleigh integral in polar coordinates about the
// axis foot (derived; reduces to Kinsler's circular result when R(φ) is constant):
//   p(z)/p0 = (1/2π) |∫₀^{2π} (e^{ik R(φ)} − e^{ikz}) dφ|,  R(φ) = √(ρ(φ)² + z²), ρ(φ) = edge distance at angle φ.
// Far-field directivity in the plane of side a: sinc(π a sin θ / λ) (Kinsler et al. §7.4 for a rectangular piston).

const K_TABLE: Array<[number, number]> = [[0.3, 0.99], [0.4, 1.0], [0.5, 1.01], [0.6, 1.04], [0.7, 1.09], [0.8, 1.15], [0.9, 1.25], [1.0, 1.37]];

/** Aspect-ratio factor k (linear interpolation in the published table; 0.99 below a ratio of 0.3). */
export function rectNearFieldFactor(a: number, b: number): number {
  const r = Math.min(a, b) / Math.max(a, b);
  if (r <= 0.3) return 0.99;
  for (let i = 1; i < K_TABLE.length; i++) {
    const [r0, k0] = K_TABLE[i - 1] as [number, number], [r1, k1] = K_TABLE[i] as [number, number];
    if (r <= r1) return k0 + ((k1 - k0) * (r - r0)) / (r1 - r0);
  }
  return 1.37;
}

/** Near field of a rectangular crystal a × b (m). */
export function nearFieldRect(a: number, b: number, f: number, c: number): number {
  const L = Math.max(a, b);
  return (rectNearFieldFactor(a, b) * L * L * f) / (4 * c);
}

/** Exact continuous-wave on-axis pressure of a rectangular piston a × b, relative to the face pressure. */
export function onAxisPressureRect(z: number, a: number, b: number, lambda: number, n = 4096): number {
  const k = (2 * Math.PI) / lambda;
  let re = 0, im = 0;
  for (let i = 0; i < n; i++) {
    const phi = ((i + 0.5) * 2 * Math.PI) / n, c = Math.abs(Math.cos(phi)), s = Math.abs(Math.sin(phi));
    const rho = Math.min(c > 1e-12 ? a / (2 * c) : Infinity, s > 1e-12 ? b / (2 * s) : Infinity);
    const R = Math.sqrt(rho * rho + z * z);
    re += Math.cos(k * R) - Math.cos(k * z);
    im += Math.sin(k * R) - Math.sin(k * z);
  }
  return Math.hypot(re, im) / n; // (1/2π)·(2π/n)·|Σ|
}

/** Location of the last on-axis maximum, searching from zMax towards the probe. */
export function lastAxialMaximum(p: (z: number) => number, zMin: number, zMax: number, step: number): number {
  let prev = p(zMax), z = zMax - step, cur = p(z);
  while (z - step > zMin) {
    const next = p(z - step);
    if (cur > prev && cur >= next) return z;
    prev = cur; cur = next; z -= step;
  }
  return NaN;
}

export const sinc = (x: number): number => (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x);

/** Pulse-echo directivity of a crystal of width a in the beam plane. */
export function directivityRectPE(theta: number, a: number, lambda: number): number {
  const v = sinc((Math.PI * a * Math.sin(theta)) / lambda);
  return v * v;
}

/** Beam half-angle (rad) at a pulse-echo level (dB, negative) for width a, or null. */
export function beamHalfAngleRect(levelDb: number, a: number, lambda: number): number | null {
  const target = 10 ** (levelDb / 20);
  let lo = 1e-9, hi = Math.PI; // sinc² falls monotonically to its first zero at x = π
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (sinc(m) ** 2 > target) lo = m; else hi = m; }
  const s = (lo * lambda) / (Math.PI * a);
  return s <= 1 ? Math.asin(s) : null;
}
