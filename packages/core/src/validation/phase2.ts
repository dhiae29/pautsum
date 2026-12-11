// Phase 2 (TOFD) validation cases. Hand values computed separately from the closed forms in tofd/index.ts.
import type { ValidationCase, CaseResult } from './cases.ts';
import { peakIndex } from '../ascan/index.ts';
import type { Flaw } from '../geometry/flaws.ts';
import {
  optimalPcs, tofdGeometry, tofdAScan, tofdDScan, deadZones, depthFromTime, depthPerTime, hyperbolaTime, pulseDuration,
  backwallShadow, type TofdSetup, type TofdScanParams,
} from '../tofd/index.ts';
import { mm, us, MHz, deg, toMm, toUs } from '../units.ts';

const CL = 5900, CS = 3230, F5 = 5 * MHz;
const res = (ok: boolean, measured: string, expected: string): CaseResult => ({ status: ok ? 'pass' : 'fail', measured, expected });
const f = (v: number, d = 3): string => v.toFixed(d);
const gate: TofdSetup = { pcs: optimalPcs(25 * mm, 60 * deg), xc: 0.1, thickness: 25 * mm, cL: CL, cS: CS, angle: 60 * deg, frequency: F5, bandwidth: 0.6 };
const scan = (setup: TofdSetup, flaws: Flaw[], y: number): ReturnType<typeof tofdAScan> => {
  const geometry = tofdGeometry(setup);
  return tofdAScan({ setup, geometry, y, flaws, grain: [], grainLevel: 0, blockLength: 0.2, attenuationDbPerM: 0 });
};
const ampAt = (tr: ReturnType<typeof tofdAScan>, t: number): number => Math.abs(peakIndex(tr, t - 0.1 * us, t + 0.1 * us).value);

export const PHASE2_CASES: ValidationCase[] = [
  {
    id: 'tofd-pulse', model: 'tofd', title: 'Pulse duration (−20 dB envelope), 5 MHz, 60 % bandwidth', reference: 'τ = 2σ√(2 ln 10), σ = 2√ln2/(πBf); hand value', tolerance: '±0.001 µs',
    run: () => { const t = toUs(pulseDuration(F5, 0.6)); return res(Math.abs(t - 0.7583) <= 0.001, `${f(t, 4)} µs`, '0.7583 µs'); },
  },
  {
    id: 'tofd-deadzone', model: 'tofd', title: 'Dead zones, 25 mm plate, PCS 57.7 mm, 5 MHz 60 %: under the lateral wave 11.58 mm, above the back wall 3.57 mm', reference: 'd = √((S + cτ/2)² − S²); T − √((√(S²+T²) − cτ/2)² − S²); hand values', tolerance: '±0.01 mm',
    run: () => { const z = deadZones(gate); return res(Math.abs(toMm(z.lateral) - 11.582) <= 0.01 && Math.abs(toMm(z.backwall) - 3.572) <= 0.01, `${f(toMm(z.lateral))} / ${f(toMm(z.backwall))} mm`, '11.582 / 3.572 mm'); },
  },
  {
    id: 'tofd-resolution', model: 'tofd', title: 'Depth step per 10 ns sample at 2T/3 (beams crossing there): 0.059 mm', reference: '∂d/∂t = c√(S²+d²)/(2d); equals c·dt here because S = 2d·tan 60°', tolerance: '±1e-6 mm',
    run: () => {
      const d = (2 / 3) * 25 * mm, v = toMm(depthPerTime(d, gate.pcs / 2, CL, 10e-9));
      return res(Math.abs(v - 0.059) <= 1e-6, `${f(v, 6)} mm`, '0.059000 mm');
    },
  },
  {
    id: 'tofd-hyperbola', model: 'tofd', title: 'Point diffractor 6 mm off the scan position: arrival on the hyperbola 2√(S²+d²+dy²)/c, 13.067 µs', reference: 'ROADMAP.md 3.5 (D-scan arcs); hand value', tolerance: 'one sample',
    run: () => {
      const s: TofdSetup = { ...gate, pcs: 70 * mm, thickness: 40 * mm };
      const tr = scan(s, [{ kind: 'pore', x: 0.1, z: 15 * mm, size: 1 * mm, y0: 0.05, y1: 0.05 }], 0.056);
      const te = hyperbolaTime(15 * mm, 35 * mm, 6 * mm, CL), p = peakIndex(tr, te - 0.15 * us, te + 0.15 * us);
      return res(Math.abs(p.time - te) <= tr.dt && Math.abs(toUs(te) - 13.0673) < 1e-3, `${f(toUs(p.time))} µs`, `${f(toUs(te))} µs`);
    },
  },
  {
    id: 'tofd-dscan-arc', model: 'tofd', title: 'D-scan: a point diffractor is earliest at its own scan position (apex of the arc)', reference: 'Hyperbola minimum at dy = 0', tolerance: 'one scan step',
    run: () => {
      const s: TofdSetup = { ...gate, pcs: 70 * mm, thickness: 40 * mm }, geometry = tofdGeometry(s);
      const p: Omit<TofdScanParams, 'y'> = { setup: s, geometry, flaws: [{ kind: 'pore', x: 0.1, z: 15 * mm, size: 1 * mm, y0: 0.042, y1: 0.042 }], grain: [], grainLevel: 0, blockLength: 0.2, attenuationDbPerM: 0 };
      const ys = Array.from({ length: 41 }, (_, i) => 0.022 + i * 1e-3), d = tofdDScan(p, ys);
      let best = -1, bt = Infinity;
      const te = hyperbolaTime(15 * mm, 35 * mm, 0, CL), dyMax = 12 * mm;
      ys.forEach((y, i) => {
        const t = hyperbolaTime(15 * mm, 35 * mm, y - 0.042, CL);
        if (Math.abs(y - 0.042) > dyMax) return;
        const row = { data: d.rows.subarray(i * d.samples, (i + 1) * d.samples), dt: d.dt, t0: d.t0 };
        const pk = peakIndex(row, t - 0.15 * us, t + 0.15 * us);
        if (pk.time < bt) { bt = pk.time; best = y; }
      });
      return res(Math.abs(best - 0.042) <= 1e-3 + 1e-9 && Math.abs(bt - te) <= d.dt, `apex at ${f(best * 1e3, 1)} mm, ${f(toUs(bt))} µs`, `42.0 mm, ${f(toUs(te))} µs`);
    },
  },
  {
    id: 'tofd-bw-shadow', model: 'tofd', title: 'Back-wall-breaking crack 8 mm high under the pair: back wall interrupted; 20 mm away along the scan: unchanged', reference: 'Geometric shadow over the first Fresnel zone (AUDIT.md P6)', tolerance: 'blocked ≥ 90 %; away ≤ 1 %',
    run: () => {
      const G = tofdGeometry(gate), crack: Flaw = { kind: 'crack', x: 0.1, z: 17 * mm, size: 8 * mm, y0: 0.04, y1: 0.06 };
      const on = backwallShadow(gate, G, 0.05, [crack]), off = backwallShadow(gate, G, 0.08, [crack]);
      const a0 = ampAt(scan(gate, [], 0.05), G.tBackwall), a1 = ampAt(scan(gate, [crack], 0.05), G.tBackwall);
      return res(on >= 0.9 && off <= 0.01 && a1 <= 0.1 * a0, `blocked ${f(100 * on, 1)} %, away ${f(100 * off, 1)} %, echo ${f(100 * a1 / a0, 1)} %`, '≥ 90 %, ≤ 1 %, ≤ 10 %');
    },
  },
  {
    id: 'tofd-surface-crack', model: 'tofd', title: 'Surface-breaking crack 6 mm deep between the probes: lateral wave interrupted, no upper tip, lower tip at 6 mm', reference: 'Lateral-wave shadow; depth from the lower-tip time', tolerance: 'lateral ≤ 10 %; one sample',
    run: () => {
      const s: TofdSetup = { ...gate, pcs: 70 * mm, thickness: 40 * mm }, G = tofdGeometry(s);
      const crack: Flaw = { kind: 'crack', x: 0.1, z: 0, size: 6 * mm, y0: 0.04, y1: 0.06 };
      const a0 = ampAt(scan(s, [], 0.05), G.tLateral), tr = scan(s, [crack], 0.05), a1 = ampAt(tr, G.tLateral);
      const te = hyperbolaTime(6 * mm, G.S, 0, CL), p = peakIndex(tr, te - 0.15 * us, te + 0.15 * us), d = depthFromTime(p.time, G.S, CL);
      const step = depthPerTime(6 * mm, G.S, CL, tr.dt);
      return res(a1 <= 0.1 * a0 && Math.abs(d - 6 * mm) <= step, `lateral ${f(100 * a1 / a0, 1)} %, lower tip ${f(toMm(d))} mm`, `≤ 10 %, 6.000 mm (one sample ${f(toMm(step))} mm)`);
    },
  },
];
