// Array set-up shared by the PAUT and TFM pages, and everything derived from it. SI throughout; the views convert for display.
import { signal } from '@preact/signals';
import {
  LIBRARY, getMaterial, attenuationDbPerM, arrayLayout, beamLaw, focusPath, flawPoints, gratingLobes, scanTime, imageTime, fmcBytes, pairCount,
  type ArraySetup, type ArrayLayout, type BeamLaw, type BeamSpec, type FocusMode, type Flaw, type Gate, type Grid, type PaLinearProbe, mm, MHz, deg,
} from '@ultrasim/core';
import type { PautRequest } from '../workers/paut.worker.ts';
import type { FieldRequest } from '../workers/field.worker.ts';
import type { TfmRequest } from '../workers/tfm.worker.ts';

export interface ArrayState {
  materialId: string;
  thickness: number;
  /** x is measured from the middle of the array. */
  flaws: Flaw[];
  attenuation: boolean;
  /** 2 = also follow the sound that skips once off the back wall. */
  legs: 1 | 2;
  frequency: number;
  bandwidth: number;
  elements: number;
  pitch: number;
  width: number;
  libraryId: string | null;
  coupling: 'contact' | 'wedge';
  /** Water makes it an immersion set-up. */
  wedgeMaterialId: 'rexolite' | 'acrylic' | 'water';
  wedgeAngle: number;
  firstHeight: number;
  waveMode: 'L' | 'S';
  // PAUT
  scan: 'sector' | 'linear';
  angleMin: number;
  angleMax: number;
  angleStep: number;
  /** Linear scan: active elements and fixed beam angle. */
  aperture: number;
  linearAngle: number;
  focusMode: FocusMode;
  focus: number;
  /** Selected beam; null = the middle one. */
  beam: number | null;
  /** dB; null = strongest echo of the scan at 80 %. */
  gain: number | null;
  /** Sound path shown; null = long enough for the chosen legs. */
  range: number | null;
  gate: Gate;
  // TFM
  pixel: number;
  /** Image limits along the surface; null = around the natural beam of the wedge. */
  x0: number | null;
  x1: number | null;
  /** Range of levels shown (dB below the brightest pixel). */
  dynamic: number;
}

const flaw = (kind: Flaw['kind'], x: number, z: number, size: number): Flaw => ({ kind, x: x * mm, z: z * mm, size: size * mm, y0: 0, y1: 0 });

export const DEFAULT_ARRAY: ArrayState = {
  materialId: 'carbon-steel', thickness: 25 * mm, flaws: [flaw('sdh', 28, 15, 2), flaw('crack', 42, 21, 4)], attenuation: true, legs: 1,
  frequency: 5 * MHz, bandwidth: 0.6, elements: 32, pitch: 0.5 * mm, width: 0.45 * mm, libraryId: null,
  coupling: 'wedge', wedgeMaterialId: 'rexolite', wedgeAngle: 36 * deg, firstHeight: 5 * mm, waveMode: 'S',
  scan: 'sector', angleMin: 40 * deg, angleMax: 70 * deg, angleStep: 1 * deg, aperture: 16, linearAngle: 0, focusMode: 'path', focus: 30 * mm,
  beam: null, gain: null, range: null, gate: { start: 5 * mm, width: 60 * mm, threshold: 0.2 },
  pixel: 0.25 * mm, x0: null, x1: null, dynamic: 30,
};

const CONTACT: Partial<ArrayState> = { coupling: 'contact', waveMode: 'L', thickness: 40 * mm, gate: { start: 5 * mm, width: 30 * mm, threshold: 0.2 } };
export const ARRAY_PRESETS: ReadonlyArray<{ id: string; state: Partial<ArrayState> }> = [
  { id: 'sector', state: {} },
  { id: 'leg2', state: { legs: 2, focus: 40 * mm, thickness: 15 * mm, flaws: [flaw('sdh', 38, 5, 2)], gate: { start: 30 * mm, width: 30 * mm, threshold: 0.2 } } },
  { id: 'linear', state: { ...CONTACT, scan: 'linear', elements: 64, pitch: 0.6 * mm, width: 0.54 * mm, aperture: 24, focusMode: 'depth', focus: 20 * mm, flaws: [flaw('sdh', -8, 10, 2), flaw('sdh', 0, 20, 2), flaw('sdh', 8, 30, 2)] } },
  { id: 'grating', state: { ...CONTACT, elements: 16, pitch: 1.5 * mm, width: 1.35 * mm, angleMin: -60 * deg, angleMax: 60 * deg, focus: 25 * mm, flaws: [flaw('sdh', 0, 25, 2)] } },
];

/** Shared by both pages and kept when the tab changes. */
export const arrayState = signal<ArrayState>(DEFAULT_ARRAY);
export const setArray = (p: Partial<ArrayState>): void => { arrayState.value = { ...arrayState.value, ...p }; };

export const ARRAY_LIBRARY = LIBRARY.filter((r): r is PaLinearProbe => r.kind === 'pa-linear');
/** Values of a library probe. What the datasheet does not give stays as the user set it (the page lists it as missing). */
export function applyArrayProbe(r: PaLinearProbe): Partial<ArrayState> {
  return {
    libraryId: r.id, frequency: r.frequency_mhz * MHz, elements: r.elements, pitch: r.pitch_mm * mm, beam: null,
    ...(r.bandwidth_pct !== null ? { bandwidth: r.bandwidth_pct / 100 } : {}), ...(r.element_width_mm !== null ? { width: r.element_width_mm * mm } : {}),
  };
}

/** Two-way grating-lobe level (amplitude ratio) from which the page warns: −30 dB. */
export const LOBE_WARN = 10 ** (-30 / 20);
/** Work limits that keep a phone usable: full-matrix memory (bytes) and TFM additions. */
const MAX_BYTES = 200e6, MAX_SUMS = 1.5e9;

export interface Beam extends BeamSpec, BeamLaw { lobes: Array<{ angle: number; level: number }> }

export interface ArrayDerived {
  setup: ArraySetup;
  layout: ArrayLayout;
  flaws: Flaw[];
  /** Warnings for both pages, then for each page only. */
  warnings: string[];
  pautWarnings: string[];
  tfmWarnings: string[];
  beams: Beam[];
  /** Selected beam. */
  index: number;
  range: number;
  /** Near-field length of the selected aperture in the part, wedge path taken off (m). */
  nearField: number;
  scan: PautRequest | null;
  /** The region the scan covers. */
  scanGrid: Grid;
  field: FieldRequest | null;
  tfm: TfmRequest | null;
  tfmGrid: Grid;
  cost: { signals: number; pixels: number; sums: number; bytes: number };
}

export function deriveArray(s: ArrayState): ArrayDerived {
  const material = getMaterial(s.materialId), cL = material.longitudinal_m_s, cS = material.shear_m_s ?? cL / 2;
  const warnings: string[] = [], pautWarnings: string[] = [], tfmWarnings: string[] = [];
  const wm = getMaterial(s.wedgeMaterialId), width = Math.min(s.width, s.pitch), T = s.thickness;
  const limit = T - 0.5 * mm, flaws = s.flaws.map((f) => (f.z > limit ? { ...f, z: limit } : f));
  const setup: ArraySetup = {
    elements: s.elements, pitch: s.pitch, width, frequency: s.frequency, bandwidth: s.bandwidth,
    wedge: s.coupling === 'contact' ? null : { c: wm.longitudinal_m_s, density: wm.density_kg_m3, angle: s.wedgeAngle, firstHeight: s.firstHeight, mode: s.waveMode },
    part: { cL, cS, density: material.density_kg_m3 }, thickness: T, legs: s.legs,
    attenuationDbPerM: s.attenuation ? attenuationDbPerM(material, s.frequency) : 0, scatterers: flaws.flatMap((f) => flawPoints(f, T)),
  };
  const layout = arrayLayout(setup);
  if (setup.wedge && (setup.wedge.density === null || setup.part.density === null)) warnings.push('ut.warn.noDensity');

  // ----- beams -----
  const count = s.scan === 'sector' ? s.elements : Math.min(s.aperture, s.elements);
  const lo = Math.min(s.angleMin, s.angleMax), hi = Math.max(s.angleMin, s.angleMax);
  const wanted: Array<{ angle: number; first: number }> = s.scan === 'sector'
    ? Array.from({ length: Math.floor((hi - lo) / s.angleStep + 1e-6) + 1 }, (_, i) => ({ angle: lo + i * s.angleStep, first: 0 }))
    : Array.from({ length: s.elements - count + 1 }, (_, first) => ({ angle: s.linearAngle, first }));
  const beams: Beam[] = [];
  for (const w of wanted) {
    const bare = beamLaw(layout, { ...w, count, focus: 0 });
    if (!bare) continue;
    const focus = focusPath(s.focusMode, s.focus, w.angle, bare.exitX), law = focus > 0 ? beamLaw(layout, { ...w, count, focus }) : bare;
    if (law) beams.push({ ...w, count, focus, ...law, lobes: gratingLobes(w.angle, { pitch: s.pitch, width, frequency: s.frequency, c1: layout.c1, c2: layout.c2, tilt: layout.tilt }) });
  }
  if (beams.length < wanted.length) pautWarnings.push('arr.warn.noBeam');
  const index = beams.length ? Math.min(beams.length - 1, Math.max(0, s.beam ?? Math.floor(beams.length / 2))) : 0, sel = beams[index];
  if (beams.some((b) => b.lobes.some((l) => l.level > LOBE_WARN))) pautWarnings.push('arr.warn.grating');
  // Below this shear angle the wedge also sends a longitudinal wave into the part (first critical angle: sin β = cS/cL).
  if (setup.wedge?.mode === 'S' && beams.some((b) => Math.abs(b.angle) < Math.asin(cS / cL))) pautWarnings.push('arr.warn.mixed');

  // Near field A²/4λ of the aperture as seen from the part, minus the wedge path it uses up (d1 c1/c2).
  let nearField = 0;
  if (sel) {
    const sa = (Math.sin(sel.angle) * layout.c1) / layout.c2, ca = Math.sqrt(1 - sa * sa);
    const A = (((count - 1) * s.pitch + width) * Math.cos(Math.asin(sa) - layout.tilt) * Math.cos(sel.angle)) / ca;
    const h = layout.hs.subarray(sel.first, sel.first + count).reduce((p, q) => p + q, 0) / count;
    nearField = Math.max(0, (A * A * s.frequency) / (4 * layout.c2) - ((h / ca) * layout.c1) / layout.c2);
    if (sel.focus > nearField) pautWarnings.push('arr.warn.focusFar');
  }

  // ----- scan and beam map -----
  const zMax = s.legs * T * 1.08, steepest = beams.reduce((m, b) => Math.max(m, Math.abs(b.angle)), 0);
  const range = s.range ?? Math.min(0.4, zMax / Math.cos(steepest));
  const specs: BeamSpec[] = beams.map((b) => ({ angle: b.angle, first: b.first, count: b.count, focus: b.focus }));
  let scan: PautRequest | null = specs.length ? { setup, beams: specs, range } : null;
  if (scan && fmcBytes(setup, count, scanTime(setup, specs, range)) > MAX_BYTES) { pautWarnings.push('arr.warn.tooMuch'); scan = null; }
  const grid = (x0: number, x1: number, dx: number): Grid => ({ x0, z0: 0, dx, nx: Math.max(1, Math.round((x1 - x0) / dx)), nz: Math.max(1, Math.round(zMax / dx)) });
  const ends = beams.flatMap((b) => [b.exitX, b.exitX + Math.min(range, zMax / Math.cos(b.angle)) * Math.sin(b.angle)]);
  const gx0 = Math.min(layout.xs[0] as number, ...ends) - 3 * mm, gx1 = Math.max(layout.xs[s.elements - 1] as number, ...ends) + 3 * mm;
  const field: FieldRequest | null = sel ? { setup, beam: specs[index] as BeamSpec, grid: grid(gx0, gx1, Math.max((gx1 - gx0) / 240, zMax / 160)) } : null;

  // ----- TFM: by default ±20° around the natural beam, at most 65°, plus the array itself -----
  const natural = layout.natural ?? 60 * deg, exit = beamLaw(layout, { angle: natural, first: 0, count: s.elements, focus: 0 })?.exitX ?? 0, half = -(layout.xs[0] as number);
  const side = (a: number): number => zMax * Math.tan(Math.max(-65 * deg, Math.min(65 * deg, a)));
  const x0 = s.x0 ?? exit - half + Math.min(0, side(natural - 20 * deg)), x1 = Math.max(x0 + 5 * mm, s.x1 ?? exit + half + Math.max(0, side(natural + 20 * deg)));
  const tfmGrid = grid(x0, x1, s.pixel), pixels = tfmGrid.nx * tfmGrid.nz;
  const cost = { signals: s.elements ** 2, pixels, sums: pixels * pairCount(s.elements, s.elements), bytes: fmcBytes(setup, s.elements, imageTime(setup, tfmGrid)) };
  const heavy = cost.bytes > MAX_BYTES || cost.sums > MAX_SUMS;
  if (heavy) tfmWarnings.push('arr.warn.tooMuch');
  if (s.pixel > layout.c2 / s.frequency / 2) tfmWarnings.push('tfm.warn.pixel');
  return {
    setup, layout, flaws, warnings, pautWarnings, tfmWarnings, beams, index, range, nearField, scan, scanGrid: grid(gx0, gx1, (gx1 - gx0) / 500), field,
    tfm: heavy ? null : { setup, grid: tfmGrid }, tfmGrid, cost,
  };
}

/** Gain (dB) that puts the strongest echo of the scan at 80 %, in half-dB steps. */
export const autoGain = (env: Float32Array): number => Math.round(40 * Math.log10(0.8 / Math.max(1e-9, env.reduce((m, v) => Math.max(m, v), 0)))) / 2;

/**
 * Scan picture in true geometry: amplitude at every grid point, −1 outside the beams. Neighbouring beams are blended.
 * The beams must be in order of increasing x at every depth, which sector and linear scans are.
 */
export function scanPicture(env: Float32Array, samples: number, dt: number, c: number, beams: ReadonlyArray<{ angle: number; exitX: number }>, g: Grid): Float32Array {
  const out = new Float32Array(g.nx * g.nz).fill(-1), n = beams.length, ds = (c * dt) / 2;
  for (let j = 0; j < g.nz; j++) {
    const z = g.z0 + (j + 0.5) * g.dx, xs = beams.map((b) => b.exitX + z * Math.tan(b.angle)), k = beams.map((b) => Math.round(z / Math.cos(b.angle) / ds));
    const at = (q: number): number => ((k[q] as number) < samples ? (env[q * samples + (k[q] as number)] as number) : -1);
    let b = 0;
    for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + (i + 0.5) * g.dx;
      while (b < n - 2 && (xs[b + 1] as number) < x) b++;
      const next = Math.min(n - 1, b + 1), a = xs[b] as number, e = xs[next] as number;
      if (n === 1 ? Math.abs(x - a) > g.dx : x < a || x > e) continue;
      const v0 = at(b), v1 = at(next);
      if (v0 >= 0 && v1 >= 0) out[j * g.nx + i] = v0 + (e > a ? (x - a) / (e - a) : 0) * (v1 - v0);
    }
  }
  return out;
}

/** Beam nearest to a point of the picture. */
export function beamAt(beams: ReadonlyArray<{ angle: number; exitX: number }>, x: number, z: number): number {
  const off = beams.map((b) => Math.abs(b.exitX + z * Math.tan(b.angle) - x));
  return off.indexOf(Math.min(...off));
}
