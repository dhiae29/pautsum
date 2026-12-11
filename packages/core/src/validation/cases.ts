// Validation cases: the same list drives the unit tests (Vitest) and the public Validation page.
// Tolerances are fixed when a case is written and never loosened to make it pass (ROADMAP.md 7).
// Each case sets its own velocities, so results do not shift when the materials library is updated.
import { getMaterial } from '../materials/index.ts';
import { wavelength, nearFieldCircular, beamSpread6dB, elementPositions, nearFieldAperture } from '../probe/index.ts';
import { pulseEchoAScan, peakIndex } from '../ascan/index.ts';
import { flawPoints, type Flaw } from '../geometry/flaws.ts';
import { optimalPcs, tofdGeometry, tofdAScan, depthFromTime, tipTime, type TofdSetup } from '../tofd/index.ts';
import { focalLaw } from '../focal-laws/index.ts';
import { generateFMC, slot, sectorScan, tfm, imagePeak } from '../fmc-tfm/index.ts';
import { mm, us, MHz, deg, toMm, toUs, toDeg } from '../units.ts';

export type Status = 'pass' | 'fail' | 'planned';
export interface CaseResult { status: Status; measured: string; expected: string }
export interface ValidationCase {
  id: string;
  model: string;
  title: string;
  reference: string;
  tolerance: string;
  /** Roadmap phase that delivers a planned case. */
  phase?: number;
  run: () => CaseResult;
}

const CL = 5900, CS = 3230, F5 = 5 * MHz; // carbon steel, ROADMAP.md gate values
const res = (ok: boolean, measured: string, expected: string): CaseResult => ({ status: ok ? 'pass' : 'fail', measured, expected });
const planned = (): CaseResult => ({ status: 'planned', measured: 'not implemented yet', expected: '' });
const f = (v: number, d = 3): string => v.toFixed(d);
const sdh = (x: number, z: number): Flaw => ({ kind: 'sdh', x: x * mm, z: z * mm, size: 2 * mm, y0: 0, y1: 0.1 });

export const CASES: ValidationCase[] = [
  {
    id: 'mat-steel-seed', model: 'materials', title: 'Carbon steel default velocities match the roadmap seed',
    reference: 'ROADMAP.md 3.1 (primary source still needed)', tolerance: 'exact',
    run: () => { const m = getMaterial('carbon-steel'); return res(m.longitudinal_m_s === 5900 && m.shear_m_s === 3230, `${m.longitudinal_m_s} / ${m.shear_m_s} m/s`, '5900 / 3230 m/s'); },
  },
  { id: 'snell-crit-1', model: 'refraction', title: 'Acrylic to steel first critical angle', reference: 'ROADMAP.md Phase 1 gate', tolerance: '±0.01°', phase: 1, run: planned },
  { id: 'snell-crit-2', model: 'refraction', title: 'Acrylic to steel second critical angle', reference: 'ROADMAP.md Phase 1 gate', tolerance: '±0.01°', phase: 1, run: planned },
  { id: 'snell-wedge-36', model: 'refraction', title: '36° acrylic wedge gives about 44.1° shear in steel', reference: 'ROADMAP.md Phase 1 gate', tolerance: '±0.01°', phase: 1, run: planned },
  {
    id: 'probe-lambda', model: 'probe', title: 'Wavelength, steel L, 5 MHz', reference: 'λ = c/f', tolerance: '±0.001 mm',
    run: () => { const l = toMm(wavelength(CL, F5)); return res(Math.abs(l - 1.18) <= 0.001, `${f(l, 4)} mm`, '1.180 mm'); },
  },
  {
    id: 'probe-near-field', model: 'probe', title: 'Near field, Ø10 mm, 5 MHz, 5900 m/s', reference: 'N = D²f/4c; ROADMAP.md Phase 1 gate', tolerance: '±1 %',
    run: () => { const N = toMm(nearFieldCircular(10 * mm, F5, CL)); return res(Math.abs(N - 21.186) / 21.186 <= 0.01, `${f(N)} mm`, '21.186 mm'); },
  },
  {
    id: 'probe-spread', model: 'probe', title: '−6 dB beam spread, Ø10 mm, 5 MHz, 5900 m/s', reference: 'sin γ = 0.51 λ/D', tolerance: '±1 %',
    run: () => { const g = toDeg(beamSpread6dB(10 * mm, F5, CL)), e = toDeg(Math.asin((0.51 * 1.18) / 10)); return res(Math.abs(g - e) / e <= 0.01, `${f(g)}°`, `${f(e)}°`); },
  },
  {
    id: 'ascan-backwall-100', model: 'ascan', title: '100 mm steel back wall arrives at about 33.9 µs', reference: 't = 2T/c; ROADMAP.md Phase 1 gate', tolerance: 'one sample',
    run: () => {
      const tr = pulseEchoAScan({ probeX: 0.1, angle: 0, c: CL, crystalD: 10 * mm, frequency: F5, range: 150 * mm, thickness: 100 * mm, attenuationDbPerM: 0, scatterers: [] });
      const p = peakIndex(tr, 30 * us, 37 * us), e = (2 * 0.1) / CL;
      return res(Math.abs(p.time - e) <= tr.dt, `${f(toUs(p.time))} µs`, `${f(toUs(e))} µs (sample ${f(toUs(tr.dt), 4)} µs)`);
    },
  },
  {
    id: 'ascan-sdh-0deg', model: 'ascan', title: 'Hole at 18 mm under a 0° probe', reference: 't = 2d/c', tolerance: 'one sample',
    run: () => {
      const tr = pulseEchoAScan({ probeX: 0.1, angle: 0, c: CL, crystalD: 6 * mm, frequency: F5, range: 100 * mm, thickness: 40 * mm, attenuationDbPerM: 0, scatterers: flawPoints(sdh(100, 18), 40 * mm) });
      const p = peakIndex(tr, 4 * us, 9 * us), e = (2 * 18 * mm) / CL;
      return res(Math.abs(p.time - e) <= tr.dt, `${f(toUs(p.time))} µs`, `${f(toUs(e))} µs`);
    },
  },
  {
    id: 'ascan-60deg-path', model: 'ascan', title: '60° shear beam, hole at 20 mm: sound path 40 mm', reference: 's = d / cos θ', tolerance: 'one sample',
    run: () => {
      const xp = 0.1 - 20 * mm * Math.tan(60 * deg);
      const tr = pulseEchoAScan({ probeX: xp, angle: 60 * deg, c: CS, crystalD: 10 * mm, frequency: F5, range: 100 * mm, thickness: 40 * mm, attenuationDbPerM: 0, scatterers: flawPoints(sdh(100, 20), 40 * mm) });
      const e = (2 * 40 * mm) / CS, p = peakIndex(tr, e - 3 * us, e + 3 * us);
      return res(Math.abs(p.time - e) <= tr.dt, `${f((toMm(p.time * CS) / 2))} mm`, '40.000 mm');
    },
  },
  {
    id: 'tofd-pcs', model: 'tofd', title: '25 mm plate, 60°, beams cross at 2T/3: PCS about 57.7 mm', reference: 'PCS = 2·(2T/3)·tan θ; ROADMAP.md Phase 2 gate', tolerance: '±0.1 mm',
    run: () => { const p = toMm(optimalPcs(25 * mm, 60 * deg)); return res(Math.abs(p - 57.735) <= 0.1, `${f(p)} mm`, '57.735 mm'); },
  },
  {
    id: 'tofd-times', model: 'tofd', title: '25 mm plate, PCS 57.7 mm: lateral about 9.8 µs, back wall about 12.9 µs', reference: 't = 2S/c, 2√(S²+T²)/c; ROADMAP.md Phase 2 gate', tolerance: '±0.05 µs',
    run: () => {
      const G = tofdGeometry({ pcs: optimalPcs(25 * mm, 60 * deg), xc: 0.1, thickness: 25 * mm, cL: CL, cS: CS, angle: 60 * deg, frequency: F5 });
      return res(Math.abs(toUs(G.tLateral) - 9.786) <= 0.05 && Math.abs(toUs(G.tBackwall) - 12.943) <= 0.05, `${f(toUs(G.tLateral))} / ${f(toUs(G.tBackwall))} µs`, '9.786 / 12.943 µs');
    },
  },
  {
    id: 'tofd-depth', model: 'tofd', title: 'Tip at 15 mm: arrival time inverts to 15 mm', reference: 'd = √((ct/2)² − S²); ROADMAP.md Phase 2 gate', tolerance: 'one display sample',
    run: () => {
      const setup: TofdSetup = { pcs: 70 * mm, xc: 0.1, thickness: 40 * mm, cL: CL, cS: CS, angle: 60 * deg, frequency: F5 };
      const G = tofdGeometry(setup), flaws: Flaw[] = [{ kind: 'crack', x: 0.1, z: 15 * mm, size: 6 * mm, y0: 0, y1: 0.1 }];
      const tr = tofdAScan({ setup, geometry: G, y: 0.05, flaws, grain: [], grainLevel: 0, blockLength: 0.2, attenuationDbPerM: 0 });
      const te = tipTime(15 * mm, G.S, CL), p = peakIndex(tr, te - 0.15 * us, te + 0.15 * us);
      const d = depthFromTime(p.time, G.S, CL), step = depthFromTime(p.time + tr.dt, G.S, CL) - d;
      return res(Math.abs(d - 15 * mm) <= step, `${f(toMm(d))} mm`, `15.000 mm (one sample = ${f(toMm(step))} mm)`);
    },
  },
  {
    id: 'tofd-t0', model: 'tofd', title: 'Depth with a 2 µs wedge delay round-trips exactly', reference: 't = 2√(S²+d²)/c + t0', tolerance: '1 nm',
    run: () => { const t = tipTime(15 * mm, 35 * mm, CL, 2 * us), d = depthFromTime(t, 35 * mm, CL, 2 * us); return res(Math.abs(d - 15 * mm) <= 1e-9, `${f(toMm(d), 6)} mm`, '15 mm'); },
  },
  {
    id: 'tofd-phase', model: 'tofd', title: 'Upper tip opposite phase to the lateral wave, lower tip same phase', reference: 'ROADMAP.md 3.5 (primary source still needed)', tolerance: 'sign',
    run: () => {
      const setup: TofdSetup = { pcs: 70 * mm, xc: 0.1, thickness: 40 * mm, cL: CL, cS: CS, angle: 60 * deg, frequency: F5 };
      const G = tofdGeometry(setup), flaws: Flaw[] = [{ kind: 'crack', x: 0.1, z: 15 * mm, size: 10 * mm, y0: 0, y1: 0.1 }];
      const tr = tofdAScan({ setup, geometry: G, y: 0.05, flaws, grain: [], grainLevel: 0, blockLength: 0.2, attenuationDbPerM: 0 });
      const at = (t: number): number => Math.sign(tr.data[Math.round((t - tr.t0) / tr.dt)] as number);
      const lw = at(G.tLateral), up = at(tipTime(15 * mm, G.S, CL)), lo = at(tipTime(25 * mm, G.S, CL));
      return res(up === -lw && lo === lw, `lateral ${lw}, upper ${up}, lower ${lo}`, 'lateral +, upper −, lower +');
    },
  },
  { id: 'tofd-deadzone', model: 'tofd', title: 'Near-surface and back-wall dead zones from the pulse length', reference: 'ROADMAP.md 3.5', tolerance: 'one display sample', phase: 2, run: planned },
  {
    id: 'law-symmetric', model: 'focal-laws', title: '0° focused law is symmetric', reference: 'ROADMAP.md Phase 3 gate', tolerance: '1 ns',
    run: () => { const l = focalLaw(elementPositions(16, 0.6 * mm, 0.1), 0.1, 0, 20 * mm, CL); let e = 0; for (let i = 0; i < 16; i++) e = Math.max(e, Math.abs((l[i] as number) - (l[15 - i] as number))); return res(e < 1e-9, `${(e * 1e9).toExponential(2)} ns`, '< 1 ns'); },
  },
  {
    id: 'law-monotonic', model: 'focal-laws', title: 'Steered law (+20°) increases monotonically', reference: 'ROADMAP.md Phase 3 gate', tolerance: 'strict',
    run: () => { const l = focalLaw(elementPositions(16, 0.6 * mm, 0.1), 0.1, 20 * deg, 0, CL); let ok = true; for (let i = 1; i < 16; i++) if (!((l[i] as number) > (l[i - 1] as number))) ok = false; return res(ok, ok ? 'monotonic' : 'not monotonic', 'monotonic'); },
  },
  {
    id: 'law-bruteforce', model: 'focal-laws', title: 'Focused 30° law matches a brute-force travel-time search', reference: 'ROADMAP.md 7 (contact case; wedge in Phase 3)', tolerance: '1 ns',
    run: () => {
      const xs = elementPositions(16, 0.6 * mm, 0.1), l = focalLaw(xs, 0.1, 30 * deg, 25 * mm, CL), fx = 0.1 + 25 * mm * Math.sin(30 * deg), fz = 25 * mm * Math.cos(30 * deg);
      const arr = Array.from(xs, (x, i) => { let best = Infinity; for (let s = 0; s <= 1; s += 1e-4) { const px = x + (fx - x) * s, pz = fz * s; best = Math.min(best, (Math.hypot(px - x, pz) + Math.hypot(fx - px, fz - pz)) / CL); } return (l[i] as number) + best; });
      const spread = Math.max(...arr) - Math.min(...arr);
      return res(spread < 1e-9, `${f(spread * 1e9, 4)} ns`, '< 1 ns');
    },
  },
  {
    id: 'law-grating-lobe', model: 'focal-laws', title: 'Grating lobe of an 8 × 1.5 mm array lands at asin(λ/p) for a far-field hole', reference: 'sin θg = sin θs − λ/p; target beyond A²/4λ (AUDIT.md note 2)', tolerance: '±0.5°',
    run: () => {
      const xs = elementPositions(8, 1.5 * mm, 0.1), T = 100 * mm, z = 80 * mm;
      const F = generateFMC({ xs, pitch: 1.5 * mm, band: 8, tMax: (2 * 0.095) / CL + 30 * us, c: CL, frequency: F5, thickness: T, attenuationDbPerM: 0, scatterers: flawPoints(sdh(100, 80), T) });
      const angles: number[] = []; for (let a = 30; a <= 70; a += 0.25) angles.push(a * deg);
      const beams = sectorScan(F, xs, 0.1, angles, 0, CL, 0.095);
      let best = 0, bm = -1;
      beams.forEach((b, i) => { const k0 = Math.round((2 * 76 * mm) / CL / b.dt), k1 = Math.round((2 * 84 * mm) / CL / b.dt); for (let k = k0; k < k1; k++) if ((b.env[k] as number) > bm) { bm = b.env[k] as number; best = angles[i] as number; } });
      const e = Math.asin(wavelength(CL, F5) / (1.5 * mm)), far = z > nearFieldAperture(12 * mm, F5, CL);
      return res(far && Math.abs(best - e) <= 0.5 * deg, `${f(toDeg(best), 2)}°`, `${f(toDeg(e), 2)}°`);
    },
  },
  {
    id: 'sscan-peak', model: 'focal-laws', title: 'S-scan: hole at (112, 18) mm peaks on the 33.7° beam', reference: 'θ = atan(12/18)', tolerance: '±1° (1° beam steps)',
    run: () => {
      const xs = elementPositions(16, 0.6 * mm, 0.1), T = 40 * mm;
      const F = generateFMC({ xs, pitch: 0.6 * mm, band: 16, tMax: 30 * us, c: CL, frequency: F5, thickness: T, attenuationDbPerM: 0, scatterers: flawPoints(sdh(112, 18), T) });
      const angles: number[] = []; for (let a = -40; a <= 40; a++) angles.push(a * deg);
      const beams = sectorScan(F, xs, 0.1, angles, 0, CL, 35 * mm);
      let best = 0, bm = -1;
      beams.forEach((b, i) => { const k1 = Math.round((2 * 30 * mm) / CL / b.dt); for (let k = 5; k < k1; k++) if ((b.env[k] as number) > bm) { bm = b.env[k] as number; best = angles[i] as number; } });
      return res(Math.abs(toDeg(best) - 33.69) <= 1, `${f(toDeg(best), 1)}°`, '33.69°');
    },
  },
  {
    id: 'fmc-reciprocity', model: 'fmc-tfm', title: 'FMC reciprocity: h(i,j) = h(j,i)', reference: 'Holmes et al. 2005; ROADMAP.md 2', tolerance: 'bit-exact',
    run: () => {
      const xs = elementPositions(8, 0.8 * mm, 0.1), F = generateFMC({ xs, pitch: 0.8 * mm, band: 8, tMax: 40 * us, c: CL, frequency: F5, thickness: 40 * mm, attenuationDbPerM: 0, scatterers: flawPoints(sdh(104, 15), 40 * mm) });
      let e = 0; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const a = slot(F, i, j), b = slot(F, j, i); for (let k = 0; k < F.K; k++) e = Math.max(e, Math.abs((F.re[a + k] as number) - (F.re[b + k] as number))); }
      return res(e === 0, `max difference ${e}`, '0');
    },
  },
  {
    id: 'fmc-echo-time', model: 'fmc-tfm', title: 'FMC pair (0, 7) echo at (d0 + d7)/c', reference: 'Forward model', tolerance: 'one sample',
    run: () => {
      const xs = elementPositions(8, 0.8 * mm, 0.1), F = generateFMC({ xs, pitch: 0.8 * mm, band: 8, tMax: 30 * us, c: CL, frequency: F5, thickness: 60 * mm, attenuationDbPerM: 0, scatterers: flawPoints(sdh(104, 15), 60 * mm) });
      const e = (Math.hypot(0.104 - (xs[0] as number), 0.015) + Math.hypot(0.104 - (xs[7] as number), 0.015)) / CL, o = slot(F, 0, 7);
      let m = -1, k = 0; for (let i = Math.round((e - 1 * us) / F.dt); i < Math.round((e + 1 * us) / F.dt); i++) { const v = Math.hypot(F.re[o + i] as number, F.im[o + i] as number); if (v > m) { m = v; k = i; } }
      return res(Math.abs(k * F.dt - e) <= F.dt, `${f(toUs(k * F.dt))} µs`, `${f(toUs(e))} µs`);
    },
  },
  {
    id: 'tfm-point', model: 'fmc-tfm', title: 'TFM images a point scatterer within one pixel', reference: 'ROADMAP.md Phase 4 gate', tolerance: 'one pixel (0.5 mm)',
    run: () => {
      const xs = elementPositions(16, 0.8 * mm, 0.1), T = 40 * mm, g = { x0: 65 * mm, z0: 0.5 * mm, dx: 0.5 * mm, nx: 140, nz: 87 };
      const F = generateFMC({ xs, pitch: 0.8 * mm, band: 16, tMax: 2 * Math.hypot(41.5 * mm, 44 * mm) / CL + 1 * us, c: CL, frequency: F5, thickness: T, attenuationDbPerM: 0, scatterers: flawPoints(sdh(103.2, 17.7), T) });
      const p = imagePeak(tfm(F, xs, CL, g), g, T - 4 * mm);
      return res(Math.abs(p.x - 103.2 * mm) <= g.dx && Math.abs(p.z - 17.7 * mm) <= g.dx, `(${f(toMm(p.x), 2)}, ${f(toMm(p.z), 2)}) mm`, '(103.20, 17.70) mm');
    },
  },
  {
    id: 'interp-phase', model: 'fmc-tfm', title: 'Linear interpolation of the analytic signal at λ/6 sampling keeps phase error small', reference: 'AUDIT.md P9', tolerance: '≤ 10°',
    run: () => {
      const step = (2 * Math.PI) / 6; let e = 0;
      for (let fr = 0; fr <= 1; fr += 0.01) { const re = 1 - fr + fr * Math.cos(step), im = fr * Math.sin(step); e = Math.max(e, Math.abs(Math.atan2(im, re) - fr * step)); }
      return res(toDeg(e) <= 10, `±${f(toDeg(e), 2)}°`, '≤ 10° (nearest sample in v0: ±30°)');
    },
  },
  { id: 'tfm-arim', model: 'fmc-tfm', title: 'TFM agrees with arim on the same inputs', reference: 'arim (MIT), ROADMAP.md Phase 4 gate', tolerance: 'one pixel, stated dB', phase: 4, run: planned },
];

export function runAll(): Array<ValidationCase & { result: CaseResult; ms: number }> {
  return CASES.map((c) => { const t = Date.now(); let result: CaseResult; try { result = c.run(); } catch (e) { result = { status: 'fail', measured: `error: ${(e as Error).message}`, expected: '' }; } return { ...c, result, ms: Date.now() - t }; });
}
