// Refraction and wedge geometry (ROADMAP.md 3.2).
// Snell's law for each wave mode: sin θ1 / c1 = sin θ2 / c2 (any UT textbook, e.g. Krautkrämer,
// Ultrasonic Testing of Materials). Critical angle: sin θc = c1 / c2 when c1 < c2.
// LIMITS: flat interface, plane-wave (ray) refraction; the beam's angular spread is handled in probe/.

/** Refracted angle (rad) or null when the wave is evanescent (past the critical angle). */
export function refract(theta1: number, c1: number, c2: number): number | null {
  const s = (Math.sin(theta1) * c2) / c1;
  return Math.abs(s) <= 1 ? Math.asin(s) : null;
}

/** Critical angle (rad) from medium 1 into medium 2, or null when c1 ≥ c2. */
export function criticalAngle(c1: number, c2: number): number | null {
  return c1 < c2 ? Math.asin(c1 / c2) : null;
}

/** Wedge (incidence) angle that gives the refracted angle `refracted` in the part, or null if impossible. */
export function wedgeAngleFor(refracted: number, cWedge: number, cPart: number): number | null {
  return refract(refracted, cPart, cWedge);
}

export interface WedgeSpec {
  /** Wedge (incidence) angle from the surface normal (rad). */
  angle: number;
  /** Longitudinal velocity in the wedge (m/s). */
  c: number;
  /** Height of the crystal centre above the part surface, measured along the normal (m). */
  height: number;
}

/** Below the first critical angle both L and S enter the part; between the two only S; past the second neither (surface wave). */
export type ModeRegime = 'mixed' | 'shear-only' | 'none';

export interface WedgeResult {
  angleL: number | null;
  angleS: number | null;
  firstCritical: number | null;
  secondCritical: number | null;
  regime: ModeRegime;
  /** Beam-axis path in the wedge (m): h / cos α. */
  wedgePath: number;
  /** Horizontal distance from the crystal centre to the exit (index) point (m): h tan α. */
  indexOffset: number;
  /** Two-way wedge delay (s): 2 l / c. */
  wedgeDelay: number;
}

export function wedgeOnPart(w: WedgeSpec, cL: number, cS: number | null): WedgeResult {
  const angleL = refract(w.angle, w.c, cL), angleS = cS === null ? null : refract(w.angle, w.c, cS);
  const regime: ModeRegime = angleL !== null ? 'mixed' : angleS !== null ? 'shear-only' : 'none';
  const wedgePath = w.height / Math.cos(w.angle);
  return {
    angleL, angleS, regime,
    firstCritical: criticalAngle(w.c, cL),
    secondCritical: cS === null ? null : criticalAngle(w.c, cS),
    wedgePath, indexOffset: w.height * Math.tan(w.angle), wedgeDelay: (2 * wedgePath) / w.c,
  };
}

/** Full skip distance on a flat plate: 2 T tan β. */
export const skipDistance = (T: number, beta: number): number => 2 * T * Math.tan(beta);
