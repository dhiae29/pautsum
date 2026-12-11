// Oblique-incidence interface coefficients.
//
// 1) Wedge to part. The couplant layer passes only longitudinal stress, so the wedge is treated as a
//    fluid on an elastic solid. Displacement-potential ratios (Brekhovskikh, Waves in Layered Media,
//    1980, ch. 1; also Rose, Ultrasonic Waves in Solid Media, 1999):
//      Z1 = ρ1 c1 / cos θ1, ZL = ρ2 cL / cos θL, ZS = ρ2 cS / cos θS, Z = ZL cos² 2θS + ZS sin² 2θS
//      R = (Z − Z1)/(Z + Z1),  ΦL = (ρ1/ρ2)·2 ZL cos 2θS /(Z + Z1),  ΨS = −(ρ1/ρ2)·2 ZS sin 2θS /(Z + Z1)
//    Energy fractions (normal flux): E_R = |R|², E_L = |ΦL|² ρ2 c1 Re(cos θL) / (ρ1 cL cos θ1), likewise E_S.
//    The test suite checks E_R + E_L + E_S = 1 at every angle, which is an independent check of these formulas.
//    Past a critical angle cos θ becomes imaginary (evanescent wave) and carries no energy.
//
// 2) Shear (SV) wave at a free (traction-free) surface, κ = cL/cS, sin θL = κ sin θS
//    (Achenbach, Wave Propagation in Elastic Solids, 1973, §5.6):
//      R_SS = (sin 2θS sin 2θL − κ² cos² 2θS) / (sin 2θS sin 2θL + κ² cos² 2θS)
//    Past θS = asin(1/κ) no longitudinal wave is converted and |R_SS| = 1.
//
// Pulse-echo two-way amplitude factor through the interface = E (energy transmission) by reciprocity
// (Auld, Acoustic Fields and Waves in Solids, 1990). This is a model assumption, stated in the UI.

export interface C { re: number; im: number }
const c = (re: number, im = 0): C => ({ re, im });
const add = (a: C, b: C): C => c(a.re + b.re, a.im + b.im);
const sub = (a: C, b: C): C => c(a.re - b.re, a.im - b.im);
const mul = (a: C, b: C): C => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a: C, b: C): C => { const d = b.re * b.re + b.im * b.im; return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const abs2 = (a: C): number => a.re * a.re + a.im * a.im;
const scale = (a: C, k: number): C => c(a.re * k, a.im * k);

/** cos θ for a refracted wave with sin θ = s; imaginary (decaying branch) when s > 1. */
function cosFromSin(s: number): C {
  return s <= 1 ? c(Math.sqrt(1 - s * s)) : c(0, Math.sqrt(s * s - 1));
}

export interface EnergySplit {
  /** Reflected energy fraction in the wedge. */
  R: number;
  /** Transmitted longitudinal energy fraction. */
  TL: number;
  /** Transmitted shear energy fraction. */
  TS: number;
}

export function fluidSolidEnergy(theta1: number, rho1: number, c1: number, rho2: number, cL: number, cS: number): EnergySplit {
  const s1 = Math.sin(theta1), cos1 = Math.cos(theta1);
  const sL = (s1 * cL) / c1, sS = (s1 * cS) / c1;
  const cosL = cosFromSin(sL), cosS = cosFromSin(sS);
  // sin 2θS = 2 sS cos θS, cos 2θS = 1 − 2 sS² (real)
  const sin2S = scale(cosS, 2 * sS), cos2S = 1 - 2 * sS * sS;
  const Z1 = c((rho1 * c1) / cos1), ZL = div(c(rho2 * cL), cosL), ZS = div(c(rho2 * cS), cosS);
  const Z = add(scale(ZL, cos2S * cos2S), mul(ZS, mul(sin2S, sin2S)));
  const den = add(Z, Z1);
  const R = div(sub(Z, Z1), den);
  const PL = scale(div(scale(ZL, 2 * cos2S), den), rho1 / rho2);
  const PS = scale(div(mul(ZS, scale(sin2S, 2)), den), -rho1 / rho2);
  const TL = (abs2(PL) * rho2 * c1 * cosL.re) / (rho1 * cL * cos1);
  const TS = (abs2(PS) * rho2 * c1 * cosS.re) / (rho1 * cS * cos1);
  return { R: abs2(R), TL, TS };
}

/** Complex reflection coefficient of an SV wave at a free surface. */
export function freeSurfaceSV(thetaS: number, cL: number, cS: number): C {
  const k = cL / cS, sS = Math.sin(thetaS), sL = k * sS;
  const sin2S = Math.sin(2 * thetaS), cos2S = Math.cos(2 * thetaS);
  const sin2L = scale(cosFromSin(sL), 2 * sL);
  const a = scale(sin2L, sin2S), b = c(k * k * cos2S * cos2S);
  return div(sub(a, b), add(a, b));
}

/** |R| of a longitudinal wave at normal incidence on a free surface: 1 (phase inverted). */
export const freeSurfaceNormal = (): C => c(-1);
