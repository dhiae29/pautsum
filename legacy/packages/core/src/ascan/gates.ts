// Gates and position readouts, in the vocabulary of flaw detectors (ROADMAP.md 6).
// Sound path s = c t / 2. Depth on a flat plate: d = s cos β folded at the plate surfaces (skip legs).
// Surface distance from the index point: s sin β.

export interface Gate {
  /** Gate start and width as sound path (m). */
  start: number;
  width: number;
  /** Threshold as a fraction of full screen height (0..1). */
  threshold: number;
}

export interface GateReading {
  /** Amplitude as a fraction of full screen height (may exceed 1 when saturated). */
  amplitude: number;
  s: number;
  t: number;
  depth: number;
  surface: number;
  leg: number;
}

export function foldDepth(s: number, beta: number, T: number): { depth: number; leg: number } {
  const raw = s * Math.cos(beta);
  if (!(T > 0)) return { depth: raw, leg: 1 };
  const k = Math.floor(raw / T + 1e-12);
  return { depth: k % 2 === 0 ? raw - k * T : (k + 1) * T - raw, leg: k + 1 };
}

/**
 * Read a gate on a rectified display trace (fractions of full screen). 'peak' reports the highest sample;
 * 'flank' the first sample at or above the threshold. Returns null when nothing crosses the threshold.
 */
export function readGate(display: ArrayLike<number>, dt: number, c: number, g: Gate, beta: number, T: number, mode: 'peak' | 'flank'): GateReading | null {
  const i0 = Math.max(0, Math.round((2 * g.start) / c / dt)), i1 = Math.min(display.length - 1, Math.round((2 * (g.start + g.width)) / c / dt));
  let bi = -1, bv = -1;
  for (let i = i0; i <= i1; i++) {
    const v = display[i] as number;
    if (v < g.threshold) continue;
    if (mode === 'flank') { bi = i; bv = v; break; }
    if (v > bv) { bv = v; bi = i; }
  }
  if (bi < 0) return null;
  if (mode === 'flank') { let j = bi; while (j + 1 <= i1 && (display[j + 1] as number) >= (display[j] as number)) j++; bv = display[j] as number; }
  const t = bi * dt, s = (c * t) / 2, fd = foldDepth(s, beta, T);
  return { amplitude: bv, s, t, depth: fd.depth, surface: s * Math.sin(beta), leg: fd.leg };
}
