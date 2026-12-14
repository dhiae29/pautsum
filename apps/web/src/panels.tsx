import { checkProject, type Field } from '@ultrasim/core';
import { useTranslation } from 'react-i18next';
import { NumberField } from './NumberField.tsx';
import { useProject, type Section } from './store.ts';
import { useUi } from './ui.ts';

export const FIELDS: Record<Section, Field[]> = {
  part: ['part.thickness', 'part.width'],
  weld: ['weld.bevel', 'weld.rootGap', 'weld.rootFace', 'weld.capHeight', 'weld.rootHeight', 'weld.haz'],
};

const select = (selected: Section) => {
  useUi.setState({ selected, checks: false });
  useUi.getState().dock?.getPanel('properties')?.api.setActive();
};

export function StepsPanel() {
  const { t } = useTranslation();
  const selected = useUi((s) => s.selected);
  const kind = { part: useProject((s) => s.project.part.kind), weld: useProject((s) => s.project.weld.kind) };
  const row = 'flex w-full items-baseline justify-between gap-2 rounded px-2 py-1.5 text-start';
  return (
    <nav aria-label={t('step.title')} className="h-full overflow-auto p-2">
      <ol>
        {(
          [
            ['component', 'part'],
            ['weld', 'weld'],
          ] as const
        ).map(([step, section]) => (
          <li key={step}>
            <button
              aria-current={selected === section ? 'step' : undefined}
              className={`${row} ${selected === section ? 'bg-accent font-medium text-accent-ink' : 'hover:bg-bg'}`}
              onClick={() => select(section)}
            >
              <span>{t(`step.${step}`)}</span>
              <span className={`text-xs ${selected === section ? '' : 'text-mute'}`}>
                {t(`part.${kind[section]}`)}
              </span>
            </button>
          </li>
        ))}
        {(['material', 'probe', 'groups', 'coverage', 'flaws', 'report'] as const).map((step) => (
          <li key={step} className={`${row} text-mute`}>
            <span>{t(`step.${step}`)}</span>
            <span className="text-xs">{t('step.later')}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PropertiesPanel({ big = false }: { big?: boolean }) {
  const { t } = useTranslation();
  const selected = useUi((s) => s.selected);
  return (
    <section className="h-full overflow-auto p-3">
      <h2 className="mb-2 text-base font-semibold">
        {t(selected === 'part' ? 'step.component' : 'step.weld')}
      </h2>
      <div className={big ? 'grid gap-x-10 md:grid-cols-2' : ''}>
        {FIELDS[selected].map((f) => (
          <NumberField key={f} field={f} look={big ? 'keys' : 'form'} />
        ))}
      </div>
    </section>
  );
}

export function ChecksPanel() {
  const { t } = useTranslation();
  const found = checkProject(useProject((s) => s.project));
  return (
    <section aria-live="polite" className="h-full overflow-auto p-3">
      {found.length === 0 && (
        <>
          <p className="font-medium text-ok">{t('check.none')}</p>
          <p className="mt-1 text-mute">{t('check.noneMore')}</p>
        </>
      )}
      <ul className="grid gap-2">
        {found.map((c) => (
          <li key={c}>
            <button
              className="w-full rounded border border-line p-2 text-start hover:border-accent"
              onClick={() => select('weld')}
            >
              <span className="block font-medium text-gap">{t(`check.${c}`)}</span>
              <span className="text-mute">{t(`check.${c}Do`)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SignalsPanel() {
  const { t } = useTranslation();
  return (
    <section className="h-full overflow-auto p-3">
      <p className="font-medium">{t('signals.title')}</p>
      <p className="mt-1 max-w-prose text-mute">{t('signals.text')}</p>
    </section>
  );
}
