import { atTemperature, type Field, type Material, type Wedge } from '@ultrasim/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { button } from '../form.tsx';
import { useProject, withGroup } from '../store.ts';
import { ValueBox } from '../ValueBox.tsx';

/** Moves the speeds of a record to another temperature. One temperature for the whole part or wedge. */
export function Temperature({ type, record }: { type: 'material' | 'wedge'; record: Material | Wedge }) {
  const { t } = useTranslation();
  const [to, setTo] = useState<number | null>(null);
  const [needs, setNeeds] = useState<Field[]>([]);
  const apply = () => {
    if (to === null) return;
    const done = atTemperature(type, record as Material & Wedge, to);
    setNeeds(done.needs);
    if (done.needs.length) return;
    const { project, change } = useProject.getState();
    // Only the record: choosing a wedge would also set the angle of the group.
    if (type === 'material') change({ ...project, material: done.record as Material });
    else change(withGroup(project, (g) => ({ ...g, wedge: done.record as Wedge })));
  };
  return (
    <details className="mt-2 rounded border border-line p-2">
      <summary className="cursor-pointer">{t('temperature.title')}</summary>
      <p className="mt-1 text-xs text-mute">{t(`temperature.${type}`)}</p>
      <ValueBox
        label={t('temperature.to')}
        field={`${type}.temperature`}
        value={to}
        canBeEmpty
        onChange={(v) => {
          setTo(v);
          return null;
        }}
      />
      <button className={button} disabled={to === null} onClick={apply}>
        {t('temperature.apply')}
      </button>
      {needs.length > 0 && (
        <p role="alert" className="mt-1 text-xs text-gap">
          {t('library.missing', { names: needs.map((f) => t(`field.${f}`)).join(', ') })}
        </p>
      )}
    </details>
  );
}
