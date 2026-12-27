import { expect, it } from 'vitest';
import { podOf, type Pod, type Try } from '../src/training/pod.ts';

const fit = (tries: Try[], raw = false): Pod => {
  const made = podOf(tries, raw);
  if (typeof made === 'string') throw new Error(made);
  return made;
};
const tries = (yes: number[], no: number[]): Try[] => [
  ...yes.map((size) => ({ size, found: true })),
  ...no.map((size) => ({ size, found: false })),
];

it('POD1: gives the published fit of the O-ring readings', () => {
  // Data: Dalal, Fowlkes, Hoadley 1989, https://doi.org/10.1080/01621459.1989.10478858. Numbers:
  // https://byuistats.github.io/Statistics-Notebook/Analyses/Logistic%20Regression/Examples/challengerLogisticReg.html
  const p = fit(
    tries([53, 57, 58, 63, 70, 70, 75], [66, 67, 67, 67, 68, 69, 70, 70, 72, 73, 75, 76, 76, 78, 79, 81]),
    true,
  );
  expect(p.b0).toBeCloseTo(15.04, 2);
  expect(p.b1).toBeCloseTo(-0.2322, 4);
  expect(p.errors[0]).toBeCloseTo(7.379, 2);
  expect(p.errors[1]).toBeCloseTo(0.1082, 3);
  expect(p.deviance).toBeCloseTo(20.32, 2);
});

/** A repeatable row of numbers between 0 and 1 (mulberry32). */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** 100 flaws from 0.5 to 8 mm, found by a known curve: half of them at 2 mm, 90 % at 4 mm. */
const drawn = (seed: number) => {
  const next = dice(seed);
  return Array.from({ length: 100 }, (_, i): Try => {
    const size = 0.5e-3 * 16 ** (i / 99);
    return { size, found: next() < 1 / (1 + (2e-3 / size) ** (Math.log(9) / Math.log(2))) };
  });
};

it('POD2: finds the curve that made the readings, and its limit is too low about once in twenty', () => {
  const all = Array.from({ length: 400 }, (_, i) => fit(drawn(i + 1)));
  const middle = (v: number[]) => v.sort((a, b) => a - b)[200] as number;
  expect(middle(all.map((p) => p.a50)) * 1e3).toBeCloseTo(2, 1);
  expect(Math.abs(middle(all.map((p) => p.a90)) * 1e3 - 4)).toBeLessThan(0.2);
  const right = all.filter((p) => p.a9095 === null || p.a9095 >= 4e-3).length / all.length;
  expect(right).toBeGreaterThan(0.9);
  expect(right).toBeLessThan(0.99);
});

it('its sizes lie on its own curves', () => {
  const p = fit(drawn(3));
  expect(p.at(p.a50).chance).toBeCloseTo(0.5, 9);
  expect(p.at(p.a90).chance).toBeCloseTo(0.9, 9);
  expect(p.a9095).not.toBeNull();
  expect(p.at(p.a9095 as number).low).toBeCloseTo(0.9, 6);
  expect(p.a9095 as number).toBeGreaterThan(p.a90);
});

it('says why there is no curve', () => {
  expect(podOf(tries([3, 4], [1, 2, 3.5]))).toBe('few');
  expect(podOf(tries([4, 5, 6], [1, 2, 3]))).toBe('apart');
  expect(podOf(tries([1, 2, 3, 5], [2.5, 4, 6, 7]))).toBe('falls');
});
