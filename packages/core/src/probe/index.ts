// Probe and beam geometry. Ported from prototype v0 (index.html `info`, `elemX`).
// Formulas: λ = c/f; near field of a circular piston N = D²f/(4c);
// −6 dB beam-spread half-angle sin γ ≈ 0.51 λ/D (Krautkrämer, Ultrasonic Testing of Materials; ROADMAP.md 3.3).

export const wavelength = (c: number, f: number): number => c / f;

/** Near-field length of a circular crystal of diameter D (m). */
export const nearFieldCircular = (D: number, f: number, c: number): number => (D * D * f) / (4 * c);

/** −6 dB beam-spread half-angle (rad) for a circular crystal. Clamped to asin(0.9) as in the prototype. */
export function beamSpread6dB(D: number, f: number, c: number): number {
  return Math.asin(Math.min(0.9, (0.51 * wavelength(c, f)) / D));
}

/** Element centre positions (m) of a linear array of n elements, pitch p, centred at xc. */
export function elementPositions(n: number, p: number, xc: number): Float64Array {
  return Float64Array.from({ length: n }, (_, i) => xc + (i - (n - 1) / 2) * p);
}

/** Near-field length of an array aperture A (m), N = A²/(4λ). Used to decide when far-field array theory applies. */
export const nearFieldAperture = (A: number, f: number, c: number): number => (A * A) / (4 * wavelength(c, f));

/**
 * Angle (rad) of the first grating lobe for a beam steered to θs, or null when none exists.
 * sin θg = sin θs − sign(θs)·λ/p (array theory; ROADMAP.md 3.4).
 */
export function gratingLobeAngle(steer: number, p: number, f: number, c: number): number | null {
  const s = Math.sin(steer) - Math.sign(Math.sin(steer) || 1) * (wavelength(c, f) / p);
  return Math.abs(s) <= 1 ? Math.asin(s) : null;
}
