import { LIMITS, type Field } from '@ultrasim/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePrefs } from './ui.ts';
import { numberText, readNumber, unitSign, valueText } from './words.ts';

/** One number that is not in the project. `field` gives its unit and limits. onChange: the reason it is refused. */
export function ValueBox(props: {
  label: string;
  field: Field;
  value: number | null;
  /** Without a visible label, in a table that has a heading. */
  bare?: boolean;
  disabled?: boolean;
  /** An empty box means: not known. */
  canBeEmpty?: boolean;
  onChange: (v: number | null) => string | null;
}) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { label, field, value, bare } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = value === null ? '' : numberText(field, value, unit, i18n.language);
  const finish = () => {
    // Leaving the box without typing must not round the value.
    if (draft === null || draft === text) return setDraft(null);
    setDraft(null);
    if (!draft.trim() && props.canBeEmpty) return setError(props.onChange(null));
    const next = readNumber(field, draft, unit);
    if (next === null) return setError(t('problem.notNumber'));
    const [low, high] = LIMITS[field];
    if (next < low)
      return setError(t('problem.tooLow', { field: label, limit: valueText(t, field, low, unit) }));
    if (next > high)
      return setError(t('problem.tooHigh', { field: label, limit: valueText(t, field, high, unit) }));
    setError(props.onChange(next));
  };
  return (
    <div className={bare ? '' : 'py-1'}>
      <label className="flex items-center justify-between gap-2">
        {!bare && <span className="text-mute">{label}</span>}
        <span
          dir="ltr"
          className={`flex h-7.5 shrink-0 items-center gap-1 rounded border bg-field pe-1.5 focus-within:border-accent pointer-coarse:h-11 ${bare ? 'w-26' : 'w-34'} ${error ? 'border-gap' : 'border-line'}`}
        >
          <input
            className="num w-full min-w-0 bg-transparent ps-1.5 text-end outline-none disabled:opacity-70"
            inputMode="decimal"
            autoComplete="off"
            aria-label={label}
            aria-invalid={error !== null}
            disabled={props.disabled}
            placeholder={value === null ? t('value.unknown') : undefined}
            value={draft ?? text}
            onFocus={(e) => {
              setDraft(text);
              e.target.select();
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.key === 'Enter') finish();
              if (e.key === 'Escape' && draft !== null && draft !== text) {
                e.stopPropagation();
                setDraft(null);
              }
            }}
          />
          <span className="text-mute" aria-hidden>
            {unitSign(field, unit)}
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-1 text-xs text-gap">
          {error}
        </p>
      )}
    </div>
  );
}
