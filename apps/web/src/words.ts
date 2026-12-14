import {
  formatLength,
  formatNumber,
  isChoice,
  LIMITS,
  parseLength,
  parseNumber,
  quantityOf,
  UNITS,
  type Field,
  type Problem,
  type ReadResult,
  type Unit,
} from '@ultrasim/core';
import type { TFunction } from 'i18next';
import type { As } from './facts.ts';
import type { Value } from './store.ts';

const DIGITS = {
  angle: 2,
  speed: 0,
  density: 0,
  frequency: 3,
  percent: 1,
  count: 0,
  loss: 5,
  gain: 1,
  share: 0,
};

/** A worked-out number with its sign. `small`: a length with three digits, for wavelengths and pitches. */
export function factText(value: number, as: As, unit: Unit, language?: string): string {
  const n = (v: number, digits: number) => formatNumber(v, digits, language);
  if (as === 'angle') return `${n(value, 1)}°`;
  if (as === 'length' || as === 'small') {
    const more = as === 'small' ? 2 : 0;
    return unit === 'mm' ? `${n(value * 1000, 1 + more)} mm` : `${n(value / 0.0254, 3 + (more && 1))} in`;
  }
  if (as === 'speed') return `${n(value, 0)} m/s`;
  if (as === 'frequency') return `${n(value / 1e6, 2)} MHz`;
  if (as === 'time') return `${n(value * 1e6, 2)} µs`;
  if (as === 'level') return `${n(value, 1)} dB`;
  return n(value, 4);
}

export function unitSign(field: string, unit: Unit): string {
  const q = quantityOf(field);
  return q === 'length' && unit === 'inch' ? 'in' : UNITS[q].sign;
}

/** A number as it stands in its box, without the unit. */
export function numberText(field: string, value: number, unit: Unit, language?: string): string {
  const q = quantityOf(field);
  return q === 'length'
    ? formatLength(value, unit, language)
    : formatNumber(value / UNITS[q].si, DIGITS[q], language);
}

/** The typed text as an SI value. null: not a number. */
export function readNumber(field: string, text: string, unit: Unit): number | null {
  const q = quantityOf(field);
  if (q === 'length') return parseLength(text, unit);
  const { si, sign } = UNITS[q];
  const n = parseNumber(text.trim().replace(new RegExp(`${sign.replace('/', '\\/')}$`, 'i'), ''));
  // 0.6 * 0.01 is not exactly 0.006.
  return n === null ? null : Number(((q === 'count' ? Math.round(n) : n) * si).toPrecision(12));
}

/** "20 mm", "0.5 in", "30°", or the word of a choice. */
export function valueText(t: TFunction, field: string, value: Value, unit: Unit): string {
  if (value === null) return t('value.unknown');
  if (typeof value === 'string')
    return isChoice(field) ? t(`choice.${field}.${value}` as 'choice.wedge.wave.T') : value;
  const sign = unitSign(field, unit);
  return `${numberText(field, value, unit)}${sign === '°' || !sign ? '' : ' '}${sign}`;
}

/** The reason for a refused value, in words and in the unit of the screen. */
export function problemText(t: TFunction, p: Problem, unit: Unit): string {
  if (p.code === 'wrongValue') return t('problem.wrongValue', { path: p.field || '?' });
  if (p.code !== 'tooLow' && p.code !== 'tooHigh') return t(`problem.${p.code}`);
  const field = p.field as Field;
  const limit = LIMITS[field][p.code === 'tooLow' ? 0 : 1];
  return t(`problem.${p.code}`, { field: t(`field.${field}`), limit: valueText(t, field, limit, unit) });
}

export function readText(t: TFunction, r: Exclude<ReadResult, { ok: true }>, unit: Unit): string {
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
export const percent = (share: number) =>
  share === 1 || share === 0 ? `${share * 100} %` : `${(Math.floor(share * 1000) / 10).toFixed(1)} %`;
