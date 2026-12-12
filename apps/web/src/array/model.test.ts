import { describe, expect, it } from 'vitest';
import { pautScan, tfmScan, spotSize, readGate, gratingLobes, mm, deg, toDeg } from '@ultrasim/core';
import { ARRAY_LIBRARY, ARRAY_PRESETS, DEFAULT_ARRAY, applyArrayProbe, autoGain, beamAt, deriveArray, scanPicture, type ArrayState } from './model.ts';

const preset = (id: string): ArrayState => ({ ...DEFAULT_ARRAY, ...ARRAY_PRESETS.find((p) => p.id === id)?.state });
/** Strongest echo per beam inside the gate, as the page reads it. */
const strongest = (s: ArrayState): { angle: number; s: number; depth: number; surface: number; leg: number; exit: number; first: number } => {
  const d = deriveArray(s), r = pautScan(d.setup, d.beams, d.range);
  let best = { angle: 0, s: 0, depth: 0, surface: 0, leg: 0, exit: 0, first: 0 }, m = -1;
  d.beams.forEach((b, i) => {
    const q = readGate(r.env.subarray(i * r.samples, (i + 1) * r.samples), r.dt, d.layout.c2, { ...s.gate, threshold: 0 }, b.angle, s.thickness, 'peak');
    if (q && q.amplitude > m) { m = q.amplitude; best = { angle: toDeg(b.angle), s: q.s, depth: q.depth, surface: b.exitX + q.surface, leg: q.leg, exit: b.exitX, first: b.first }; }
  });
  return best;
};

describe('array page model', () => {
  it('examples give a scan, a beam map and a TFM image; only the coarse array warns about grating lobes', () => {
    for (const p of ARRAY_PRESETS) {
      const d = deriveArray(preset(p.id));
      expect(d.scan && d.field && d.tfm, p.id).toBeTruthy();
      expect(d.warnings.concat(d.pautWarnings, d.tfmWarnings), p.id).toEqual(p.id === 'grating' ? ['arr.warn.grating'] : []);
    }
  });
  it('sector scan finds the Ø2 mm hole at its near edge: 1 mm before the centre on the beam through it', () => {
    const s = { ...preset('sector'), flaws: DEFAULT_ARRAY.flaws.slice(0, 1) }, r = strongest(s);
    // centre (28, 15) mm: the beam through it leaves at exit x and covers hypot(28 − x, 15) mm
    const L = Math.hypot(28 - r.exit / mm, 15);
    expect(r.angle).toBeCloseTo(toDeg(Math.atan2(28 - r.exit / mm, 15)), -0.5);
    expect(Math.abs(r.s / mm - (L - 1))).toBeLessThan(0.3);
  });
  it('second leg: a hole 5 mm deep in a 15 mm plate is read on leg 2 at its own depth', () => {
    const r = strongest(preset('leg2'));
    expect(r.leg).toBe(2);
    expect(Math.abs(r.depth / mm - 5)).toBeLessThan(1.2); // within the hole radius plus one 1° beam step
    expect(Math.abs(r.surface / mm - 38)).toBeLessThan(1.2);
  });
  it('linear 0° scan: the hole at 20 mm reads 19 mm, under the middle of the array', () => {
    const p = preset('linear'), r = strongest({ ...p, flaws: p.flaws.slice(1, 2) });
    expect(r.depth / mm).toBeCloseTo(19, 1);
    expect(Math.abs(r.exit / mm)).toBeLessThan(0.31); // half a pitch
  });
  it('TFM finds the default hole at its upper edge within a pixel or two', () => {
    const d = deriveArray(DEFAULT_ARRAY), q = spotSize(tfmScan(d.setup, d.tfmGrid), d.tfmGrid, 28 * mm, 15 * mm, 3 * mm);
    expect(Math.hypot((q?.x ?? 0) / mm - 28, (q?.z ?? 0) / mm - 15)).toBeLessThan(1.5);
    expect(q?.height).toBeLessThan(2 * mm);
  });
  it('warns about shear angles below the first critical angle (33.2° in steel), impossible work and coarse pixels', () => {
    expect(deriveArray({ ...DEFAULT_ARRAY, angleMin: 30 * deg }).pautWarnings).toContain('arr.warn.mixed');
    const big = deriveArray({ ...DEFAULT_ARRAY, elements: 128, pixel: 0.1 * mm, legs: 2, thickness: 100 * mm });
    expect(big.tfmWarnings).toContain('arr.warn.tooMuch');
    expect(big.tfm).toBeNull();
    expect(deriveArray({ ...DEFAULT_ARRAY, pixel: 0.5 * mm }).tfmWarnings).toContain('tfm.warn.pixel'); // λ/2 = 0.323 mm
  });
  it('a focus beyond the near field warns; element width never exceeds the pitch; flaws stay in the wall', () => {
    expect(deriveArray({ ...DEFAULT_ARRAY, focusMode: 'path', focus: 500 * mm }).pautWarnings).toContain('arr.warn.focusFar');
    expect(deriveArray({ ...DEFAULT_ARRAY, pitch: 0.3 * mm }).setup.width).toBeCloseTo(0.3 * mm, 12);
    expect(deriveArray({ ...DEFAULT_ARRAY, thickness: 10 * mm }).flaws[0]?.z).toBeCloseTo(9.5 * mm, 12);
  });
  it('a water path at 0° steers like an immersion probe', () => {
    const d = deriveArray({ ...DEFAULT_ARRAY, wedgeMaterialId: 'water', wedgeAngle: 0, firstHeight: 20 * mm, waveMode: 'L', angleMin: -20 * deg, angleMax: 20 * deg });
    expect(d.layout.natural).toBe(0);
    expect(d.beams).toHaveLength(41);
    expect(d.scan && d.tfm).toBeTruthy();
  });
  it('library probe: datasheet values applied, missing ones left alone', () => {
    const r = ARRAY_LIBRARY[0]!, a = { ...DEFAULT_ARRAY, ...applyArrayProbe(r) };
    expect(a.elements).toBe(r.elements);
    expect(a.width).toBe(r.element_width_mm === null ? DEFAULT_ARRAY.width : r.element_width_mm * mm);
  });
  it('scan picture puts a sample where its beam is, and nothing outside the fan', () => {
    // two beams, 0° and 45°, leaving at x = 0; ds = 1 mm; echo at 20 mm on the first only
    const env = new Float32Array(80); env[20] = 1;
    const g = { x0: -10.5 * mm, z0: -0.5 * mm, dx: 1 * mm, nx: 40, nz: 35 };
    const p = scanPicture(env, 40, 2e-6, 1000, [{ angle: 0, exitX: 0 }, { angle: 45 * deg, exitX: 0 }], g);
    expect(p[20 * 40 + 10]).toBeCloseTo(1, 6);
    expect(p[20 * 40 + 9]).toBe(-1);
    expect(p[20 * 40 + 20]).toBeCloseTo(0.5, 6);
    expect(beamAt([{ angle: 0, exitX: 0 }, { angle: 45 * deg, exitX: 0 }], 15 * mm, 20 * mm)).toBe(1);
    expect(autoGain(new Float32Array([0.08, 0.02]))).toBe(20);
  });
  it('grating lobes of the coarse example: 1.5 mm pitch, λ 1.18 mm, 0° gives ±51.9°', () => {
    expect(gratingLobes(0, { pitch: 1.5 * mm, width: 1.35 * mm, frequency: 5e6, c1: 5900, c2: 5900, tilt: 0 }).map((l) => Math.round(toDeg(l.angle) * 10) / 10)).toEqual([-51.9, 51.9]);
  });
});
