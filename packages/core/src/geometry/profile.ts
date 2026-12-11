// 2D part profiles (ROADMAP.md 3.8): a closed outline of lines and arcs in the (x, z) plane,
// z downwards from the scanning surface at z = 0. One material per profile for now.
// Every generator is a pure function, tested for closure, no self-intersection and area.

export type Pt = readonly [number, number];
export type Seg =
  | { kind: 'line'; a: Pt; b: Pt }
  /** Arc of centre c and radius r from angle a0 to a1 (point = c + r(cos a, sin a)); a1 < a0 runs clockwise. */
  | { kind: 'arc'; c: Pt; r: number; a0: number; a1: number };

export interface Profile {
  id: string;
  segments: Seg[];
  /** Overall extent, for drawing. */
  width: number;
  height: number;
  /** Where unverified or missing data affects this profile (i18n-free notes for the UI). */
  notes?: string[];
}

export const segStart = (s: Seg): Pt => (s.kind === 'line' ? s.a : [s.c[0] + s.r * Math.cos(s.a0), s.c[1] + s.r * Math.sin(s.a0)]);
export const segEnd = (s: Seg): Pt => (s.kind === 'line' ? s.b : [s.c[0] + s.r * Math.cos(s.a1), s.c[1] + s.r * Math.sin(s.a1)]);

/** Polyline through the outline; arcs sampled with `perArc` points. */
export function outlinePoints(p: Profile, perArc = 64): Pt[] {
  const out: Pt[] = [];
  for (const s of p.segments) {
    if (s.kind === 'line') out.push(s.a);
    else for (let i = 0; i < perArc; i++) { const a = s.a0 + ((s.a1 - s.a0) * i) / perArc; out.push([s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)]); }
  }
  return out;
}

/** Signed area by the shoelace formula on the sampled outline (positive for clockwise in z-down axes). */
export function polygonArea(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i] as Pt, q = pts[(i + 1) % pts.length] as Pt; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}

/** Largest gap between the end of one segment and the start of the next. */
export function closureError(p: Profile): number {
  let e = 0;
  p.segments.forEach((s, i) => { const n = p.segments[(i + 1) % p.segments.length] as Seg, a = segEnd(s), b = segStart(n); e = Math.max(e, Math.hypot(a[0] - b[0], a[1] - b[1])); });
  return e;
}

/** True when two non-adjacent edges of the sampled outline cross. */
export function selfIntersects(p: Profile, perArc = 32): boolean {
  const pts = outlinePoints(p, perArc), n = pts.length;
  const cross = (o: Pt, a: Pt, b: Pt): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = pts[i] as Pt, b = pts[(i + 1) % n] as Pt, c = pts[j] as Pt, d = pts[(j + 1) % n] as Pt;
    const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  }
  return false;
}

const line = (a: Pt, b: Pt): Seg => ({ kind: 'line', a, b });
const poly = (pts: Pt[]): Seg[] => pts.map((p, i) => line(p, pts[(i + 1) % pts.length] as Pt));

/** Flat plate (or rectangular block) of length L and thickness T. */
export function plateProfile(L: number, T: number): Profile {
  return { id: 'plate', segments: poly([[0, 0], [L, 0], [L, T], [0, T]]), width: L, height: T };
}

/** Step wedge: flat scanning surface on top, steps of width w with the given thicknesses underneath. */
export function stepWedgeProfile(w: number, thicknesses: number[]): Profile {
  const n = thicknesses.length, pts: Pt[] = [[0, 0], [n * w, 0]];
  for (let i = n - 1; i >= 0; i--) { const t = thicknesses[i] as number; pts.push([(i + 1) * w, t], [i * w, t]); }
  return { id: 'step-wedge', segments: poly(dedupe(pts)), width: n * w, height: Math.max(...thicknesses) };
}

function dedupe(pts: Pt[]): Pt[] {
  return pts.filter((p, i) => { const q = pts[(i + 1) % pts.length] as Pt; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-12; });
}

/**
 * Block of length L and height H whose end is a quarter circle of radius R = H centred on the scanning
 * surface at x = L − R. With L = 300 mm, H = R = 100 mm this is the range-calibration profile of the V1 block
 * (ISO 2400): overall size and radius from supplier pages (see library/blocks.ts). Hole positions are not
 * in any public source we found, so the holes are not placed.
 */
export function quadrantEndProfile(L: number, R: number): Profile {
  const cx = L - R;
  return {
    id: 'quadrant-end',
    segments: [line([0, 0], [L, 0]), { kind: 'arc', c: [cx, 0], r: R, a0: 0, a1: Math.PI / 2 }, line([cx, R], [0, R]), line([0, R], [0, 0])],
    width: L, height: R,
  };
}
