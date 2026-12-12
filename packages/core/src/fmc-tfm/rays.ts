// One-way rays from array elements into the part, for contact arrays and arrays on a wedge (2D, flat surface).
// Used by the FMC forward model and the beam map, so both see the same physics.
//   timing      Fermat's principle: the ray that crosses the surface where the travel time is smallest (refraction/)
//   element     cos θ · sinc(π w sin θ / λ), θ from the element normal, λ in the medium the element touches
//   interface   √E, with E the transmitted energy fraction of the wave mode (refraction/interfaces.ts); both ways give E
//   spreading   1/√d with d the virtual source distance of the refracted ray tube in the incidence plane:
//               d = d₂ + d₁ (c₁ cos²β)/(c₂ cos²α)   (ray-tube area after Snell refraction, differentiate x = h tan α + z tan β)
//   skip legs   mirror images in the plate surfaces; each shear bounce scaled by |R_SS(β)|
// LIMITS: one wave mode at a time, no echoes inside the wedge, no wedge attenuation, the element factor is a fluid-style
// approximation, and a path has the same number of legs out and back.
import { interfaceCrossing } from '../refraction/index.ts';
import { fluidSolidEnergy, freeSurfaceSV } from '../refraction/interfaces.ts';

/** Array standing on a wedge. The element line rises towards +x, so beams leave towards +x. */
export interface ArrayWedge {
  /** Longitudinal velocity in the wedge (m/s). */
  c: number;
  /** Wedge angle (rad). */
  angle: number;
  /** Height of each element centre above the part surface (m). */
  heights: ArrayLike<number>;
  density: number | null;
  mode: 'L' | 'S';
  part: { cL: number; cS: number; density: number | null };
}

export interface Ray {
  /** Travel time (s). */
  t: number;
  /** Length in the part (m). */
  path: number;
  /** Angle in the part from the surface normal, positive towards +x (rad). */
  beta: number;
  /** Element directivity × √(interface energy) × bounce losses. */
  amp: number;
  /** Virtual source distance for 1/√d spreading (m). */
  spread: number;
}

export interface ElementRays {
  /** Ray to a point (dx, z) from an element at height h; z is the unfolded depth on leg `leg`. */
  to(dx: number, h: number, z: number, leg?: number): Ray;
  /** Specular back-wall path between two elements dx apart at heights h1 and h2, plate thickness T. `amp` is two-way. */
  backwall(dx: number, h1: number, h2: number, T: number): Ray;
}

export function elementRays(frequency: number, width: number, c: number, w?: ArrayWedge): ElementRays {
  const c1 = w ? w.c : c, tilt = w ? w.angle : 0, ct = Math.cos(tilt), st = Math.sin(tilt), arg = (Math.PI * width * frequency) / c1;
  const element = (sa: number, ca: number): number => {
    const cn = ca * ct + sa * st, x = arg * (sa * ct - ca * st);
    return cn <= 0 ? 0 : cn * (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x);
  };
  // √E against sin α, tabulated: called for every element and pixel.
  const N = 512, table = new Float64Array(N + 1).fill(1);
  if (w && w.density !== null && w.part.density !== null) {
    for (let i = 0; i <= N; i++) { const e = fluidSolidEnergy(Math.asin(Math.min(i / N, 0.99999)), w.density, w.c, w.part.density, w.part.cL, w.part.cS); table[i] = Math.sqrt(Math.max(0, w.mode === 'S' ? e.TS : e.TL)); }
  }
  const through = (sa: number): number => { const q = Math.abs(sa) * N, i = Math.min(N - 1, Math.floor(q)); return (table[i] as number) + (q - i) * ((table[i + 1] as number) - (table[i] as number)); };
  const solve = (dx: number, h: number, z: number): { sa: number; ca: number; sb: number; cb: number; d1: number; d2: number } => {
    const u = h > 0 ? interfaceCrossing(dx, h, z, c1, c) : 0, d1 = Math.hypot(u, h), d2 = Math.hypot(dx - u, z), sb = (dx - u) / d2, cb = z / d2;
    return { sa: h > 0 ? u / d1 : sb, ca: h > 0 ? h / d1 : cb, sb, cb, d1, d2 };
  };
  const spread = (r: ReturnType<typeof solve>): number => r.d2 + (r.d1 * c1 * r.cb * r.cb) / (c * r.ca * r.ca);
  return {
    to(dx, h, z, leg = 1) {
      const r = solve(dx, h, z), beta = Math.atan2(r.sb, r.cb);
      let amp = element(r.sa, r.ca) * through(r.sa);
      if (leg > 1 && w?.mode === 'S') { const R = freeSurfaceSV(Math.abs(beta), w.part.cL, w.part.cS); amp *= Math.hypot(R.re, R.im) ** (leg - 1); }
      return { t: r.d1 / c1 + r.d2 / c, path: r.d2, beta, amp, spread: spread(r) };
    },
    backwall(dx, h1, h2, T) {
      const r = solve(dx, h1 + h2, 2 * T);
      return { t: r.d1 / c1 + r.d2 / c, path: r.d2, beta: Math.atan2(r.sb, r.cb), amp: element(r.sa, r.ca) * element(-r.sa, r.ca) * through(r.sa) ** 2, spread: spread(r) };
    },
  };
}

/**
 * Continuous-wave beam of an aperture on a grid: |Σ_n a_n/√d_n · exp(jω(t_n + τ_n))|, one-way, relative units.
 * `law` holds the relative delays τ_n of the elements in `xs`.
 */
export function beamField(rays: ElementRays, xs: ArrayLike<number>, hs: ArrayLike<number>, law: ArrayLike<number>, frequency: number, g: { x0: number; z0: number; dx: number; nx: number; nz: number }, T = Infinity): Float32Array {
  const out = new Float32Array(g.nx * g.nz), w = 2 * Math.PI * frequency;
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
    const x = g.x0 + (i + 0.5) * g.dx, z = g.z0 + (j + 0.5) * g.dx, leg = Math.max(1, Math.ceil(z / T));
    let re = 0, im = 0;
    for (let n = 0; n < xs.length; n++) {
      const r = rays.to(x - (xs[n] as number), hs[n] as number, z, leg), a = r.amp / Math.sqrt(r.spread), ph = w * (r.t + (law[n] as number));
      re += a * Math.cos(ph); im += a * Math.sin(ph);
    }
    out[j * g.nx + i] = Math.hypot(re, im);
  }
  return out;
}
