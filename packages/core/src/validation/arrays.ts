// Phase 3 and 4 validation cases: arrays on a wedge, skip legs, beam map, TFM through a wedge.
// Hand values computed separately from Snell's law and the grating-lobe formula before the code existed.
import type { ValidationCase, CaseResult } from './cases.ts';
import type { Scatterer } from '../geometry/flaws.ts';
import { flawPoints } from '../geometry/flaws.ts';
import { interfaceCrossing } from '../refraction/index.ts';
import { refractedLaw } from '../focal-laws/index.ts';
import { elementPositions, gratingLobes } from '../probe/index.ts';
import { generateFMC, synthesizeBeam, tfm, imagePeak, type FMC } from '../fmc-tfm/index.ts';
import { beamField, elementRays, type ArrayWedge } from '../fmc-tfm/rays.ts';
import { tfmScan } from '../fmc-tfm/array.ts';
import { mm, us, MHz, deg, toMm, toUs, toDeg } from '../units.ts';

const C1 = 2330, CL = 5900, CS = 3230, F5 = 5 * MHz, TILT = 36 * deg;
const res = (ok: boolean, measured: string, expected: string): CaseResult => ({ status: ok ? 'pass' : 'fail', measured, expected });
const f = (v: number, d = 3): string => v.toFixed(d);

/** n elements on a 36° Rexolite wedge, first element 5 mm high, shear waves in steel. */
const onWedge = (n: number, pitch: number): { xs: Float64Array; hs: Float64Array; wedge: ArrayWedge } => {
  const xs = elementPositions(n, pitch * Math.cos(TILT), 0.1), hs = Float64Array.from({ length: n }, (_, i) => 5 * mm + i * pitch * Math.sin(TILT));
  return { xs, hs, wedge: { c: C1, angle: TILT, heights: hs, density: 1050, mode: 'S', part: { cL: CL, cS: CS, density: 7850 } } };
};
const A = onWedge(32, 0.5 * mm);
const fmc = (scatterers: Scatterer[], T: number, legs = 1): FMC =>
  generateFMC({ xs: A.xs, pitch: 0.5 * mm, band: 32, tMax: 70 * us, c: CS, frequency: F5, thickness: T, attenuationDbPerM: 0, scatterers, legs, wedge: A.wedge });

/** Strongest echo of an S-scan 40° to 70° in 1° steps, between two sound paths. */
const sscanPeak = (F: FMC, s0: number, s1: number, focus = 0): { beta: number; s: number; exitX: number } => {
  const idx = Array.from({ length: 32 }, (_, i) => i);
  let best = { beta: 0, s: 0, exitX: 0 }, m = -1;
  for (let b = 40; b <= 70; b++) {
    const L = refractedLaw(A.xs, A.hs, b * deg, focus, C1, CS);
    if (!L) continue;
    const env = synthesizeBeam(F, idx, L.law, Math.ceil((2 * s1) / CS / F.dt)).env;
    for (let k = Math.floor((2 * s0) / CS / F.dt); k < env.length; k++) if ((env[k] as number) > m) { m = env[k] as number; best = { beta: b, s: (k * F.dt * CS) / 2, exitX: L.exitX }; }
  }
  return best;
};

export const ARRAY_CASES: ValidationCase[] = [
  {
    id: 'fermat-wedge', model: 'refraction', title: 'Fermat ray, 10 mm up in Rexolite to 20 mm deep in steel (S), 35.377 mm along: crosses at 7.265 mm in 15.986 µs', reference: 'Snell at 36°: x = 10 tan 36° + 20 tan 54.570°, t = 10/(2330 cos 36°) + 20/(3230 cos 54.570°); hand values', tolerance: '±0.001 mm, ±0.001 µs',
    run: () => {
      const D = 35.37722 * mm, u = interfaceCrossing(D, 10 * mm, 20 * mm, C1, CS), t = Math.hypot(u, 10 * mm) / C1 + Math.hypot(D - u, 20 * mm) / CS;
      return res(Math.abs(toMm(u) - 7.26543) <= 1e-3 && Math.abs(toUs(t) - 15.98623) <= 1e-3, `${f(toMm(u), 4)} mm, ${f(toUs(t), 4)} µs`, '7.2654 mm, 15.9862 µs');
    },
  },
  {
    id: 'law-wedge-flat', model: 'focal-laws', title: 'Array on a 36° Rexolite wedge: all elements fire together at the natural angle, 54.57° shear', reference: "Snell's law: sin 54.570° = sin 36° · 3230/2330; hand value", tolerance: '1 ns',
    run: () => { const l = (refractedLaw(A.xs, A.hs, 54.5702365 * deg, 0, C1, CS) as { law: Float64Array }).law, e = Math.max(...l) - Math.min(...l); return res(e < 1e-9, `${f(e * 1e9, 4)} ns`, '< 1 ns'); },
  },
  {
    id: 'law-wedge-bruteforce', model: 'focal-laws', title: 'Focused 55° law through the wedge matches a brute-force travel-time search', reference: 'ROADMAP.md Phase 3 gate: search over every crossing point, 1 µm steps', tolerance: '1 ns',
    run: () => {
      const L = refractedLaw(A.xs, A.hs, 55 * deg, 40 * mm, C1, CS) as { law: Float64Array; exitX: number }, fx = L.exitX + 40 * mm * Math.sin(55 * deg), fz = 40 * mm * Math.cos(55 * deg);
      const sum = Array.from(A.xs, (x, i) => { let t = Infinity; for (let u = x; u <= fx; u += 1e-6) t = Math.min(t, Math.hypot(u - x, A.hs[i] as number) / C1 + Math.hypot(fx - u, fz) / CS); return t + (L.law[i] as number); });
      const e = Math.max(...sum) - Math.min(...sum);
      return res(e < 1e-9, `${f(e * 1e9, 4)} ns`, '< 1 ns');
    },
  },
  {
    id: 'grating-wedge', model: 'focal-laws', title: 'Array of 1 mm pitch on the wedge steered to 55°: first grating lobe at 11.79° in the part', reference: 'sin ψg = sin ψs − λ₁/p in the wedge, then Snell; hand value. Found in the beam map at 400 mm, far field', tolerance: '±0.5°',
    run: () => {
      const n = 8, pitch = 1 * mm, w = onWedge(n, pitch), L = refractedLaw(w.xs, w.hs, 55 * deg, 0, C1, CS) as { law: Float64Array }, rays = elementRays(F5, 0.2 * mm, CS, w.wedge);
      const predicted = gratingLobes(55 * deg, { pitch, width: 0.9 * pitch, frequency: F5, c1: C1, c2: CS, tilt: TILT }).find((g) => g.angle > 0)?.angle ?? NaN;
      const exit = (b: number): number => (refractedLaw(w.xs, w.hs, b, 0, C1, CS) as { exitX: number }).exitX;
      // Narrow elements: 0.9 mm ones send nothing at 6.7° (sin ψ = λ₁/w), and dividing by that zero would fake a peak there.
      let best = 0, m = -1;
      for (let b = 4; b <= 20; b += 0.1) {
        // one-pixel map at sound path 400 mm on the beam leaving at angle b; the element factor is divided out (array factor only)
        const x = exit(b * deg) + 0.4 * Math.sin(b * deg), z = 0.4 * Math.cos(b * deg), h = Array.from(w.hs).reduce((p, q) => p + q, 0) / n;
        const v = (beamField(rays, w.xs, w.hs, L.law, F5, { x0: x - 1e-6, z0: z - 1e-6, dx: 2e-6, nx: 1, nz: 1 })[0] as number) / rays.to(x - 0.1, h, z).amp;
        if (v > m) { m = v; best = b; }
      }
      return res(Math.abs(toDeg(predicted) - 11.789) <= 0.01 && Math.abs(best - 11.789) <= 0.5, `formula ${f(toDeg(predicted), 2)}°, beam map ${f(best, 1)}°`, '11.79°');
    },
  },
  {
    id: 'sscan-wedge', model: 'focal-laws', title: 'S-scan on the wedge: a point 40 mm along the 55° beam is found at 55° and 40 mm', reference: 'Geometry of the exit point and Snell', tolerance: '±1° (1° steps), one sample + 0.1 mm',
    run: () => {
      const e = (refractedLaw(A.xs, A.hs, 55 * deg, 0, C1, CS) as { exitX: number }).exitX;
      const F = fmc([{ x: e + 40 * mm * Math.sin(55 * deg), z: 40 * mm * Math.cos(55 * deg), a: 1, ph: -1 }], 60 * mm), p = sscanPeak(F, 25 * mm, 55 * mm, 40 * mm), step = (F.dt * CS) / 2;
      return res(Math.abs(p.beta - 55) <= 1 && Math.abs(p.s - 40 * mm) <= step + 0.1 * mm, `${p.beta}°, ${f(toMm(p.s), 2)} mm`, `55°, 40.00 mm (sample ${f(toMm(step), 3)} mm)`);
    },
  },
  {
    id: 'sscan-skip', model: 'focal-laws', title: 'S-scan second leg: a point 10 mm deep in a 25 mm plate shows at unfolded depth 2·25 − 10 = 40 mm', reference: 'Mirror image in the back wall', tolerance: 'one beam step (±1.5 mm at 55°)',
    run: () => {
      const e = (refractedLaw(A.xs, A.hs, 55 * deg, 0, C1, CS) as { exitX: number }).exitX;
      const F = fmc([{ x: e + 40 * mm * Math.tan(55 * deg), z: 10 * mm, a: 1, ph: -1 }], 25 * mm, 2), p = sscanPeak(F, 50 * mm, 90 * mm), z = p.s * Math.cos(p.beta * deg);
      return res(Math.abs(p.beta - 55) <= 1 && Math.abs(z - 40 * mm) <= 1.5 * mm, `${p.beta}°, depth ${f(toMm(z), 2)} mm`, '55°, 40 mm');
    },
  },
  {
    id: 'array-hole-edge', model: 'fmc-tfm', title: 'Ø4 mm hole centred 20 mm under element 1: pulse-echo arrives from its near edge, 18 mm', reference: 't = 2(z − d/2)/c', tolerance: 'one sample',
    run: () => {
      const F = generateFMC({ xs: [0.1, 0.1006], pitch: 0.6 * mm, band: 2, tMax: 15 * us, c: CL, frequency: F5, thickness: 60 * mm, attenuationDbPerM: 0, scatterers: flawPoints({ kind: 'sdh', x: 0.1, z: 20 * mm, size: 4 * mm, y0: 0, y1: 0 }, 60 * mm) });
      let m = -1, k = 0; for (let i = 0; i < F.K; i++) { const v = Math.hypot(F.re[i] as number, F.im[i] as number); if (v > m) { m = v; k = i; } }
      const e = (2 * 18 * mm) / CL;
      return res(Math.abs(k * F.dt - e) <= F.dt, `${f(toUs(k * F.dt))} µs`, `${f(toUs(e))} µs`);
    },
  },
  {
    id: 'tfm-wedge', model: 'fmc-tfm', title: 'TFM through the wedge images a point scatterer within one pixel', reference: 'ROADMAP.md Phase 4 gate, wedge path', tolerance: 'one pixel (0.5 mm)',
    run: () => {
      const F = fmc([{ x: 135 * mm, z: 18 * mm, a: 1, ph: -1 }], 40 * mm), g = { x0: 115 * mm, z0: 5 * mm, dx: 0.5 * mm, nx: 80, nz: 50 };
      const p = imagePeak(tfm(F, A.xs, CS, g, 'linear', A.wedge), g);
      return res(Math.abs(p.x - 135 * mm) <= g.dx && Math.abs(p.z - 18 * mm) <= g.dx, `(${f(toMm(p.x), 2)}, ${f(toMm(p.z), 2)}) mm`, '(135.00, 18.00) mm');
    },
  },
  {
    id: 'beam-focus', model: 'focal-laws', title: 'Beam map: a 32 mm contact array focused at 40 mm (0°) is strongest within the depth of focus', reference: 'Focusing inside the near field A²/4λ = 217 mm; peak sits at or just before the focal point', tolerance: '−10 % / +2 % of 40 mm',
    run: () => {
      const xs = elementPositions(64, 0.5 * mm, 0), hs = new Float64Array(64), L = refractedLaw(xs, hs, 0, 40 * mm, CL, CL) as { law: Float64Array };
      const g = { x0: -0.1 * mm, z0: 15 * mm, dx: 0.2 * mm, nx: 1, nz: 300 }, p = beamField(elementRays(F5, 0.45 * mm, CL), xs, hs, L.law, F5, g), z = g.z0 + (p.indexOf(Math.max(...p)) + 0.5) * g.dx;
      return res(z >= 36 * mm && z <= 40.8 * mm, `${f(toMm(z), 1)} mm`, '36.0 to 40.8 mm');
    },
  },
  {
    id: 'tfm-64', model: 'fmc-tfm', title: 'Full job, 64 contact elements, 200 × 200 pixels: the point is imaged within one pixel (see the time column)', reference: 'ROADMAP.md Phase 4 gate: position, and a few seconds on a mid-range phone', tolerance: 'one pixel (0.2 mm)',
    run: () => {
      const g = { x0: -20 * mm, z0: 5 * mm, dx: 0.2 * mm, nx: 200, nz: 200 };
      const p = imagePeak(tfmScan({ elements: 64, pitch: 0.6 * mm, width: 0.5 * mm, frequency: F5, bandwidth: 0.6, wedge: null, part: { cL: CL, cS: CS, density: 7850 }, thickness: 60 * mm, legs: 1, attenuationDbPerM: 0, scatterers: [{ x: 4.1 * mm, z: 25.1 * mm, a: 1, ph: -1 }] }, g), g);
      return res(Math.abs(p.x - 4.1 * mm) <= g.dx && Math.abs(p.z - 25.1 * mm) <= g.dx, `(${f(toMm(p.x), 2)}, ${f(toMm(p.z), 2)}) mm`, '(4.10, 25.10) mm');
    },
  },
];
