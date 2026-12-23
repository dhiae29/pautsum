import {
  digitsOf,
  formatMeasure,
  formatNumber,
  fractionText,
  isChoice,
  isMeasure,
  LIMITS,
  parseMeasure,
  parseNumber,
  sizeOf,
  quantityOf,
  UNITS,
  type Field,
  type Problem,
  type ReadResult,
  type Measure,
  type Units,
} from '@ultrasim/core';
import type { TFunction } from 'i18next';
import type { As } from './facts.ts';
import type { Value } from './store.ts';

/** Digits after the point in a box, in the metric unit. */
const DIGITS = {
  length: 2,
  time: 3,
  angle: 2,
  speed: 0,
  density: 0,
  frequency: 3,
  percent: 1,
  count: 0,
  loss: 5,
  gain: 1,
  share: 0,
  steps: 3,
  pace: 1,
  rate: 0,
  temperature: 1,
  drift: 2,
};

/** A worked-out number with its sign. `small`: a length with three digits, for wavelengths and pitches. */
export function factText(value: number, as: As, unit: Units, language?: string): string {
  const n = (v: number, digits: number) => formatNumber(v, digits, language, unit.decimal);
  const measure = (m: Measure, digits: number) =>
    `${formatMeasure(value, m, unit, digits, language)} ${unit[m]}`;
  if (as === 'angle') return `${n(value, 1)}°`;
  if (as === 'length') return measure('length', 1);
  if (as === 'small') return measure('length', 3);
  if (as === 'speed') return measure('speed', 0);
  if (as === 'frequency') return measure('frequency', 2);
  if (as === 'time') return measure('time', 2);
  if (as === 'level') return `${n(value, 1)} dB`;
  return n(value, 4);
}

/** Puts the decimal sign of the user in a number with fixed digits. */
export const marked = (text: string, unit: Units, language?: string) =>
  text.replace('.', formatNumber(0.5, 1, language, unit.decimal).slice(1, 2));

/** A number that keeps its width while it changes, without its sign. */
export function steadyText(value: number, measure: Measure, unit: Units, digits: number, language?: string) {
  const text = (value / sizeOf(measure, unit)).toFixed(digitsOf(measure, unit, digits));
  return marked(text, unit, language);
}

export function unitSign(field: string, unit: Units): string {
  const q = quantityOf(field);
  return isMeasure(q) ? unit[q] : UNITS[q].sign;
}

/** A number as it stands in its box, without the unit. */
export function numberText(field: string, value: number, unit: Units, language?: string): string {
  const q = quantityOf(field);
  if (!isMeasure(q)) return formatNumber(value / UNITS[q].si, DIGITS[q], language, unit.decimal);
  const fraction = q === 'length' && unit.length === 'in' && unit.fractions ? fractionText(value) : null;
  return fraction ?? formatMeasure(value, q, unit, DIGITS[q], language);
}

/** "4 min", "1 h 20 min". Rounded up to whole minutes. */
export function timeText(t: TFunction, seconds: number, unit: Units, language?: string): string {
  const minutes = Math.ceil(seconds / 60 - 1e-9);
  const n = (v: number) => formatNumber(v, 0, language, unit.decimal);
  return minutes < 60
    ? t('job.minutes', { m: n(minutes) })
    : t('job.hours', { h: n(Math.floor(minutes / 60)), m: n(minutes % 60) });
}

/** The typed text as an SI value. null: not a number. */
export function readNumber(field: string, text: string, unit: Units): number | null {
  const q = quantityOf(field);
  if (isMeasure(q)) return parseMeasure(text, q, unit);
  const { si, sign } = UNITS[q];
  const n = parseNumber(text.trim().replace(new RegExp(`${sign.replace('/', '\\/')}$`, 'i'), ''));
  // 0.6 * 0.01 is not exactly 0.006.
  return n === null ? null : Number(((q === 'count' ? Math.round(n) : n) * si).toPrecision(12));
}

/** "20 mm", "0.5 in", "30°", or the word of a choice. */
export function valueText(t: TFunction, field: string, value: Value, unit: Units, language?: string): string {
  if (value === null) return t('value.unknown');
  if (typeof value === 'string')
    return isChoice(field) ? t(`choice.${field}.${value}` as 'choice.wedge.wave.T') : value;
  const sign = unitSign(field, unit);
  return `${numberText(field, value, unit, language)}${sign === '°' || !sign ? '' : ' '}${sign}`;
}

/** The reason for a refused value, in words and in the unit of the screen. */
export function problemText(t: TFunction, p: Problem, unit: Units): string {
  if (p.code === 'wrongValue') return t('problem.wrongValue', { path: p.field || '?' });
  if (p.code !== 'tooLow' && p.code !== 'tooHigh') return t(`problem.${p.code}`);
  const field = p.field as Field;
  const limit = LIMITS[field][p.code === 'tooLow' ? 0 : 1];
  return t(`problem.${p.code}`, { field: t(`field.${field}`), limit: valueText(t, field, limit, unit) });
}

export function readText(t: TFunction, r: Exclude<ReadResult, { ok: true }>, unit: Units): string {
  return r.reason === 'invalid'
    ? t('read.invalid', { problem: problemText(t, r.problem, unit) })
    : t(`read.${r.reason}`);
}

/** The colours of the theme. Each is read once for a drawing, because reading one takes time. */
export function colorsOf(element: Element) {
  const css = getComputedStyle(element);
  const known = new Map<string, string>();
  return (name: string) => {
    const color = known.get(name) ?? css.getPropertyValue(`--${name}`).trim();
    known.set(name, color);
    return color;
  };
}

/** A share as a percentage. Rounded down, so that a small gap never reads as 100 %. */
export const percent = (share: number, unit: Units, language?: string) =>
  share === 1 || share === 0
    ? `${share * 100} %`
    : `${marked((Math.floor(share * 1000) / 10).toFixed(1), unit, language)} %`;
