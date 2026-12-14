import { expect, test } from 'vitest';
import { formatLength, parseLength, parseNumber } from '../src/index.ts';

test.each([
  ['12.5', 12.5],
  ['12,5', 12.5],
  [',5', 0.5],
  ['7.', 7],
  [' 1/2 ', 0.5],
  ['3 1/8', 3.125],
  ['-1 1/2', -1.5],
  ['− 3'.replace(' ', ''), -3],
  ['١٢٫٥', 12.5],
])('reads %s as a number', (text, value) => expect(parseNumber(text)).toBe(value));

test.each(['', 'abc', '1.2.3', '1,234.5', '1/0', '1e3', '--2', '5 mm'])('refuses %s', (text) =>
  expect(parseNumber(text)).toBeNull(),
);

test.each([
  ['20', 'mm', 0.02],
  ['1', 'inch', 0.0254],
  ['1/2"', 'mm', 0.0127],
  ['3 1/8 in', 'mm', 0.079375],
  ['20mm', 'inch', 0.02],
  ['2 cm', 'mm', 0.02],
  ['1.5 m', 'mm', 1.5],
] as const)('reads %s typed in %s', (text, unit, metres) =>
  expect(parseLength(text, unit)).toBeCloseTo(metres, 12),
);

test('a unit alone is not a length', () => expect(parseLength('mm', 'mm')).toBeNull());

test('writes without rounding noise', () => {
  expect(formatLength(0.0127, 'mm')).toBe('12.7');
  expect(formatLength(0.0127, 'inch')).toBe('0.5');
  expect(formatLength(0.0125, 'mm', 'fr')).toBe('12,5');
  expect(formatLength(0.0125, 'mm', 'ar')).toMatch(/^12[.,٫]5$/);
  expect(formatLength(-0, 'mm')).toBe('0');
});
