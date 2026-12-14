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
import type { Value } from './store.ts';

const DIGITS = { angle: 2, speed: 0, density: 0, frequency: 3, percent: 1, count: 0, loss: 5 };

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
