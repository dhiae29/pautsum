import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { PART_MATERIALS } from '@ultrasim/core';
import { t, num } from './i18n/index.ts';
import { toLen, fromLen, lenUnit } from './state.ts';

let uid = 0;
const useId = (): string => useState(() => `f${++uid}`)[0];

const short = (v: number): string => num(v, (String(+v.toFixed(3)).split('.')[1] ?? '').length);

/**
 * Number field with unit, limits and keyboard step. `value` is in display units. While typing, only values inside the
 * limits are applied (so "2" on the way to "25" does nothing); leaving the field applies the nearest allowed value.
 */
export function NumberField(p: { label: string; value: number; unit: string; min: number; max: number; step: number; onChange: (v: number) => void; testId?: string }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const type = (text: string): void => { setDraft(text); const v = parseFloat(text); if (v >= p.min && v <= p.max) p.onChange(v); };
  const leave = (): void => {
    const v = parseFloat(draft ?? '');
    if (v < p.min || v > p.max) p.onChange(Math.min(p.max, Math.max(p.min, v)));
    setDraft(null);
  };
  return (
    <label class="field" for={id}>
      <span>{p.label}</span>
      <span class="input-unit">
        <input id={id} type="number" inputMode="decimal" value={draft ?? +p.value.toFixed(4)} min={p.min} max={p.max} step={p.step} data-testid={p.testId}
          onInput={(e) => type((e.target as HTMLInputElement).value)} onBlur={leave} onKeyDown={(e) => { if (e.key === 'Enter') leave(); }} />
        <span class="unit">{p.unit}</span>
      </span>
      <small>{t('field.range', { min: short(p.min), max: short(p.max), unit: p.unit })}</small>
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

/** Part material. */
export function MaterialField(p: { value: string; onChange: (id: string) => void; testId: string }) {
  return (
    <label class="field"><span>{t('probe.material')}</span>
      <select value={p.value} onChange={(e) => p.onChange((e.target as HTMLSelectElement).value)} data-testid={p.testId}>
        {PART_MATERIALS.map((m) => <option value={m.id}>{m.name}</option>)}
      </select></label>
  );
}

/** Redraws canvases when the window size changes. */
export function useResizeRedraw(): void {
  const [, again] = useState(0);
  useEffect(() => { const f = (): void => again((n) => n + 1); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
}

/** True in the one-file build (scripts/single-file.mjs): no service worker, no separate prototype page. */
export const SINGLE = 'single' in document.documentElement.dataset;

export function LegacyLink() {
  return SINGLE ? null : <> · <a class="legacy" href="./legacy/index.html">{t('ws.legacy')}</a></>;
}
