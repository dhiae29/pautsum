// Distance-amplitude correction (DAC) and time-corrected gain (TCG).
// DAC: the curve through recorded reference echoes, drawn straight between points on a dB scale
// (as flaw detectors draw it), held flat beyond the first and last points.
// TCG: the gain that brings the DAC to the level of its first point: G(s) = 20 log10(A(s0) / DAC(s)).
// This tool draws curves only. It never labels an echo as acceptable or rejectable.

export interface DacPoint {
  /** Sound path (m). */
  s: number;
  /** Echo amplitude with the gain removed (linear, relative). */
  amp: number;
}

export function sortDac(points: DacPoint[]): DacPoint[] {
  return [...points].filter((p) => p.amp > 0).sort((a, b) => a.s - b.s);
}

export function dacAt(points: DacPoint[], s: number): number {
  const p = sortDac(points);
  if (p.length === 0) return NaN;
  const first = p[0] as DacPoint, last = p[p.length - 1] as DacPoint;
  if (s <= first.s) return first.amp;
  if (s >= last.s) return last.amp;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1] as DacPoint, b = p[i] as DacPoint;
    if (s <= b.s) { const u = (s - a.s) / (b.s - a.s); return Math.exp(Math.log(a.amp) * (1 - u) + Math.log(b.amp) * u); }
  }
  return last.amp;
}

/** TCG gain (dB) at sound path s; 0 at and before the first point. */
export function tcgGainDb(points: DacPoint[], s: number): number {
  const p = sortDac(points);
  if (p.length === 0) return 0;
  return 20 * Math.log10((p[0] as DacPoint).amp / dacAt(p, s));
}
