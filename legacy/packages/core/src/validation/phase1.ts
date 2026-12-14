// Phase 1 validation cases (conventional UT). Written before the models they test.
// Hand values were computed independently (calculator / separate script) before the code existed.
import { refract, criticalAngle, wedgeOnPart } from '../refraction/index.ts';
import { fluidSolidEnergy, freeSurfaceSV } from '../refraction/interfaces.ts';
import { besselJ1, spreadConstant, onAxisPressure } from '../probe/piston.ts';
import { conventionalAScan, burst, type ConventionalSetup, type Reflector } from '../ascan/conventional.ts';
import { foldDepth, readGate } from '../ascan/gates.ts';
import { dacAt, tcgGainDb } from '../ascan/dac.ts';
import { peakIndex } from '../ascan/index.ts';
import { mm, us, MHz, deg, toDeg, toMm, toUs } from '../units.ts';
import type { ValidationCase, CaseResult } from './cases.ts';
import { nearFieldRect, onAxisPressureRect, lastAxialMaximum, beamHalfAngleRect } from '../probe/rect.ts';
import { plateProfile, stepWedgeProfile, quadrantEndProfile, polygonArea, outlinePoints, closureError, selfIntersects, type Profile } from '../geometry/profile.ts';
import { LIBRARY, checkLibrary, genericContact, genericPaLinear, type LibraryRecord } from '../library/index.ts';

const res = (ok: boolean, measured: string, expected: string): CaseResult => ({ status: ok ? 'pass' : 'fail', measured, expected });
const f = (v: number, d = 3): string => v.toFixed(d);
const ACR = 2730, CL = 5900, CS = 3230; // ROADMAP.md Phase 1 gate values
const db = (a: number, b: number): number => 20 * Math.log10(a / b);

/** Straight-beam setup in steel: Ø10 mm, 5 MHz, 60 % bandwidth, no attenuation. */
const straight = (reflectors: Reflector[], range: number, T: number, backwall = false): ConventionalSetup => ({
  frequency: F5, bandwidth: 0.6, crystalD: 10 * mm, cPart: CL, cL: CL, cS: CS, mode: 'L', beta: 0, wedge: null,
  indexX: 0, thickness: T, attenuationDbPerM: 0, reflectors, range, backwall, legs: 1, transmission: 1,
});
const F5 = 5 * MHz;
const peakAt = (s: ConventionalSetup, sp: number, c: number): number => {
  const tr = conventionalAScan(s).trace, t = (2 * sp) / c;
  return peakIndex(tr, t - 1 * us, t + 1 * us).value;
};

export const PHASE1_CASES: ValidationCase[] = [
  {
    id: 'snell-crit-1', model: 'refraction', title: 'Acrylic (2730 m/s) to steel (5900 m/s): first critical angle about 27.6°', reference: 'Snell: sin θc = c1/c2; ROADMAP.md Phase 1 gate; hand value 27.562°', tolerance: '±0.01°',
    run: () => { const a = toDeg(criticalAngle(ACR, CL) as number); return res(Math.abs(a - 27.562) <= 0.01, `${f(a)}°`, '27.562°'); },
  },
  {
    id: 'snell-crit-2', model: 'refraction', title: 'Acrylic to steel shear (3230 m/s): second critical angle about 57.7°', reference: 'Snell; ROADMAP.md Phase 1 gate; hand value 57.694°', tolerance: '±0.01°',
    run: () => { const a = toDeg(criticalAngle(ACR, CS) as number); return res(Math.abs(a - 57.694) <= 0.01, `${f(a)}°`, '57.694°'); },
  },
  {
    id: 'snell-wedge-36', model: 'refraction', title: '36° acrylic wedge on steel gives about 44.1° shear', reference: 'Snell; ROADMAP.md Phase 1 gate; hand value 44.062°', tolerance: '±0.01°',
    run: () => {
      const w = wedgeOnPart({ angle: 36 * deg, c: ACR, height: 10 * mm }, CL, CS);
      const a = toDeg(w.angleS as number), b = toDeg(refract(36 * deg, ACR, CS) as number);
      return res(Math.abs(a - 44.062) <= 0.01 && Math.abs(a - b) < 1e-12 && w.regime === 'shear-only', `${f(a)}°, ${w.regime}`, '44.062°, shear-only');
    },
  },
  {
    id: 'wedge-delay', model: 'refraction', title: '36° wedge, crystal centre 10 mm high: path 12.361 mm, two-way delay 9.055 µs, index 7.265 mm ahead', reference: 'Wedge geometry: l = h/cos α, t = 2l/c, x = h tan α', tolerance: '±0.001 mm, ±0.001 µs',
    run: () => {
      const w = wedgeOnPart({ angle: 36 * deg, c: ACR, height: 10 * mm }, CL, CS);
      const ok = Math.abs(toMm(w.wedgePath) - 12.3607) <= 0.001 && Math.abs(toUs(w.wedgeDelay) - 9.0554) <= 0.001 && Math.abs(toMm(w.indexOffset) - 7.2654) <= 0.001;
      return res(ok, `${f(toMm(w.wedgePath), 4)} mm, ${f(toUs(w.wedgeDelay), 4)} µs, ${f(toMm(w.indexOffset), 4)} mm`, '12.3607 mm, 9.0554 µs, 7.2654 mm');
    },
  },
  {
    id: 'interface-normal', model: 'refraction', title: 'Acrylic/steel normal incidence: energy transmission 4Z1Z2/(Z1+Z2)² = 0.24500', reference: 'ROADMAP.md 3.1 (Z = ρc); ρ 1190 / 7850 kg/m³', tolerance: '±1e-5',
    run: () => { const e = fluidSolidEnergy(0, 1190, ACR, 7850, CL, CS); return res(Math.abs(e.TL - 0.244999) <= 1e-5 && e.TS < 1e-12, `${f(e.TL, 6)}`, '0.244999'); },
  },
  {
    id: 'interface-energy', model: 'refraction', title: 'Wedge to steel: reflected + L + S energy = 1 at every angle 0–80°', reference: 'Energy conservation (independent check of the coefficient formulas)', tolerance: '1e-9',
    run: () => {
      let e = 0;
      for (let a = 0; a <= 80; a += 0.5) { const c = fluidSolidEnergy(a * deg, 1190, ACR, 7850, CL, CS); e = Math.max(e, Math.abs(c.R + c.TL + c.TS - 1)); }
      return res(e <= 1e-9, `max error ${e.toExponential(2)}`, '≤ 1e-9');
    },
  },
  {
    id: 'free-surface-sv', model: 'refraction', title: 'Shear wave at a free steel surface: |R| = 1 at 0°, R = +1 at 45°, |R| = 1 past 33.2°, R = −0.128 at 30°', reference: 'Free-surface SV reflection (Achenbach, Wave Propagation in Elastic Solids, 1973); hand value at 30°', tolerance: '±0.001',
    run: () => {
      const m = (b: number): number => freeSurfaceSV(b * deg, CL, CS).re;
      const ab = (b: number): number => { const r = freeSurfaceSV(b * deg, CL, CS); return Math.hypot(r.re, r.im); };
      const ok = Math.abs(ab(0) - 1) < 1e-9 && Math.abs(m(45) - 1) < 1e-9 && Math.abs(ab(40) - 1) < 1e-9 && Math.abs(ab(70) - 1) < 1e-9 && Math.abs(m(30) + 0.1284) <= 0.001;
      return res(ok, `|R0| ${f(ab(0))}, R45 ${f(m(45))}, |R40| ${f(ab(40))}, R30 ${f(m(30), 4)}`, '1, 1, 1, −0.1284');
    },
  },
  {
    id: 'bessel-j1', model: 'probe', title: 'Bessel J1: J1(1) = 0.4400506, first zero 3.8317060', reference: 'DLMF 10.9.2 integral; values from DLMF tables', tolerance: '1e-7',
    run: () => {
      let lo = 3, hi = 4.5; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (besselJ1(m) > 0) lo = m; else hi = m; }
      return res(Math.abs(besselJ1(1) - 0.4400505857) < 1e-7 && Math.abs(lo - 3.8317059702) < 1e-7, `${f(besselJ1(1), 8)}, ${f(lo, 7)}`, '0.44005059, 3.8317060');
    },
  },
  {
    id: 'spread-constants', model: 'probe', title: 'Circular piston: −6 dB pulse-echo constant ≈ 0.51, first null 1.22', reference: 'Far field 2J1(x)/x (Kinsler et al., Fundamentals of Acoustics); textbook 0.51 (ROADMAP.md 3.3), 1.22', tolerance: '±1 % / ±0.5 %',
    run: () => {
      const k6 = spreadConstant(-6, true), k0 = spreadConstant(-Infinity, false);
      return res(Math.abs(k6 - 0.51) / 0.51 <= 0.01 && Math.abs(k0 - 1.22) / 1.22 <= 0.005, `${f(k6, 4)}, ${f(k0, 4)}`, '0.51, 1.22');
    },
  },
  {
    id: 'on-axis-last-max', model: 'probe', title: 'On-axis field of Ø10 mm, λ 1.18 mm: last maximum at (D² − λ²)/4λ = 20.891 mm', reference: 'Exact on-axis piston pressure (Kinsler et al.)', tolerance: '±0.02 mm',
    run: () => {
      let best = 0, z = 0; for (let x = 5 * mm; x < 60 * mm; x += 0.01 * mm) { const p = onAxisPressure(x, 5 * mm, 1.18 * mm); if (p > best) { best = p; z = x; } }
      return res(Math.abs(toMm(z) - 20.891) <= 0.02, `${f(toMm(z))} mm`, '20.891 mm');
    },
  },
  {
    id: 'pulse-bandwidth', model: 'ascan', title: 'Pulse: measured −6 dB fractional bandwidth equals the set 60 %', reference: 'Gaussian pulse spectrum, direct Fourier transform', tolerance: '±2 %',
    run: () => {
      const dt = 1e-9, n = 4096, v = burst(F5, 0.6, dt, n);
      const amp = (fr: number): number => { let re = 0, im = 0; for (let i = 0; i < n; i++) { const t = (i - n / 2) * dt; re += (v[i] as number) * Math.cos(2 * Math.PI * fr * t); im += (v[i] as number) * Math.sin(2 * Math.PI * fr * t); } return Math.hypot(re, im); };
      const pk = amp(F5); let lo = F5, hi = F5;
      while (amp(lo) > pk / 2) lo -= 0.005 * MHz;
      while (amp(hi) > pk / 2) hi += 0.005 * MHz;
      const bw = (hi - lo) / F5;
      return res(Math.abs(bw - 0.6) <= 0.012, `${f(bw * 100, 1)} %`, '60.0 %');
    },
  },
  {
    id: 'ascan-backwall-conv', model: 'ascan', title: '100 mm steel back wall arrives at 33.9 µs (conventional engine)', reference: 't = 2T/c; ROADMAP.md Phase 1 gate', tolerance: 'one sample',
    run: () => {
      const r = conventionalAScan(straight([], 150 * mm, 100 * mm, true)), p = peakIndex(r.trace, 30 * us, 37 * us), e = (2 * 0.1) / CL;
      return res(Math.abs(p.time - e) <= r.trace.dt, `${f(toUs(p.time))} µs`, `${f(toUs(e))} µs`);
    },
  },
  {
    id: 'distance-laws', model: 'ascan', title: 'Far-field distance laws per doubling: back wall −6 dB, side-drilled hole −9 dB, flat-bottom hole −12 dB', reference: 'Far-field reflector laws (Krautkrämer, Ultrasonic Testing of Materials, DGS chapter)', tolerance: '±0.2 dB',
    run: () => {
      const bw = db(peakAt(straight([], 250 * mm, 200 * mm, true), 200 * mm, CL), peakAt(straight([], 150 * mm, 100 * mm, true), 100 * mm, CL));
      const sd = (z: number): number => peakAt(straight([{ kind: 'sdh', x: 0, z, d: 2 * mm }], 250 * mm, 300 * mm), z, CL);
      const fb = (z: number): number => peakAt(straight([{ kind: 'fbh', x: 0, z, d: 2 * mm }], 250 * mm, 300 * mm), z, CL);
      const a = db(sd(200 * mm), sd(100 * mm)), b = db(fb(200 * mm), fb(100 * mm));
      return res(Math.abs(bw + 6.02) <= 0.2 && Math.abs(a + 9.03) <= 0.2 && Math.abs(b + 12.04) <= 0.2, `${f(bw, 2)} / ${f(a, 2)} / ${f(b, 2)} dB`, '−6.02 / −9.03 / −12.04 dB');
    },
  },
  {
    id: 'skip-depth', model: 'ascan', title: '60° in 20 mm plate: sound path 50 mm is on the second leg at 15 mm depth; full skip 69.28 mm', reference: 'd = s cos β folded at T; skip = 2T tan β', tolerance: '±0.001 mm',
    run: () => {
      const r = foldDepth(50 * mm, 60 * deg, 20 * mm);
      const skip = 2 * 20 * mm * Math.tan(60 * deg);
      return res(Math.abs(toMm(r.depth) - 15) < 0.001 && r.leg === 2 && Math.abs(toMm(skip) - 69.282) < 0.001, `${f(toMm(r.depth))} mm, leg ${r.leg}`, '15.000 mm, leg 2');
    },
  },
  {
    id: 'gate-reading', model: 'ascan', title: 'Gate A on a Ø2 mm hole centred at 30 mm reads 29 mm: the echo comes from the near edge', reference: 's = c t / 2; s = z − d/2 (specular reflection at the hole surface); hand value', tolerance: 'one sample',
    run: () => {
      const r = conventionalAScan(straight([{ kind: 'sdh', x: 0, z: 30 * mm, d: 2 * mm }], 60 * mm, 60 * mm));
      const disp = Float32Array.from(r.trace.data, (v) => Math.abs(v) * 10);
      const g = readGate(disp, r.trace.dt, CL, { start: 25 * mm, width: 10 * mm, threshold: 0.05 }, 0, 60 * mm, 'peak');
      const step = (CL * r.trace.dt) / 2;
      return res(g !== null && Math.abs((g.s - 29 * mm)) <= step, g ? `${f(toMm(g.s))} mm` : 'no signal', `29.000 mm (sample ${f(toMm(step), 3)} mm)`);
    },
  },
  {
    id: 'dac-tcg', model: 'ascan', title: 'TCG built from three DAC points brings all three to the same height', reference: 'TCG definition: gain(s) = 20 log(DAC(s0)/DAC(s))', tolerance: '0.001 dB',
    run: () => {
      const pts = [{ s: 20 * mm, amp: 0.5 }, { s: 40 * mm, amp: 0.2 }, { s: 60 * mm, amp: 0.08 }];
      let e = 0; for (const p of pts) e = Math.max(e, Math.abs(db(p.amp, pts[0]!.amp) + tcgGainDb(pts, p.s)));
      const mid = dacAt(pts, 30 * mm), expMid = Math.sqrt(0.5 * 0.2);
      return res(e < 1e-3 && Math.abs(db(mid, expMid)) < 1e-3, `max ${f(e, 4)} dB; midpoint ${f(mid, 4)}`, `0 dB; ${f(expMid, 4)} (linear in dB)`);
    },
  },
  {
    id: 'rect-near-field', model: 'probe', title: 'Rectangular near field N = k L² / 4λ (published k table) agrees with the exact on-axis field, ratios 1.0 to 0.3', reference: 'k: Evident beam-characteristics tutorial (checked 2026-12-11); exact on-axis Rayleigh integral', tolerance: '±3 % (L 10 mm, λ 1.18 mm: finite-λ shift as in (D² − λ²)/4λ); ±1 % for 20 × 6 mm',
    run: () => {
      const lam = 1.18 * mm, f = CL / lam;
      let worst = 0;
      const rows: string[] = [];
      for (const [a, b] of [[10, 10], [10, 9], [10, 8], [10, 7], [10, 6], [10, 5], [10, 4], [10, 3]] as const) {
        const n = nearFieldRect(a * mm, b * mm, f, CL), z = lastAxialMaximum((x) => onAxisPressureRect(x, a * mm, b * mm, lam, 1024), 0.3 * n, 2 * n, 0.02 * mm);
        worst = Math.max(worst, Math.abs(z / n - 1)); rows.push(`${b / a}: ${f1(100 * (z / n - 1))}%`);
      }
      const n2 = nearFieldRect(20 * mm, 6 * mm, f, CL), z2 = lastAxialMaximum((x) => onAxisPressureRect(x, 20 * mm, 6 * mm, lam, 1024), 0.3 * n2, 2 * n2, 0.02 * mm), e2 = Math.abs(z2 / n2 - 1);
      return res(worst <= 0.03 && e2 <= 0.01, `worst ${f1(100 * worst)} %; 20 × 6: ${f1(100 * e2)} % (${rows.join(', ')})`, '≤ 3 %; ≤ 1 %');
    },
  },
  {
    id: 'rect-spread', model: 'probe', title: 'Rectangular crystal half-amplitude (−6.02 dB) pulse-echo half-angle: sin θ = 0.4429 λ/a', reference: 'sinc² = 1/2 at x = 1.39156 (hand value); Kinsler et al.', tolerance: '±0.0005',
    run: () => { const k6 = (Math.sin(beamHalfAngleRect(20 * Math.log10(0.5), 10 * mm, 1.18 * mm) as number) * 10) / 1.18; return res(Math.abs(k6 - 0.44295) <= 0.0005, f(k6, 4), '0.4429'); },
  },
  {
    id: 'profiles', model: 'geometry', title: 'Generators: closed outlines, no self-intersection, areas match (plate 5000, step wedge 1500, V1 27 853.98 mm²)', reference: 'ROADMAP.md 3.8 generator tests; V1 area = 200·100 + π·100²/4', tolerance: 'closure 1e-12 m, area ±0.01 %',
    run: () => {
      const cases: Array<[string, Profile, number]> = [
        ['plate', plateProfile(200 * mm, 25 * mm), 5000],
        ['step', stepWedgeProfile(20 * mm, [5, 10, 15, 20, 25].map((t) => t * mm)), 20 * (5 + 10 + 15 + 20 + 25)],
        ['V1', quadrantEndProfile(300 * mm, 100 * mm), 200 * 100 + (Math.PI * 100 * 100) / 4],
      ];
      const out: string[] = []; let ok = true;
      for (const [n, p, a] of cases) {
        const area = Math.abs(polygonArea(outlinePoints(p, 20000))) / (mm * mm), e = Math.abs(area / a - 1), cl = closureError(p), si = selfIntersects(p);
        ok &&= e <= 1e-4 && cl <= 1e-12 && !si;
        out.push(`${n} ${f(area, 2)}`);
      }
      return res(ok, out.join(', '), 'plate 5000.00, step 1500.00, V1 27853.98');
    },
  },
  {
    id: 'v1-r100', model: 'geometry', title: 'V1 profile: probe on the R100 centre gives the arc echo at 100 mm sound path for 45°, 60° and 70°', reference: 'R100 from supplier pages (library/blocks.ts); a ray from the centre meets the arc at normal incidence', tolerance: 'one sample',
    run: () => {
      const prof = quadrantEndProfile(300 * mm, 100 * mm), out: string[] = []; let ok = true;
      for (const a of [45, 60, 70]) {
        const r = conventionalAScan({ ...straight([], 120 * mm, 100 * mm), frequency: 4 * MHz, cPart: CS, mode: 'S', beta: a * deg, crystalD: 10 * mm, indexX: 200 * mm, legs: 1, profile: prof });
        const first = r.echoes.filter((e) => e.kind === 'backwall').sort((x, y) => x.s - y.s)[0];
        const step = (CS * r.trace.dt) / 2;
        ok &&= !!first && Math.abs(first.s - 100 * mm) <= step;
        out.push(`${a}°: ${first ? f(toMm(first.s), 3) : 'none'} mm`);
      }
      return res(ok, out.join(', '), '100.000 mm');
    },
  },
  {
    id: 'step-wedge', model: 'geometry', title: 'Step wedge: 0° probe over the 15 mm step reads 15 mm, no echo from the neighbours', reference: 'Ray tracing on the generated profile', tolerance: 'one sample',
    run: () => {
      const r = conventionalAScan({ ...straight([], 40 * mm, 25 * mm), indexX: 50 * mm, profile: stepWedgeProfile(20 * mm, [5, 10, 15, 20, 25].map((t) => t * mm)) });
      const first = r.echoes.sort((x, y) => x.s - y.s)[0], step = (CL * r.trace.dt) / 2;
      const neighbours = r.echoes.some((e) => Math.abs(e.s - 10 * mm) < step || Math.abs(e.s - 20 * mm) < step);
      return res(!!first && Math.abs(first.s - 15 * mm) <= step && !neighbours, first ? `${f(toMm(first.s))} mm${neighbours ? ', neighbour echo' : ''}` : 'none', '15.000 mm');
    },
  },
  {
    id: 'trace-vs-images', model: 'geometry', title: 'Ray tracer agrees with the plate model: 25 mm plate, 0°, back-wall echoes at 25, 50, 75 mm', reference: 'Two independent methods (mirror images vs ray tracing)', tolerance: 'one sample',
    run: () => {
      const r = conventionalAScan({ ...straight([], 80 * mm, 25 * mm), indexX: 100 * mm, profile: plateProfile(200 * mm, 25 * mm) });
      const s = r.echoes.map((e) => toMm(e.s)).sort((a, b) => a - b).slice(0, 3), step = toMm((CL * r.trace.dt) / 2);
      return res(s.length === 3 && [25, 50, 75].every((v, i) => Math.abs((s[i] as number) - v) <= step), s.map((v) => f(v)).join(', ') + ' mm', '25, 50, 75 mm');
    },
  },
  {
    id: 'library-check', model: 'library', title: 'Library records pass the checker; the checker catches planted errors', reference: 'ROADMAP.md 5 validation script', tolerance: 'no errors / every planted error found',
    run: () => {
      const errs = checkLibrary(LIBRARY).filter((i) => i.level === 'error');
      const bad = [
        { ...genericContact({ frequency_mhz: 5, crystal: { shape: 'circular', diameter_mm: 10 } }), id: 'dup' },
        { ...genericContact({ frequency_mhz: 5, crystal: { shape: 'circular', diameter_mm: 10 } }), id: 'dup' },
        { ...genericPaLinear({ frequency_mhz: 5, elements: 16, pitch_mm: 0.6, element_width_mm: 0.7 }), id: 'wide' },
        { ...(LIBRARY.find((r) => r.kind === 'wedge') as LibraryRecord), id: 'orphan', name: 'orphan', fits_case: 'Z99' } as LibraryRecord,
        { ...genericContact({ frequency_mhz: 5, crystal: { shape: 'circular', diameter_mm: 10 } }), id: 'nourl', status: 'seed' as const, manufacturer: 'X' },
      ];
      const found = new Set(checkLibrary(bad).filter((i) => i.level === 'error').map((i) => i.id));
      const ok = errs.length === 0 && ['dup', 'wide', 'orphan', 'nourl'].every((id) => found.has(id));
      return res(ok, `${errs.length} errors in library; planted found: ${[...found].sort().join(', ')}`, '0; dup, nourl, orphan, wide');
    },
  },
  { id: 'v2-block', model: 'geometry', title: 'V2 block: R25 and R50 echo sequence', reference: 'ISO 7963 outline needed (not in a public source)', tolerance: 'one sample', phase: 1, run: () => ({ status: 'planned', measured: 'not implemented yet', expected: '' }) },
];

const f1 = (v: number): string => v.toFixed(1);
