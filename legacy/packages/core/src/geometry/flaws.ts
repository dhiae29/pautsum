// Flaw and scatterer models, ported from prototype v0 (`flawPts`, `scat`).
// LIMITS (see AUDIT.md P5, P6): reflector strengths are illustrative, not from a scattering model;
// crack faces scatter in all directions instead of specularly; cracks are vertical only.

export type FlawKind = 'sdh' | 'pore' | 'crack';

/** A flaw in a flat plate cross-section. Positions in metres; z is depth below the scanning surface. */
export interface Flaw {
  kind: FlawKind;
  x: number;
  /** Centre depth for sdh/pore, top-tip depth for a crack. */
  z: number;
  /** Diameter for sdh/pore, through-wall height for a crack. */
  size: number;
  /** Extent along the weld axis (TOFD scan direction). */
  y0: number;
  y1: number;
}

export interface Scatterer {
  x: number;
  z: number;
  /** Signed relative amplitude (side-drilled hole = 1). */
  a: number;
  /** TOFD phase sign: −1 like the back wall, +1 like the lateral wave. */
  ph: number;
  tip?: boolean;
  corner?: boolean;
  grain?: boolean;
  y?: number;
  /** Radius of a side-drilled hole: the echo path is shorter by `holeShortcut`. */
  r?: number;
}

/**
 * How much shorter the path to a hole of radius r is than the path to its centre: the sound reflects at the surface point
 * between the two directions, 2 r cos((β1 − β2)/2) to first order in r/d (exactly 2r for pulse-echo).
 */
export const holeShortcut = (r: number, beta1: number, beta2: number): number => 2 * r * Math.cos((beta1 - beta2) / 2);

/** Scatterer points for one flaw in a plate of thickness T. */
export function flawPoints(f: Flaw, T: number): Scatterer[] {
  if (f.kind === 'sdh') return [{ x: f.x, z: f.z, a: 1, ph: -1, r: f.size / 2 }];
  if (f.kind === 'pore') return [{ x: f.x, z: f.z, a: 0.45, ph: -1 }];
  const b = Math.min(f.z + f.size, T);
  const pts: Scatterer[] = [{ x: f.x, z: f.z, a: 0.35, ph: -1, tip: true }];
  pts.push(b >= T - 0.05e-3
    ? { x: f.x, z: T - 0.05e-3, a: 1.1, ph: -1, tip: true, corner: true }
    : { x: f.x, z: b, a: 0.35, ph: 1, tip: true });
  for (let k = 1; k < 4; k++) pts.push({ x: f.x, z: f.z + ((b - f.z) * k) / 4, a: 0.12, ph: -1 });
  return pts;
}

/** Seeded grain: positions normalised to [0,1) so they rescale with the block. Park–Miller generator. */
export interface GrainSeed { u: number; v: number; w: number; a: number }

export function generateGrain(seed: number, count: number): GrainSeed[] {
  let s = seed;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({ u: rnd(), v: rnd(), w: rnd(), a: (rnd() < 0.5 ? -1 : 1) * (0.3 + 0.7 * rnd()) }));
}

export interface ScattererOptions {
  thickness: number;
  blockLength: number;
  /** Along-weld extent of the block for grain y positions (prototype: 100 mm). */
  blockWidth?: number;
  grain: GrainSeed[];
  grainLevel: number;
}

/** All scatterers: flaw points followed by grain points. Grain with zero level is skipped. */
export function buildScatterers(flaws: Flaw[], o: ScattererOptions): Scatterer[] {
  const out: Scatterer[] = [];
  for (const f of flaws) out.push(...flawPoints(f, o.thickness));
  if (o.grainLevel > 0) {
    const m = 0.4e-3, W = o.blockWidth ?? 0.1;
    for (const q of o.grain) out.push({ x: q.u * o.blockLength, z: m + q.v * (o.thickness - 2 * m), y: q.w * W, a: q.a * o.grainLevel, ph: Math.sign(q.a), grain: true });
  }
  return out;
}
