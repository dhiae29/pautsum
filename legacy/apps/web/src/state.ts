// UI-edge state: units and theme. The core stays SI; conversion happens only here.
import { signal } from '@preact/signals';
import { num, write } from './i18n/index.ts';

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };

export type LengthUnit = 'mm' | 'inch';
export const units = signal<LengthUnit>(read('units') === 'inch' ? 'inch' : 'mm');
export const theme = signal<'dark' | 'light'>(read('theme') === 'light' ? 'light' : 'dark'); // dark default (ROADMAP.md 2)

export function setUnits(u: LengthUnit): void { units.value = u; write('units', u); }
export function setTheme(v: 'dark' | 'light'): void { theme.value = v; write('theme', v); }

const PER = { mm: 1e-3, inch: 25.4e-3 } as const;
/** Metres → display number in the current unit. */
export const toLen = (m: number): number => m / PER[units.value];
/** Display number in the current unit → metres. */
export const fromLen = (v: number): number => v * PER[units.value];
export const lenUnit = (): string => (units.value === 'mm' ? 'mm' : 'in');
export const fmtLen = (m: number): string => `${num(toLen(m), units.value === 'mm' ? 2 : 3)} ${lenUnit()}`;

/** A tick step of 1, 2 or 5 × 10^n display units giving about five ticks. */
export function niceStep(rangeM: number): number {
  const r = toLen(rangeM) / 5, p = 10 ** Math.floor(Math.log10(r)), m = r / p;
  return fromLen((m < 1.5 ? 1 : m < 3.5 ? 2 : 5) * p);
}
