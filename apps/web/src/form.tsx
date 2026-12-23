import { CHOICES, isChoice } from '@ultrasim/core';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumberField } from './NumberField.tsx';
import { fieldsOf, getField, setField, useProject, type Section } from './store.ts';

export const button =
  'min-h-8 rounded border border-line bg-panel px-3 hover:border-accent disabled:opacity-45 disabled:hover:border-line pointer-coarse:min-h-11';

export function Choice(props: {
  id: string;
  label: string;
  value: string;
  options: [value: string, text: string][];
  /** For long names. */
  wide?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <label htmlFor={props.id} className="text-mute">
        {props.label}
      </label>
      <select
        id={props.id}
        className={`h-7.5 min-w-0 rounded border border-line bg-field px-1 pointer-coarse:h-12 pointer-coarse:text-base ${props.wide ? 'w-72' : 'w-40'}`}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        {props.options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

/** One value of the project: a number to type, or a list to choose from. */
export const ValueField = memo(function ValueField({ field, big }: { field: string; big: boolean }) {
  const { t } = useTranslation();
  const value = useProject((s) => getField(s.project, field));
  const weld = useProject((s) => s.project.weld) as { buttering?: number; repairDepth?: number } | null;
  if (!isChoice(field)) return <NumberField field={field} look={big ? 'keys' : 'form'} />;
  return (
    <Choice
      id={`form-${field}`}
      label={t(`field.${field}`)}
      value={String(value)}
      options={CHOICES[field]
        // A face that is not there is offered only while the flaw lies on it.
        .filter(
          (v) =>
            field !== 'flaw.side' ||
            v === value ||
            (!(/^butter/.test(v) && !weld?.buttering) && !(/^repair/.test(v) && !weld?.repairDepth)),
        )
        .map((v) => [v, t(`choice.${field}.${v}` as 'choice.wedge.wave.T')])}
      onChange={(v) => {
        const { project, change } = useProject.getState();
        change(setField(project, field, v));
      }}
    />
  );
});

export function Fields({ section, big }: { section: Section; big: boolean }) {
  const project = useProject((s) => s.project);
  return (
    <div className={big ? 'grid gap-x-10 md:grid-cols-2' : ''}>
      {fieldsOf(project, section).map((f) => (
        <ValueField key={f} field={f} big={big} />
      ))}
    </div>
  );
}

/** A name. It is kept when the box is left, and an empty one goes back to the old one. */
export function TextField(props: {
  id: string;
  label: string;
  value: string;
  most: number;
  canBeEmpty?: boolean;
  onChange: (v: string) => void;
}) {
  const { id, value } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const finish = () => {
    const next = draft?.trim();
    setDraft(null);
    if (next !== undefined && (next || props.canBeEmpty) && next !== value) props.onChange(next);
  };
  return (
    <div className="py-1">
      <label htmlFor={id} className="mb-1 block text-mute">
        {props.label}
      </label>
      <input
        id={id}
        dir="auto"
        maxLength={props.most}
        className="h-7.5 w-full rounded border border-line bg-field px-1.5 pointer-coarse:h-12 pointer-coarse:text-base"
        data-typing={(draft !== null && draft !== value) || undefined}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish();
          if (e.key === 'Escape') setDraft(null);
        }}
      />
    </div>
  );
}
