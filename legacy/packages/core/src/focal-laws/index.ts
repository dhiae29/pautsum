// Focal laws for a linear array in contact or on a wedge (ROADMAP.md 3.4).
//
// Convention: a relative delay τn (s) per element such that τn + tn is the same for every element, where tn is the travel
// time from element n to the target. Larger τ fires later. The constant is chosen so that time zero is the moment the beam
// leaves the surface at its exit point, so an echo at sound path s arrives at 2s/c.
//  - Focusing on a point at sound path F along β:  τn = F/c2 − tn, tn by Fermat's principle through the wedge
//  - Unfocused steering to angle β: plane wave, slowness p = sin β / c2 along the surface and q = cos α / c1 in the wedge
//    (sin α = p c1):  τn = p (xn − xe) − q hn
// Firing delays (all ≥ 0) are τn − min τ, the form instruments show (τn = (rmax − rn)/c).
// LIMIT: flat interface, 2D.
import { interfaceCrossing } from '../refraction/index.ts';

export interface BeamLaw {
  /** Where the beam axis leaves the surface (m). */
  exitX: number;
  law: Float64Array;
}

/** Law for elements at (xs, height hs) in or on medium c1, steering to β in the part (c2); focus = sound path from the exit point, 0 = none. Null when Snell's law allows no such beam. */
export function refractedLaw(xs: ArrayLike<number>, hs: ArrayLike<number>, angle: number, focus: number, c1: number, c2: number): BeamLaw | null {
  const n = xs.length, p = Math.sin(angle) / c2, sa = p * c1;
  if (Math.abs(sa) >= 1) return null;
  let x = 0, h = 0;
  for (let i = 0; i < n; i++) { x += (xs[i] as number) / n; h += (hs[i] as number) / n; }
  const ca = Math.sqrt(1 - sa * sa), exitX = x + (h * sa) / ca, fx = exitX + focus * Math.sin(angle), fz = focus * Math.cos(angle);
  const law = Float64Array.from({ length: n }, (_, i) => {
    const xi = xs[i] as number, hi = hs[i] as number;
    if (focus <= 0) return p * (xi - exitX) - (hi * ca) / c1;
    const u = hi > 0 ? interfaceCrossing(fx - xi, hi, fz, c1, c2) : 0;
    return focus / c2 - Math.hypot(u, hi) / c1 - Math.hypot(fx - xi - u, fz) / c2;
  });
  return { exitX, law };
}

/** Contact array centred at xc: the case without a wedge. */
export function focalLaw(xs: ArrayLike<number>, xc: number, angle: number, focus: number, c: number): Float64Array {
  const out = new Float64Array(xs.length);
  const fx = xc + focus * Math.sin(angle), fz = focus * Math.cos(angle);
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i] as number;
    out[i] = focus > 0 ? (focus - Math.hypot(x - fx, fz)) / c : ((x - xc) * Math.sin(angle)) / c;
  }
  return out;
}

/** Shift a law so the earliest element fires at 0. */
export function firingDelays(law: ArrayLike<number>): Float64Array {
  let mn = Infinity;
  for (let i = 0; i < law.length; i++) mn = Math.min(mn, law[i] as number);
  return Float64Array.from({ length: law.length }, (_, i) => (law[i] as number) - mn);
}
