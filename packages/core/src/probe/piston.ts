// Circular piston (single-element probe) field.
// Far-field directivity of a baffled circular piston of radius a: D(θ) = 2 J1(x)/x, x = k a sin θ
// (Kinsler, Frey, Coppens & Sanders, Fundamentals of Acoustics, 4th ed., §7.4).
// Exact on-axis pressure amplitude: |p/p0| = |2 sin( (π/λ)(√(z² + a²) − z) )| (same source, §7.4).
// Its last maximum lies at z = (D² − λ²)/(4λ), which tends to the near field N = D²/(4λ).
// LIMITS: continuous-wave field of a rigid piston in a fluid-like medium. Pulsed fields smooth the
// near-field oscillations; solids add mode conversion at the edges. Used for beam plots and directivity.

/** Bessel function J1 by its integral J1(x) = (1/π)∫₀^π cos(τ − x sin τ) dτ (DLMF 10.9.2), Simpson rule. */
export function besselJ1(x: number): number {
  const n = 96, h = Math.PI / n;
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const t = i * h, w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2;
    s += w * Math.cos(t - x * Math.sin(t));
  }
  return (s * h) / 3 / Math.PI;
}

/** 2 J1(x) / x, equal to 1 at x = 0. */
export function jinc(x: number): number {
  return Math.abs(x) < 1e-6 ? 1 - (x * x) / 8 : (2 * besselJ1(x)) / x;
}

/** Pulse-echo (two-way) directivity amplitude at angle θ off axis for crystal diameter D. */
export function directivityPE(theta: number, D: number, lambda: number): number {
  const v = jinc((Math.PI * D * Math.sin(theta)) / lambda);
  return v * v;
}

/**
 * Constant K in sin γ = K λ / D for a given level (dB, negative) of the far-field beam.
 * pulseEcho = true uses the two-way pattern (2J1(x)/x)². level = −Infinity gives the first null.
 */
export function spreadConstant(levelDb: number, pulseEcho: boolean): number {
  const x0 = 3.8317059702; // first zero of J1
  if (!Number.isFinite(levelDb)) return x0 / Math.PI;
  const target = 10 ** (levelDb / 20), f = (x: number): number => (pulseEcho ? jinc(x) ** 2 : jinc(x)) - target;
  let lo = 1e-6, hi = x0;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
  return lo / Math.PI;
}

/** Beam half-angle (rad) at the given level, or null if the beam does not fall that far (sin > 1). */
export function beamHalfAngle(levelDb: number, D: number, lambda: number, pulseEcho = true): number | null {
  const s = (spreadConstant(levelDb, pulseEcho) * lambda) / D;
  return s <= 1 ? Math.asin(s) : null;
}

/** Exact on-axis continuous-wave pressure amplitude relative to the face pressure. */
export function onAxisPressure(z: number, a: number, lambda: number): number {
  return Math.abs(2 * Math.sin((Math.PI / lambda) * (Math.sqrt(z * z + a * a) - z)));
}
