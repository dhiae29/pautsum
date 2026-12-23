import { expect, test } from 'vitest';
import {
  formatMeasure,
  formatNumber,
  fractionText,
  MEASURES,
  METRIC,
  parseMeasure,
  parseNumber,
  readUnits,
  SCALES,
  sizeOf,
  US,
  type Units,
} from '../src/index.ts';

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
  ['20', METRIC, 0.02],
  ['1', US, 0.0254],
  ['1/2"', METRIC, 0.0127],
  ['3 1/8 in', METRIC, 0.079375],
  ['1 inch', METRIC, 0.0254],
  ['20mm', US, 0.02],
  ['2 cm', METRIC, 0.02],
  ['1.5 m', METRIC, 1.5],
  ['2 ft', METRIC, 0.6096],
] as const)('reads %s as a length', (text, units, metres) =>
  expect(parseMeasure(text, 'length', units)).toBeCloseTo(metres, 12),
);

// Conversions by hand from the exact inch and pound.
test.each([
  ['5920', 'speed', 5920],
  ['5.92 km/s', 'speed', 5920],
  ['5.92 mm/us', 'speed', 5920],
  ['0.2 in/µs', 'speed', 5080],
  ['12 us', 'time', 12e-6],
  ['250 ns', 'time', 250e-9],
  ['5', 'frequency', 5e6],
  ['500 khz', 'frequency', 5e5],
  ['20 Hz', 'frequency', 20],
  ['7.85 g/cm3', 'density', 7850],
  ['0.2836 lb/in3', 'density', 7850.02],
  ['0.01 dB/mm', 'loss', 10],
  ['1 dB/in', 'loss', 39.3701],
] as const)('reads %s as a %s', (text, measure, si) => {
  const read = parseMeasure(text, measure, METRIC) as number;
  expect(read / si).toBeCloseTo(1, 5);
});

test('a unit alone, or a unit of something else, is refused', () => {
  expect(parseMeasure('mm', 'length', METRIC)).toBeNull();
  expect(parseMeasure('5 MHz', 'length', METRIC)).toBeNull();
  expect(parseMeasure('5 mm', 'speed', METRIC)).toBeNull();
});

test('every unit there and back gives the same number', () => {
  for (const m of MEASURES)
    for (const sign of Object.keys(SCALES[m])) {
      const units = { ...METRIC, [m]: sign } as Units;
      for (const n of [0.0123, 1, 3.7, 12.7, 5920]) {
        const si = Number((n * sizeOf(m, METRIC)).toPrecision(12));
        const typed = `${(si / sizeOf(m, units)).toFixed(20)} ${sign}`;
        // The text names its unit, so the unit of the screen must not matter.
        for (const screen of [units, METRIC, US])
          expect((parseMeasure(typed, m, screen) as number) / si, `${n} ${sign}`).toBeCloseTo(1, 9);
      }
    }
});

test('what is shown is as fine in every unit as in the metric one', () => {
  for (const m of MEASURES)
    for (const sign of Object.keys(SCALES[m])) {
      const units = { ...METRIC, [m]: sign } as Units;
      const si = 12.34 * sizeOf(m, METRIC);
      const back = parseMeasure(formatMeasure(si, m, units, 2), m, units) as number;
      expect(Math.abs(back - si), sign).toBeLessThanOrEqual(0.0051 * sizeOf(m, METRIC));
    }
});

test('writes without rounding noise', () => {
  const length = (v: number, units: Units, language?: string) =>
    formatMeasure(v, 'length', units, 2, language);
  expect(length(0.0127, METRIC)).toBe('12.7');
  expect(length(0.0127, US)).toBe('0.5');
  expect(length(0.0125, METRIC, 'fr')).toBe('12,5');
  expect(length(0.0125, METRIC, 'ar')).toMatch(/^12[.,٫]5$/);
  expect(length(-0, METRIC)).toBe('0');
});

test('the decimal sign of the user wins over the language', () => {
  expect(formatNumber(12.5, 1, 'en', 'comma')).toBe('12,5');
  expect(formatNumber(12.5, 1, 'fr', 'point')).toBe('12.5');
  expect(formatNumber(1250, 0, 'en', 'comma')).toBe('1250');
});

test.each([
  [0.0127, '1/2'],
  [0.079375, '3 1/8'],
  [-0.0381, '-1 1/2'],
  [0.0254 / 64, '1/64'],
  [0.0254, null],
  [0, null],
  [0.01013, null],
])('%s m as a fraction: %s', (metres, text) => expect(fractionText(metres)).toBe(text));

test('saved units that are broken or from elsewhere become metric', () => {
  expect(readUnits(null)).toEqual(METRIC);
  expect(readUnits({ length: 'ft', speed: 'toString', decimal: 'comma', fractions: 'yes' })).toEqual({
    ...METRIC,
    length: 'ft',
    decimal: 'comma',
  });
  expect(readUnits(US)).toEqual(US);
});

test('scan speed and PRF, by hand', () => {
  expect(parseMeasure('6 m/min', 'pace', METRIC)).toBeCloseTo(0.1, 12);
  expect(parseMeasure('2', 'pace', US)).toBeCloseTo(0.0508, 12);
  expect(parseMeasure('10 ft/min', 'pace', METRIC)).toBeCloseTo(0.0508, 12);
  expect(parseMeasure('2.5 kHz', 'rate', METRIC)).toBe(2500);
});
