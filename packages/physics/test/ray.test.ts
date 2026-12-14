import { describe, expect, test } from 'vitest';
import {
  atInterface,
  criticalAngle,
  deadZones,
  DEG,
  depthAt,
  ECHO_SPREAD,
  gratingLobe,
  lateralTime,
  layered,
  nearFieldRect,
  nearFieldRound,
  pcsFor,
  pulseLength,
  refract,
  size,
  spread,
  tipTime,
  type Medium,
} from '../src/index.ts';

// Case numbers: docs/research/PHYSICS.md 12.1. Default inputs of section 0.
const steel: Medium = { rho: 7850, cL: 5920, cT: 3240 };
const rexolite: Medium = { rho: 1050, cL: 2337, cT: 1157 };
const water: Medium = { rho: 1000, cL: 1480, cT: 0 };
const p = (angle: number, c: number) => Math.sin(angle * DEG) / c;

test('R01 to R04: critical angles', () => {
  expect(criticalAngle(2337, 5920)).toBeCloseTo(23.251, 3);
  expect(criticalAngle(2337, 3240)).toBeCloseTo(46.162, 3);
  expect(criticalAngle(3240, 5920)).toBeCloseTo(33.182, 3);
  expect(criticalAngle(1480, 5920)).toBeCloseTo(14.478, 3);
  expect(criticalAngle(1480, 3240)).toBeCloseTo(27.18, 3);
  expect(criticalAngle(5920, 3240)).toBeNull();
  expect(refract(30, 2337, 5920)).toBeNull();
});

test('R05: wedge angles for 45, 60 and 70 degrees', () => {
  expect([45, 60, 70].map((a) => refract(a, 3240, 2337))).toEqual([
    expect.closeTo(30.666, 3),
    expect.closeTo(38.657, 3),
    expect.closeTo(42.672, 3),
  ]);
});

describe('interfaces', () => {
  test('R06: water to steel, straight', () => {
    const { amplitude, energy } = atInterface(water, steel, 'L', 0);
    expect(size(amplitude.RL)).toBeCloseTo(0.93827, 5);
    expect(energy.TL).toBeCloseTo(0.11965, 5);
    expect(10 * 2 * Math.log10(energy.TL)).toBeCloseTo(-18.442, 2);
  });
  test('R07: water to steel, 10 degrees', () => {
    const { amplitude: a } = atInterface(water, steel, 'L', p(10, 1480));
    expect([a.RL, a.TL, a.TT].map(size)).toEqual([
      expect.closeTo(0.93706, 5),
      expect.closeTo(0.06126, 5),
      expect.closeTo(0.04713, 5),
    ]);
  });
  test('R08: Rexolite to steel for 60 degrees shear, with couplant and bonded', () => {
    const slip = atInterface(rexolite, steel, 'L', p(38.657, 2337));
    const held = atInterface(rexolite, steel, 'L', p(38.657, 2337), true);
    expect(size(slip.amplitude.TT)).toBeCloseTo(0.16471, 5);
    expect(size(held.amplitude.TT)).toBeCloseTo(0.15981, 5);
    expect(slip.energy.TT).toBeCloseTo(0.18004, 5);
    expect(held.energy.TT).toBeCloseTo(0.1695, 5);
  });
  test('R09 to R12: free surface', () => {
    const L = (angle: number) => atInterface(steel, null, 'L', p(angle, 5920)).amplitude;
    const T = (angle: number) => atInterface(steel, null, 'T', p(angle, 3240)).amplitude;
    expect(size(L(30).RL)).toBeCloseTo(0.68223, 5);
    expect(size(L(30).RT)).toBeCloseTo(0.93778, 5);
    expect(size(L(60).RL)).toBeCloseTo(0.16688, 5);
    expect(size(L(60).RT)).toBeCloseTo(1.00431, 5);
    expect(size(T(25).RT)).toBeCloseTo(0.29454, 5);
    expect(size(T(25).RL)).toBeCloseTo(0.84435, 5);
    expect(size(T(45).RT)).toBeCloseTo(1, 9);
    expect(atInterface(steel, null, 'T', p(45, 3240)).energy.RL).toBeLessThan(1e-9);
  });
  test('R13: no energy is lost, 0 to 89 degrees', () => {
    for (let a = 0; a < 90; a++)
      for (const [from, to, w, held] of [
        [steel, null, 'L'],
        [steel, null, 'T'],
        [water, steel, 'L'],
        [steel, water, 'T'],
        [rexolite, steel, 'L'],
        [rexolite, steel, 'L', true],
        [steel, rexolite, 'T', true],
      ] as const) {
        const { energy } = atInterface(from, to, w, p(a, w === 'L' ? from.cL : from.cT), held);
        expect(energy.RL + energy.RT + energy.TL + energy.TT, `${a} ${w}`).toBeCloseTo(1, 9);
      }
  });
});

// Set-up of the open tool arim, tests/test_model.py: water 10 mm, aluminium wall 30 mm, speeds 1480, 6320, 3130.
test.each([
  [0, [9.92131, 13.14653, 13.08587, 14.69848, 17.9237, 19.53631]],
  [50, [15.11698, 23.28624, 16.77604, 18.75502, 23.05525, 26.75212]],
])('R18 and R19: six ray times of arim, point at %d mm', (x, expected) => {
  const [L, T] = [6320, 3130];
  const at = (...legs: [number, number][]) =>
    layered([[10e-3, 1480], ...legs.map(([h, c]) => [h / 1e3, c] as const)], x / 1e3).time * 1e6;
  const found = [
    at([20, L]),
    at([20, T]),
    at([30, L], [10, L]),
    at([30, L], [10, T]),
    at([30, T], [10, L]),
    at([30, T], [10, T]),
  ];
  found.forEach((t, i) => expect(Math.abs(t / (expected[i] as number) - 1), `${i}`).toBeLessThan(5e-5));
});

test('R20 to R22: TOFD, 25 mm, 60 degrees, crossing at two thirds', () => {
  const pair = { pcs: pcsFor((25e-3 * 2) / 3, 60), c: 5920 };
  expect(pair.pcs * 1e3).toBeCloseTo(57.735, 3);
  expect(lateralTime(pair) * 1e6).toBeCloseTo(9.7525, 4);
  expect(tipTime(pair, 25e-3) * 1e6).toBeCloseTo(12.9014, 4);
  expect(tipTime(pair, 10e-3) * 1e6).toBeCloseTo(10.3211, 4);
  const off = tipTime(pair, 10e-3, 5e-3);
  expect(off * 1e6).toBeCloseTo(10.33628, 4);
  expect(depthAt(pair, off) * 1e3).toBeCloseTo(10.136, 3);
  const wall = (a: number, b: number) =>
    layered(
      [
        [25e-3, a],
        [25e-3, b],
      ],
      pair.pcs,
    ).time * 1e6;
  expect(wall(5920, 3240)).toBeCloseTo(17.3521, 4);
  expect(wall(3240, 3240)).toBeCloseTo(23.5729, 4);
});

// By hand for a pulse of 0.4 us: near sqrt((5.92 x 0.2)^2 + 5.92 x 0.4 x 28.8675) = sqrt(1.40186 + 68.3582) = 8.3522 mm.
// far: half path of the wall echo sqrt(28.8675^2 + 625) = 38.1881, less 1.184 = 37.0041; sqrt(1369.30 - 833.33) = 23.151 mm
test('dead zones of TOFD, by hand', () => {
  const z = deadZones({ pcs: 57.735e-3, c: 5920 }, 25e-3, 0.4e-6);
  expect(z.near * 1e3).toBeCloseTo(8.352, 2);
  expect(z.far * 1e3).toBeCloseTo(23.151, 2);
});

test('R24: grating lobe', () => {
  expect(gratingLobe(45, 0.648e-3, 1e-3)).toBeCloseTo(3.389, 3);
  expect(gratingLobe(45, 0.648e-3, 0.3e-3)).toBeNull();
});

// D 10 mm, 5 MHz, 5920 m/s: w = 1.184 mm; N = (100 - 1.4019) / 4.736 = 20.819 mm. Echo half angle asin(0.5145 x 0.1184) = 3.492
test('near field and spread, by hand', () => {
  expect(nearFieldRound(10e-3, 1.184e-3) * 1e3).toBeCloseTo(20.819, 3);
  expect(nearFieldRect(10e-3, 10e-3, 1.184e-3) * 1e3).toBeCloseTo((1.367 * 100) / 4.736, 6);
  expect(nearFieldRect(5e-3, 10e-3, 1.184e-3) * 1e3).toBeCloseTo((1.014 * 100) / 4.736, 6);
  expect(spread(ECHO_SPREAD.round, 1.184e-3, 10e-3)).toBeCloseTo(3.492, 3);
});

// The envelope exp(-t^2 / 2 s^2) and its spectrum, checked by summing the pulse itself.
test('pulse length from the bandwidth, against a pulse made of numbers', () => {
  const [f, b] = [5e6, 0.6];
  const s = pulseLength(f, b) / 2 / Math.sqrt(2 * Math.log(10));
  const spectrum = (df: number) => {
    let sum = 0;
    for (let t = -6 * s; t <= 6 * s; t += s / 200)
      sum += Math.exp((-t * t) / (2 * s * s)) * Math.cos(2 * Math.PI * df * t);
    return sum;
  };
  expect(spectrum((b * f) / 2) / spectrum(0)).toBeCloseTo(0.5, 4);
});
