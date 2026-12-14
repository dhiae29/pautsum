import { formatLength, formatNumber, parseLength, parseNumber, toUnit, type Problem } from '@ultrasim/core';
import { useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getField, setField, useProject } from './store.ts';
import { usePrefs } from './ui.ts';
import { isAngle, problemText, unitSign } from './words.ts';

interface Props {
  field: string;
  /** form: label beside the box. drawing: small, on a dimension line. keys: large, for a tablet. */
  look?: 'form' | 'drawing' | 'keys';
}

/** One number of the project: type, drag its label, or use the arrow keys. A wrong text goes back and says why. */
export function NumberField({ field, look = 'form' }: Props) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const value = useProject((s) => getField(s.project, field));
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState({ value, unit });
  const drag = useRef<{ x: number; from: number } | null>(null);

  // A new value from elsewhere (undo, a drag on the drawing, another unit) makes an old message wrong.
  if (seen.value !== value || seen.unit !== unit) {
    setSeen({ value, unit });
    setError(null);
    setDraft(null);
  }

  const angle = isAngle(field);
  const text = angle ? formatNumber(value, 2, i18n.language) : formatLength(value, unit, i18n.language);
  const step = angle ? 0.5 : unit === 'mm' ? 0.0005 : 0.0254 / 64;

  const apply = (next: number) => {
    const { project, change } = useProject.getState();
    const problem: Problem | null = next === value ? null : change(setField(project, field, next));
    setError(problem && problemText(t, problem, unit));
  };
  /** Moves by whole steps and lands on round numbers of the unit on the screen. */
  const move = (from: number, steps: number) => {
    const shown = angle ? from : toUnit(from, unit);
    const size = angle ? step : toUnit(step, unit);
    const next = Math.round(shown / size + steps) * size;
    const limited = Math.max(0, next);
    setDraft(null);
    apply(angle ? limited : (limited * (unit === 'mm' ? 1 : 25.4)) / 1000);
  };
  const finish = () => {
    if (draft === null) return;
    setDraft(null);
    // Leaving the field without typing must not round the stored value.
    if (draft === text) return;
    const next = angle ? parseNumber(draft.replace(/°\s*$/, '')) : parseLength(draft, unit);
    if (next === null) setError(t('problem.notNumber'));
    else apply(next);
  };

  const scrub = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { x: e.clientX, from: value };
      useProject.getState().beginDrag();
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (d) move(d.from, Math.round((e.clientX - d.x) / 4) * (e.shiftKey ? 10 : 1));
    },
    onLostPointerCapture: () => {
      if (!drag.current) return;
      drag.current = null;
      useProject.getState().endDrag();
    },
  };

  const name = t(`field.${field}` as 'field.weld.haz');
  const id = `${look}-${field}`;
  const short = look === 'drawing' ? t(`short.${field}` as 'short.weld.haz') : name;
  const box = {
    form: 'h-7.5 w-28',
    drawing: 'h-6.5',
    keys: 'h-12 w-36 text-lg',
  }[look];

  return (
    <div className={look === 'drawing' ? 'relative' : 'py-1'}>
      <div
        className={
          look === 'drawing'
            ? `flex items-center rounded border bg-field ps-1.5 ${error ? 'border-gap' : 'border-line'}`
            : 'flex items-center justify-between gap-2'
        }
      >
        <label
          htmlFor={id}
          title={t('hint.scrub')}
          className={`cursor-ew-resize touch-none text-mute select-none hover:text-ink ${look === 'keys' ? 'text-base' : look === 'drawing' ? 'text-xs' : ''}`}
          {...scrub}
        >
          {short}
        </label>
        <span
          dir="ltr"
          className={`flex shrink-0 items-center gap-1 pe-1.5 ${box} ${look === 'drawing' ? '' : `rounded border bg-field ${error ? 'border-gap' : 'border-line'}`} focus-within:border-accent`}
        >
          <input
            id={id}
            className={`num min-w-0 bg-transparent text-end outline-none ${look === 'drawing' ? 'w-14' : 'w-full ps-1.5'}`}
            inputMode="decimal"
            autoComplete="off"
            // The visible word on the drawing is short, so the full name is given here.
            aria-label={look === 'drawing' ? name : undefined}
            aria-invalid={error !== null}
            aria-describedby={error ? `${id}-error` : undefined}
            // Tells the undo shortcut that this box holds text that is not in the project yet.
            data-typing={(draft !== null && draft !== text) || undefined}
            value={draft ?? text}
            onFocus={(e) => {
              setDraft(text);
              e.target.select();
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                finish();
              } else if (e.key === 'Escape' && draft !== null) {
                e.stopPropagation();
                setDraft(null);
                setError(null);
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                setDraft(null);
                move(value, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1));
              }
            }}
          />
          <span className="text-mute" aria-hidden>
            {unitSign(field, unit)}
          </span>
        </span>
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className={`text-gap ${look === 'drawing' ? `absolute z-10 w-56 rounded border border-gap bg-panel p-1.5 text-xs ${field === 'weld.rootGap' ? 'bottom-full mb-1' : 'top-full mt-1'}` : 'mt-1 text-xs'}`}
        >
          {error}
        </p>
      )}
    </div>
  );
}
