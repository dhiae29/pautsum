import { describe, it, expect } from 'vitest';
import {
  MATERIALS, getMaterial, velocity, impedance, normalIncidence, generateGrain, buildScatterers,
  focusPath, spotSize, pairCount, slot, firingDelays, focalLaw, elementPositions, depthFromTime, gratingLobes, mm, MHz, deg, toDeg, generateFMC, synthesizeBeam, tofdGeometry, tofdAScan, conventionalAScan,
} from '../src/index.ts';

describe('materials', () => {
  it('every record has a source and a check date, and unverified lists only real fields', () => {
    for (const m of MATERIALS) {
      expect(m.source.length).toBeGreaterThan(0);
      expect(m.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const k of m.unverified) expect(Object.keys(m)).toContain(k);
    }
  });
  it('water carries no shear wave', () => {
    expect(() => velocity(getMaterial('water'), 'S')).toThrow();
  });
  it('steel/water interface: R = (Z2 − Z1)/(Z2 + Z1), T = 2Z2/(Z1 + Z2)', () => {
    const zs = impedance(getMaterial('carbon-steel')) as number, zw = impedance(getMaterial('water')) as number;
    expect(zs).toBeCloseTo(7850 * 5900, 0);
    const { R, T } = normalIncidence(zw, zs);
    expect(R).toBeCloseTo((zs - zw) / (zs + zw), 12);
    expect(T - R).toBeCloseTo(1, 12); // pressure: T = 1 + R
  });
});

describe('grain', () => {
  it('is repeatable for a given seed and differs between seeds', () => {
    expect(generateGrain(11, 5)).toEqual(generateGrain(11, 5));
    expect(generateGrain(11, 5)).not.toEqual(generateGrain(12, 5));
  });
  it('is skipped entirely when the level is zero', () => {
    expect(buildScatterers([], { thickness: 0.04, blockLength: 0.2, grain: generateGrain(1, 50), grainLevel: 0 })).toHaveLength(0);
  });
});

describe('conventional A-scan', () => {
  it('a Ø3 mm hole on the second leg of a 60° shear beam reads 73.5 mm (75 mm to the centre, minus the radius)', () => {
    const r = conventionalAScan({
      frequency: 4 * MHz, bandwidth: 0.6, crystalD: 10 * mm, cPart: 3230, cL: 5900, cS: 3230, mode: 'S', beta: 60 * deg, wedge: null, transmission: 1,
      indexX: 0, thickness: 25 * mm, attenuationDbPerM: 0, reflectors: [{ kind: 'sdh', x: 37.5 * mm * Math.tan(60 * deg), z: 12.5 * mm, d: 3 * mm }],
      range: 125 * mm, backwall: false, legs: 2,
    });
    const strongest = r.echoes.reduce((a, b) => (b.amp > a.amp ? b : a));
    expect(strongest.leg).toBe(2);
    expect(strongest.s / mm).toBeCloseTo(73.5, 6);
  });
});

describe('focal laws', () => {
  it('firing delays start at zero', () => {
    const d = firingDelays(focalLaw(elementPositions(16, 0.6 * mm, 0.1), 0.1, 25 * deg, 0, 5900));
    expect(Math.min(...d)).toBe(0);
  });
  it('grating lobe formula: none at 0.5λ pitch, asin(λ/p) at 0° steer for 1.5 mm pitch', () => {
    const contact = { width: 0.5 * mm, frequency: 5 * MHz, c1: 5900, c2: 5900, tilt: 0 };
    expect(gratingLobes(30 * deg, { ...contact, pitch: 0.59 * mm })).toEqual([]);
    expect(gratingLobes(0, { ...contact, pitch: 1.5 * mm }).map((g) => toDeg(g.angle))).toEqual([-1, 1].map((s) => expect.closeTo(s * toDeg(Math.asin(1.18 / 1.5)), 9)));
  });
});

describe('tofd', () => {
  it('grain noise covers the whole scan, also past 100 mm', () => {
    const setup = { pcs: 0.058, xc: 0.1, thickness: 0.025, cL: 5900, cS: 3230, angle: 60 * deg, frequency: 5 * MHz };
    const base = { setup, geometry: tofdGeometry(setup), flaws: [], grain: generateGrain(7, 480), scanLength: 0.12, attenuationDbPerM: 0 };
    const at = (y: number, grainLevel: number) => tofdAScan({ ...base, y, grainLevel }).data;
    for (const y of [0.02, 0.06, 0.106, 0.115]) expect(at(y, 0.1), `y = ${y}`).not.toEqual(at(y, 0));
  });
  it('times before the lateral wave have no depth', () => {
    expect(depthFromTime(1e-6, 0.035, 5900)).toBeNaN();
  });
});

describe('beam synthesis', () => {
  it('linear and nearest interpolation agree on echo timing for an unsteered beam', () => {
    const xs = elementPositions(8, 0.6 * mm, 0.1);
    const F = generateFMC({ xs, pitch: 0.6 * mm, band: 8, tMax: 20e-6, c: 5900, frequency: 5 * MHz, thickness: 0.06, attenuationDbPerM: 0, scatterers: [{ x: 0.1, z: 0.02, a: 1, ph: -1 }] });
    const idx = [...Array(8).keys()], law = new Float64Array(8), K2 = F.K;
    const peak = (env: Float32Array): number => env.indexOf(Math.max(...env));
    expect(peak(synthesizeBeam(F, idx, law, K2, 'linear').env)).toBe(peak(synthesizeBeam(F, idx, law, K2, 'nearest').env));
  });
});

describe('array helpers', () => {
  it('focus modes give the sound path to a depth or a vertical line', () => {
    expect(focusPath('depth', 10, 60 * deg, 0)).toBe(0); // 20 m: too far to matter
    expect(focusPath('depth', 10 * mm, 60 * deg, 0) / mm).toBeCloseTo(20, 9);
    expect(focusPath('projection', 30 * mm, 30 * deg, 10 * mm) / mm).toBeCloseTo(40, 9);
    expect(focusPath('projection', 5 * mm, 30 * deg, 10 * mm)).toBe(0); // line behind the exit point
    expect(focusPath('none', 5 * mm, 0, 0)).toBe(0);
  });
  it('every stored pair has its own place, with no gaps', () => {
    for (const [n, band] of [[5, 5], [6, 3], [4, 1]] as const) {
      const F = { re: new Float32Array(), im: new Float32Array(), K: 1, dt: 1, n, band }, seen: number[] = [];
      for (let i = 0; i < n; i++) for (let j = i; j < Math.min(n, i + band); j++) { seen.push(slot(F, i, j)); expect(slot(F, j, i)).toBe(slot(F, i, j)); }
      expect(seen).toEqual(Array.from({ length: pairCount(n, band) }, (_, k) => k));
    }
  });
  it('−6 dB size of a Gaussian spot is 2σ√(2 ln 2) = 2.355 σ', () => {
    const g = { x0: 0, z0: 0, dx: 0.1, nx: 101, nz: 101 }, img = new Float32Array(101 * 101);
    for (let j = 0; j < 101; j++) for (let i = 0; i < 101; i++) img[j * 101 + i] = Math.exp(-(((i - 50) * 0.1) ** 2) / 2 - (((j - 50) * 0.1) ** 2) / 0.5);
    const p = spotSize(img, g, 5, 5, 1);
    expect(p?.width).toBeCloseTo(2.355, 2);
    expect(p?.height).toBeCloseTo(1.177, 2);
    expect(spotSize(img, g, 50, 50, 1)).toBeNull();
  });
});
