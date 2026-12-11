// Focal laws for a linear contact array. Ported from prototype v0 (`delays`).
// LIMIT: direct contact only (no wedge, no Fermat refraction search yet: Phase 3).
//
// Convention: returns a relative delay τn (s) per element such that τn + rn/c is constant for the
// target, where rn is the element-to-target path. Larger τ fires later.
//  - Unfocused steering to angle θ:  τn = (xn − xc)·sin θ / c
//  - Focusing on a point at sound path F along θ: τn = (F − rn) / c
// Firing delays (all ≥ 0) are τn − min τ, the form instruments show (ROADMAP.md 3.4: τn = (rmax − rn)/c).

export function focalLaw(xs: ArrayLike<number>, xc: number, angle: number, focus: number, c: number): Float64Array {
  const out = new Float64Array(xs.length);
  const fx = xc + focus * Math.sin(angle), fz = focus * Math.cos(angle);
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i] as number;
    out[i] = focus > 0 ? (focus - Math.hypot(x - fx, fz)) / c : ((x - xc) * Math.sin(angle)) / c;
  }
  return out;
}

/** Focusing straight down (0°) on depth F under an aperture centred at xc; zeros when F = 0. */
export function linearLaw(xs: ArrayLike<number>, xc: number, focus: number, c: number): Float64Array {
  return focalLaw(xs, xc, 0, focus, c);
}

/** Shift a law so the earliest element fires at 0. */
export function firingDelays(law: ArrayLike<number>): Float64Array {
  let mn = Infinity;
  for (let i = 0; i < law.length; i++) mn = Math.min(mn, law[i] as number);
  return Float64Array.from({ length: law.length }, (_, i) => (law[i] as number) - mn);
}
