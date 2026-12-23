import { isMeasure, LIMITS, quantityOf, sizeOf, UNITS, type Field, type Problem } from '@ultrasim/core';
import { memo, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getField, recordOf, setField, useProject, type Value } from './store.ts';
import { usePrefs } from './ui.ts';
import { numberText, problemText, readNumber, unitSign } from './words.ts';

/** One press of an arrow key, in the metric unit. */
const STEP = {
  angle: 0.5,
  speed: 10,
  density: 10,
  frequency: 0.25,
  percent: 5,
  count: 1,
  loss: 0.1,
  gain: 1,
  share: 5,
  time: 0.1,
  steps: 0.1,
  pace: 5,
  rate: 100,
  temperature: 5,
  drift: 0.1,
};
/** These are small: half a millimetre would be too much. */
const FINE = /^probe\.(pitch|gap|rowPitch)$|^part\.pitch$|^flaw\.(height|width|diameter)$|^signal\.step$/;

interface Props {
  field: string;
  /** form: label beside the box. drawing: small, on a dimension line. keys: large, for a tablet. */
  look?: 'form' | 'drawing' | 'keys';
  /** Shows a message above the box, where there is no room below. */
  up?: boolean;
}

/** One number of the project: type, drag its label, or use the arrow keys. A wrong text goes back and says why. */
export const NumberField = memo(function NumberField({ field, look = 'form', up = false }: Props) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const value = useProject((s) => getField(s.project, field)) as number | null;
  // Records may have empty numbers; a part may not.
  const canBeEmpty = /^(material|probe|wedge)\.|^job\.(length|pace)$/.test(field);
  const typedHere = useProject((s) => {
    const [type, key] = field.split('.') as ['probe', string];
    return canBeEmpty && (recordOf(s.project, type)?.typed.includes(key) ?? false);
  });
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

  const text = value === null ? '' : numberText(field, value, unit, i18n.language);
  const q = quantityOf(field);
  const si = isMeasure(q) ? sizeOf(q, unit) : UNITS[q].si;
  // In a unit that is no tenfold of the metric one, the nearest round step.
  const near = ((q === 'length' ? (FINE.test(field) ? 0.05 : 0.5) : STEP[q]) * UNITS[q].si) / si;
  const step =
    q === 'length' && unit.length === 'in'
      ? 1 / 64
      : Number(near.toPrecision(/in|ft/.test(unitSign(field, unit)) ? 1 : 12));

  const apply = (next: Value) => {
    const { project, change } = useProject.getState();
    const problem: Problem | null = next === value ? null : change(setField(project, field, next));
    setError(problem && problemText(t, problem, unit));
  };
  /** Moves by whole steps and lands on round numbers of the unit on the screen. */
  const move = (from: number, steps: number) => {
    const next = Math.round(from / si / step + steps) * step * si;
    const [low] = LIMITS[field as Field];
    setDraft(null);
    apply(Number(Math.max(low < 0 ? low : 0, next).toPrecision(12)));
  };
  const finish = () => {
    if (draft === null) return;
    setDraft(null);
    // Leaving the field without typing must not round the stored value.
    if (draft === text) return;
    if (canBeEmpty && !draft.trim()) return apply(null);
    const next = readNumber(field, draft, unit);
    if (next === null) setError(t('problem.notNumber'));
    else apply(next);
  };

  const scrub = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { x: e.clientX, from: value ?? 0 };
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
  const short = look === 'drawing' ? t(`short.${field}` as 'short.weld.haz', { defaultValue: name }) : name;
  const box = {
    form: 'h-7.5 w-32 min-w-20 !shrink',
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
          className={`cursor-ew-resize touch-none text-mute select-none hover:text-ink ${look === 'keys' ? 'text-base' : look === 'drawing' ? 'text-xs whitespace-nowrap' : ''}`}
          {...scrub}
        >
          {short}
          {typedHere && <span className="ms-1 text-xs text-accent">{t('value.typed')}</span>}
        </label>
        <span
          dir="ltr"
          className={`flex shrink-0 items-center gap-1 pe-1.5 ${box} ${look === 'drawing' ? '' : `rounded border bg-field ${error ? 'border-gap' : value === null ? 'border-dashed border-mute' : 'border-line'}`} focus-within:border-accent`}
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
            placeholder={value === null ? t('value.unknown') : undefined}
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
                move(value ?? 0, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1));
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
          className={`text-gap ${look === 'drawing' ? `absolute z-10 w-56 rounded border border-gap bg-panel p-1.5 text-xs ${up ? 'bottom-full mb-1' : 'top-full mt-1'}` : 'mt-1 text-xs'}`}
        >
          {error}
        </p>
      )}
    </div>
  );
});
