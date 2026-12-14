import { Tabs } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { ChecksPanel, FIELDS, PropertiesPanel } from './panels.tsx';
import { SectionView } from './SectionView.tsx';
import { getField, useProject, type Section } from './store.ts';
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
        <Tabs.List aria-label={t('step.title')} className="flex gap-2 p-2">
          <Tabs.Trigger value="part" className={tab}>
            {t('step.component')}
          </Tabs.Trigger>
          <Tabs.Trigger value="weld" className={tab}>
            {t('step.weld')}
          </Tabs.Trigger>
          <Tabs.Trigger value="checks" className={tab}>
            {t('panel.checks')}
          </Tabs.Trigger>
        </Tabs.List>
        {(['part', 'weld'] as const).map((s) => (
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
  return (
    <div tabIndex={0} className="h-full overflow-auto -outline-offset-2">
      <div className="h-72">
        <SectionView readOnly />
      </div>
      <p className="border-y border-line bg-panel p-3 text-mute">{t('compact.readOnly')}</p>
      {(['part', 'weld'] as const).map((s) => (
        <section key={s} className="p-3">
          <h2 className="text-base font-semibold">{t(s === 'part' ? 'step.component' : 'step.weld')}</h2>
          <dl>
            {FIELDS[s].map((f) => (
              <div key={f} className="flex justify-between border-b border-line py-2">
                <dt className="text-mute">{t(`field.${f}`)}</dt>
                <dd dir="ltr" className="num">
                  {valueText(f, getField(project, f), unit)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
