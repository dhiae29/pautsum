import { expect, test } from 'vitest';
import { legLength, skipSpacing } from '../src/training/lessons.ts';

// Golden values by hand. Thickness 20 mm (SI: metres).
test('one leg of the beam: T / cos(angle)', () => {
  expect(legLength(0.02, 0)).toBeCloseTo(0.02, 12);
  expect(legLength(0.02, 60)).toBeCloseTo(0.04, 12);
  expect(legLength(0.02, 45)).toBeCloseTo(0.02 * Math.SQRT2, 12);
});

test('one full skip: 2 T tan(angle)', () => {
  expect(skipSpacing(0.02, 60)).toBeCloseTo(0.0692820323, 9); // 40 * sqrt(3) mm
  expect(skipSpacing(0.02, 45)).toBeCloseTo(0.04, 9);
  expect(skipSpacing(0.02, 0)).toBe(0);
});
