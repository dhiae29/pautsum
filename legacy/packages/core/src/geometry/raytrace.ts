// 2D specular ray tracing inside a profile (ROADMAP.md 3.8): straight rays, mirror reflection at lines and arcs.
// Reflection: d' = d − 2(d·n)n. Same wave mode throughout; shear rays lose |R_SS| at each bounce
// (refraction/interfaces.ts), longitudinal rays are reflected without loss (stated limit: no L↔S conversion yet).
import type { Profile, Seg, Pt } from './profile.ts';

export interface Hit { t: number; x: number; z: number; nx: number; nz: number; seg: number }

function hitSeg(ox: number, oz: number, dx: number, dz: number, s: Seg, tMin: number): { t: number; nx: number; nz: number } | null {
  if (s.kind === 'line') {
    const ex = s.b[0] - s.a[0], ez = s.b[1] - s.a[1], den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-15) return null;
    const wx = s.a[0] - ox, wz = s.a[1] - oz;
    const t = (wx * ez - wz * ex) / den, u = (wx * dz - wz * dx) / den;
    if (t <= tMin || u < -1e-12 || u > 1 + 1e-12) return null;
    const L = Math.hypot(ex, ez);
    return { t, nx: -ez / L, nz: ex / L };
  }
  const fx = ox - s.c[0], fz = oz - s.c[1], b = fx * dx + fz * dz, c = fx * fx + fz * fz - s.r * s.r, disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  for (const t of [-b - sq, -b + sq]) {
    if (t <= tMin) continue;
    const px = fx + t * dx, pz = fz + t * dz;
    if (!onArc(Math.atan2(pz, px), s.a0, s.a1)) continue;
    return { t, nx: px / s.r, nz: pz / s.r };
  }
  return null;
}

function onArc(a: number, a0: number, a1: number): boolean {
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1), eps = 1e-9;
  for (const k of [-2, -1, 0, 1, 2]) { const v = a + k * 2 * Math.PI; if (v >= lo - eps && v <= hi + eps) return true; }
  return false;
}

export function firstHit(p: Profile, ox: number, oz: number, dx: number, dz: number, tMin = 1e-9): Hit | null {
  let best: Hit | null = null;
  p.segments.forEach((s, i) => {
    const h = hitSeg(ox, oz, dx, dz, s, tMin);
    if (h && (!best || h.t < best.t)) best = { t: h.t, x: ox + h.t * dx, z: oz + h.t * dz, nx: h.nx, nz: h.nz, seg: i };
  });
  return best;
}

export interface Arrival {
  /** Total two-way path (m). */
  path: number;
  /** Product of the reflection losses along the path. */
  loss: number;
  /** Angle between the returning ray and the reversed beam axis (rad). */
  angleIn: number;
}

export interface TraceOptions {
  /** Index point on the scanning surface z = 0. */
  x0: number;
  /** Launch direction angle from the surface normal (rad, positive towards +x). */
  angle: number;
  /** Beam axis angle (rad), for the angle of the returning ray. */
  axis: number;
  /** Half-width of the receiving footprint around the index point (m). */
  footprint: number;
  maxPath: number;
  maxBounces?: number;
  /** Amplitude factor per reflection, from the incidence angle (rad, from the normal). */
  reflection: (incidence: number) => number;
}

/** Follow one ray; return every pass through the receiving footprint and the path polyline. */
export function traceRay(p: Profile, o: TraceOptions): { arrivals: Arrival[]; path: Pt[] } {
  let x = o.x0, z = 0, dx = Math.sin(o.angle), dz = Math.cos(o.angle), L = 0, loss = 1;
  const arrivals: Arrival[] = [], path: Pt[] = [[x, z]];
  for (let n = 0; n < (o.maxBounces ?? 24); n++) {
    const h = firstHit(p, x, z, dx, dz);
    if (!h) break;
    L += h.t;
    path.push([h.x, h.z]);
    if (L > o.maxPath) break;
    // Returning to the probe: hit on the scanning surface inside the footprint, travelling upwards.
    if (Math.abs(h.z) < 1e-9 && dz < 0 && Math.abs(h.x - o.x0) <= o.footprint) {
      const ux = Math.sin(o.axis), uz = Math.cos(o.axis);
      arrivals.push({ path: L, loss, angleIn: Math.acos(Math.max(-1, Math.min(1, -(dx * ux + dz * uz)))) });
    }
    const dn = dx * h.nx + dz * h.nz;
    loss *= o.reflection(Math.acos(Math.min(1, Math.abs(dn))));
    dx -= 2 * dn * h.nx; dz -= 2 * dn * h.nz;
    x = h.x; z = h.z;
  }
  return { arrivals, path };
}
