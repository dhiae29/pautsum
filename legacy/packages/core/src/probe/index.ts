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
 * Grating lobes of an array steered to β in the part, as angles in the part (rad).
 * In the medium under the elements, measured from the array normal: sin ψg = sin ψs + m λ1/p, m = ±1, ±2, … (array theory;
 * ROADMAP.md 3.4). Each lobe is then refracted into the part by Snell's law; lobes that cannot enter are left out.
 * `level` is the two-way level against the main beam from the element factor sinc(π w sin ψ/λ1)·cos ψ (amplitude ratio).
 * Contact array: c1 = c2 and tilt = 0.
 */
export function gratingLobes(steer: number, o: { pitch: number; width: number; frequency: number; c1: number; c2: number; tilt: number }): Array<{ angle: number; level: number }> {
  const sa = (Math.sin(steer) * o.c1) / o.c2, lam = o.c1 / o.frequency, out: Array<{ angle: number; level: number }> = [];
  if (Math.abs(sa) >= 1) return out;
  const psi = Math.asin(sa) - o.tilt, element = (q: number): number => { const x = (Math.PI * o.width * Math.sin(q)) / lam; return Math.cos(q) * (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x); };
  const M = Math.ceil((2 * o.pitch) / lam);
  for (let m = -M; m <= M; m++) {
    const g = Math.sin(psi) + (m * lam) / o.pitch;
    if (m === 0 || Math.abs(g) >= 1) continue;
    const q = Math.asin(g), wedge = q + o.tilt, sb = (Math.sin(wedge) * o.c2) / o.c1;
    if (Math.abs(wedge) >= Math.PI / 2 || Math.abs(sb) >= 1) continue;
    out.push({ angle: Math.asin(sb), level: (element(q) / element(psi)) ** 2 });
  }
  return out;
}
