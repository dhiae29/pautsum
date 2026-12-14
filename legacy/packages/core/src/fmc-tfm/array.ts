// A complete array set-up (probe, wedge, part, reflectors) and the two things done with it: a phased-array scan and a TFM image.
// x = 0 is the middle of the array, positive in the direction the wedge points. Depth is unfolded: the second leg continues
// below the back wall, as S-scan displays show it.
import { refract, interfaceCrossing } from '../refraction/index.ts';
import { refractedLaw, type BeamLaw } from '../focal-laws/index.ts';
import { elementPositions } from '../probe/index.ts';
import type { Scatterer } from '../geometry/flaws.ts';
import type { ArrayWedge } from './rays.ts';
import { generateFMC, pairCount, synthesizeBeam, tfm, type FMC, type Grid } from './index.ts';

export interface ArraySetup {
  elements: number;
  pitch: number;
  /** Element width (m). */
  width: number;
  frequency: number;
  bandwidth: number;
  /** null = contact array, longitudinal waves. A water path is a "wedge" of water. */
  wedge: { c: number; density: number | null; angle: number; firstHeight: number; mode: 'L' | 'S' } | null;
  part: { cL: number; cS: number; density: number | null };
  thickness: number;
  legs: number;
  attenuationDbPerM: number;
  scatterers: Scatterer[];
}

export interface ArrayLayout {
  xs: Float64Array;
  /** Element heights above the surface (0 in contact). */
  hs: Float64Array;
  /** Velocity under the elements and velocity of the wave mode in the part. */
  c1: number;
  c2: number;
  tilt: number;
  /** Beam angle in the part when all elements fire together; null when Snell's law allows none. */
  natural: number | null;
  wedge?: ArrayWedge;
}

export function arrayLayout(a: ArraySetup): ArrayLayout {
  const w = a.wedge, tilt = w?.angle ?? 0, c2 = w?.mode === 'S' ? a.part.cS : a.part.cL, c1 = w?.c ?? c2;
  const xs = elementPositions(a.elements, a.pitch * Math.cos(tilt), 0);
  const hs = Float64Array.from({ length: a.elements }, (_, i) => (w ? w.firstHeight + i * a.pitch * Math.sin(tilt) : 0));
  const L: ArrayLayout = { xs, hs, c1, c2, tilt, natural: refract(tilt, c1, c2) };
  return w ? { ...L, wedge: { c: w.c, angle: tilt, heights: hs, density: w.density, mode: w.mode, part: a.part } } : L;
}

/** One beam: angle in the part (rad), active elements, and focus as sound path from the exit point (0 = unfocused). */
export interface BeamSpec { angle: number; first: number; count: number; focus: number }

export const beamLaw = (L: ArrayLayout, b: BeamSpec): BeamLaw | null =>
  refractedLaw(L.xs.subarray(b.first, b.first + b.count), L.hs.subarray(b.first, b.first + b.count), b.angle, b.focus, L.c1, L.c2);

/** Focus given as a sound path, a true depth, or a vertical line at x = v (projection), turned into a sound path. 0 = unfocused. */
export type FocusMode = 'none' | 'path' | 'depth' | 'projection';
export function focusPath(mode: FocusMode, v: number, angle: number, exitX: number): number {
  const F = mode === 'path' ? v : mode === 'depth' ? v / Math.cos(angle) : mode === 'projection' ? (v - exitX) / Math.sin(angle) : 0;
  return F > 0 && F < 10 ? F : 0; // a beam that never meets the line (or only metres away) stays unfocused
}

const sampleTime = (f: number): number => 1 / (6 * f);
/** Memory of the full matrix (bytes): stored pairs × samples × two 4-byte numbers. */
export const fmcBytes = (a: ArraySetup, band: number, tMax: number): number => pairCount(a.elements, band) * Math.ceil(tMax / sampleTime(a.frequency)) * 8;

/** Recording time needed so that every delayed sample of the scan exists. */
export function scanTime(a: ArraySetup, beams: BeamSpec[], range: number): number {
  const L = arrayLayout(a);
  let m = 0;
  for (const b of beams) m = Math.min(m, ...(beamLaw(L, b)?.law ?? []));
  return (2 * range) / L.c2 - 2 * m + 2 * sampleTime(a.frequency);
}

const fmcOf = (a: ArraySetup, L: ArrayLayout, band: number, tMax: number): FMC => generateFMC({
  xs: L.xs, pitch: a.pitch, width: a.width, band, tMax, c: L.c2, frequency: a.frequency, bandwidth: a.bandwidth, thickness: a.thickness,
  attenuationDbPerM: a.attenuationDbPerM, scatterers: a.scatterers, legs: a.legs, ...(L.wedge ? { wedge: L.wedge } : {}),
});

/** Echo level that reads 1 at 0 dB gain: the coherent sum of 32 elements. More elements give a louder echo, as on an instrument. */
const REFERENCE = 32 * 32;

export interface PautScan { env: Float32Array; samples: number; dt: number }

/** Echo envelopes, one row per beam. Sample k of a row is at sound path k·dt·c/2 from the exit point. */
export function pautScan(a: ArraySetup, beams: BeamSpec[], range: number): PautScan {
  const L = arrayLayout(a), F = fmcOf(a, L, Math.max(...beams.map((b) => b.count)), scanTime(a, beams, range));
  const samples = Math.ceil((2 * range) / L.c2 / F.dt), env = new Float32Array(samples * beams.length);
  beams.forEach((b, r) => {
    const l = beamLaw(L, b);
    if (l) env.set(synthesizeBeam(F, Array.from({ length: b.count }, (_, i) => b.first + i), l.law, samples).env.map((v) => v / REFERENCE), r * samples);
  });
  return { env, samples, dt: F.dt };
}

/** Recording time needed for an image: the slowest element-to-corner time, out and back (time only grows with distance). */
export function imageTime(a: ArraySetup, g: Grid): number {
  const L = arrayLayout(a), z = g.z0 + g.nz * g.dx;
  let m = 0;
  for (const i of [0, a.elements - 1]) for (const x of [g.x0, g.x0 + g.nx * g.dx]) {
    const dx = x - (L.xs[i] as number), h = L.hs[i] as number, u = h > 0 ? interfaceCrossing(dx, h, z, L.c1, L.c2) : 0;
    m = Math.max(m, Math.hypot(u, h) / L.c1 + Math.hypot(dx - u, z) / L.c2);
  }
  return 2 * m + 4 * sampleTime(a.frequency);
}

/** Full matrix capture and total focusing in one go. */
export function tfmScan(a: ArraySetup, g: Grid): Float32Array {
  const L = arrayLayout(a);
  return tfm(fmcOf(a, L, a.elements, imageTime(a, g)), L.xs, L.c2, g, 'linear', L.wedge);
}

export interface SpotSize { x: number; z: number; value: number; /** −6 dB extents along and down (m); NaN when the edge is outside the image. */ width: number; height: number }

/** Brightest pixel within r of (x, z) and its −6 dB size, measured through the peak along both image axes. Null outside the image. */
export function spotSize(img: Float32Array, g: Grid, x: number, z: number, r: number): SpotSize | null {
  let bi = -1, bj = -1, m = 0;
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
    const v = img[j * g.nx + i] as number;
    if (v > m && Math.hypot(g.x0 + (i + 0.5) * g.dx - x, g.z0 + (j + 0.5) * g.dx - z) <= r) { m = v; bi = i; bj = j; }
  }
  if (bi < 0) return null;
  const edge = (di: number, dj: number): number => {
    let prev = m;
    for (let n = 1; ; n++) {
      const i = bi + n * di, j = bj + n * dj;
      if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return NaN;
      const v = img[j * g.nx + i] as number;
      if (v <= m / 2) return (n - 1 + (prev - m / 2) / (prev - v)) * g.dx;
      prev = v;
    }
  };
  return { x: g.x0 + (bi + 0.5) * g.dx, z: g.z0 + (bj + 0.5) * g.dx, value: m, width: edge(-1, 0) + edge(1, 0), height: edge(0, -1) + edge(0, 1) };
}
