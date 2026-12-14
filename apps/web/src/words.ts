import {
  formatLength,
  formatNumber,
  LIMITS,
  type Field,
  type Problem,
  type ReadResult,
  type Unit,
} from '@ultrasim/core';
import type { TFunction } from 'i18next';

export const isAngle = (field: string) => field === 'weld.bevel';

export const unitSign = (field: string, unit: Unit) => (isAngle(field) ? '°' : unit === 'mm' ? 'mm' : 'in');

/** "20 mm", "0.5 in" or "30°". */
export const valueText = (field: string, value: number, unit: Unit) =>
  isAngle(field) ? `${formatNumber(value, 2)}°` : `${formatLength(value, unit)} ${unitSign(field, unit)}`;

/** The reason for a refused value, in words and in the unit of the screen. */
export function problemText(t: TFunction, p: Problem, unit: Unit): string {
  if (p.code === 'wrongValue') return t('problem.wrongValue', { path: p.field || '?' });
  if (p.code !== 'tooLow' && p.code !== 'tooHigh') return t(`problem.${p.code}`);
  const field = p.field as Field;
  const limit = LIMITS[field][p.code === 'tooLow' ? 0 : 1];
  return t(`problem.${p.code}`, { field: t(`field.${field}`), limit: valueText(field, limit, unit) });
}

export function readText(t: TFunction, r: Exclude<ReadResult, { ok: true }>, unit: Unit): string {
  return r.reason === 'invalid'
    ? t('read.invalid', { problem: problemText(t, r.problem, unit) })
    : t(`read.${r.reason}`);
}
