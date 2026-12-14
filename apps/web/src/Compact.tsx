import { Tabs } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { ChecksPanel, PropertiesPanel, STEPS } from './panels.tsx';
import { SectionView } from './SectionView.tsx';
import { fieldsOf, getField, useProject, type Section } from './store.ts';
import { usePrefs, useUi } from './ui.ts';
import { valueText } from './words.ts';

const tab =
  'min-h-12 flex-1 rounded border border-line bg-panel px-4 text-base data-[state=active]:border-accent data-[state=active]:bg-accent data-[state=active]:font-medium data-[state=active]:text-accent-ink';

/** Tablet: one large view, large keys below it. */
export function Tablet() {
  const { t } = useTranslation();
  const selected = useUi((s) => s.selected);
  const checks = useUi((s) => s.checks);
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-40 flex-1">
        <SectionView readOnly />
      </div>
      <Tabs.Root
        value={checks ? 'checks' : selected}
        onValueChange={(v) =>
          useUi.setState(v === 'checks' ? { checks: true } : { checks: false, selected: v as Section })
        }
        className="max-h-[55%] shrink-0 overflow-auto border-t border-line bg-panel"
      >
        <Tabs.List aria-label={t('step.title')} className="flex flex-wrap gap-2 p-2">
          {STEPS.map(([step, section]) => (
            <Tabs.Trigger key={section} value={section} className={tab}>
              {t(`step.${step}`)}
            </Tabs.Trigger>
          ))}
          <Tabs.Trigger value="checks" className={tab}>
            {t('panel.checks')}
          </Tabs.Trigger>
        </Tabs.List>
        {STEPS.map(([, s]) => (
          <Tabs.Content key={s} value={s}>
            <PropertiesPanel big />
          </Tabs.Content>
        ))}
        <Tabs.Content value="checks">
          <ChecksPanel />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

/** Phone: look, open and send. No changes. */
export function Phone() {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const unit = usePrefs((s) => s.unit);
  const { part, weld, material, probe, wedge } = project;
  const named = (s: Section) =>
    ({
      part: t(`part.${part.kind}`),
      weld: weld ? t(`part.${weld.kind}`) : t('step.noWeld'),
      material: material.name,
      probe: [probe?.name, wedge?.name].filter(Boolean).join(', ') || t('step.none'),
    })[s];
  return (
    <div tabIndex={0} className="h-full overflow-auto -outline-offset-2">
      <div className="h-72">
        <SectionView readOnly />
      </div>
      <p className="border-y border-line bg-panel p-3 text-mute">{t('compact.readOnly')}</p>
      {STEPS.map(([step, s]) => (
        <section key={s} className="p-3">
          <h2 className="text-base font-semibold">{t(`step.${step}`)}</h2>
          <p>{named(s)}</p>
          <dl>
            {fieldsOf(project, s).map((f) => (
              <div key={f} className="flex justify-between border-b border-line py-2">
                <dt className="text-mute">{t(`field.${f}` as 'field.weld.haz')}</dt>
                <dd dir="ltr" className="num">
                  {valueText(t, f, getField(project, f), unit)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
