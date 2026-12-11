import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { t, num } from './i18n/index.ts';
import { toLen, fromLen, lenUnit } from './state.ts';

let uid = 0;
const useId = (): string => useState(() => `f${++uid}`)[0];

/** Number field with unit, limits and keyboard step. `value` is in display units. */
export function NumberField(p: { label: string; value: number; unit: string; min: number; max: number; step: number; onChange: (v: number) => void; testId?: string }) {
  const id = useId();
  return (
    <label class="field" for={id}>
      <span>{p.label}</span>
      <span class="input-unit">
        <input id={id} type="number" inputMode="decimal" value={+p.value.toFixed(4)} min={p.min} max={p.max} step={p.step} data-testid={p.testId}
          onInput={(e) => { const v = parseFloat((e.target as HTMLInputElement).value); if (Number.isFinite(v)) p.onChange(Math.min(p.max, Math.max(p.min, v))); }} />
        <span class="unit">{p.unit}</span>
      </span>
      <small>{num(p.min, 0)} to {num(p.max, 0)} {p.unit}</small>
    </label>
  );
}

/** Length field: stores metres, shows mm or inch. */
export function LengthField(p: { label: string; metres: number; minM: number; maxM: number; onChange: (m: number) => void; testId?: string }) {
  const inch = lenUnit() === 'in';
  return <NumberField label={p.label} value={toLen(p.metres)} unit={lenUnit()} min={+toLen(p.minM).toFixed(3)} max={+toLen(p.maxM).toFixed(3)} step={inch ? 0.01 : 0.5} onChange={(v) => p.onChange(fromLen(v))} testId={p.testId} />;
}

export function Readout(p: { label: string; value: string; testId?: string }) {
  return <div class="readout"><span>{p.label}</span><b data-testid={p.testId}>{p.value}</b></div>;
}

export function Panel(p: { title: string; children: ComponentChildren }) {
  return <section class="panel"><h2>{p.title}</h2>{p.children}</section>;
}

export function Limits(p: { text: string }) {
  return <details class="limits"><summary>{t('ws.limits')}</summary><p>{p.text}</p></details>;
}

export function LegacyLink() {
  return <a class="legacy" href="./legacy/index.html">{t('ws.legacy')}</a>;
}
