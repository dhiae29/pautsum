import { noneCounted, tfmOnly } from './notes.ts';
import type { Flaw, Group } from '@ultrasim/core';
import { Tabs } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { useCoverage } from './workers/plan.ts';
import { ChecksPanel, PropertiesPanel, STEPS } from './panels/panels.tsx';
import { SectionView } from './panels/SectionView.tsx';
import { SignalsPanel } from './panels/SignalsPanel.tsx';
import { fieldsOf, getField, useProject, type Section } from './store.ts';
import { usePrefs, useUi } from './ui.ts';
import { percent, valueText } from './words.ts';

const tab =
  'min-h-12 flex-1 whitespace-nowrap rounded border border-line bg-panel px-4 text-base data-[state=active]:border-accent data-[state=active]:bg-accent data-[state=active]:font-medium data-[state=active]:text-accent-ink';

/** Tablet: one large view, large keys below it. */
export function Tablet() {
  const { t } = useTranslation();
  const selected = useUi((s) => s.selected);
  const checks = useUi((s) => s.checks);
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-40 flex-1">
        {selected === 'signals' && !checks ? <SignalsPanel /> : <SectionView readOnly />}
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
  const { part, weld, material, groups, flaws } = project;
  const coverage = useCoverage((s) => s.coverage);
  const steps = STEPS.filter(([, s]) => s !== 'report');
  const named = (s: Section) =>
    ({
      job: project.job.number || project.job.client || t('step.empty'),
      part: t(`part.${part.kind}`),
      weld: weld ? t(`part.${weld.kind}`) : t('step.noWeld'),
      material: material.name,
      probe: groups.length ? '' : t('step.none'),
      group: groups.length ? '' : t('step.none'),
      coverage: tfmOnly(groups)
        ? t('step.tfmCoverage')
        : noneCounted(groups)
          ? t('step.notCounted')
          : coverage
            ? `${t('coverage.weld')} ${percent(coverage.weld, unit)}${coverage.haz === null ? '' : `, ${t('coverage.haz')} ${percent(coverage.haz, unit)}`}`
            : t('step.noCoverage'),
      flaws: flaws.length ? '' : t('step.none'),
      signals: '',
      report: '',
    })[s];
  const ofItem = (s: Section, i: number) =>
    s === 'flaws'
      ? t(`choice.flaw.kind.${(flaws[i] as Flaw).kind}`)
      : s === 'group'
        ? t(`choice.group.kind.${(groups[i] as Group).kind}`)
        : [groups[i]?.probe?.name, groups[i]?.wedge?.name].filter(Boolean).join(', ');
  return (
    <div tabIndex={0} className="h-full overflow-auto -outline-offset-2">
      <div className="h-72">
        <SectionView readOnly fixed />
      </div>
      <p className="border-y border-line bg-panel p-3 text-mute">{t('compact.readOnly')}</p>
      {steps.map(([step, s]) => (
        <section key={s} className="p-3">
          <h2 className="text-base font-semibold">{t(`step.${step}`)}</h2>
          <p>{named(s)}</p>
          {s === 'signals' && (
            <div className="my-2 h-[36rem] border border-line">
              <SignalsPanel />
            </div>
          )}
          {(s === 'group' || s === 'probe' ? groups : s === 'flaws' && flaws.length ? flaws : [null]).map(
            (g, i) => (
              <div key={i} className={g ? 'mt-2' : ''}>
                {g && (
                  <h3 className="font-medium">
                    {t(s === 'flaws' ? 'flaw.ofFlaw' : 'group.ofGroup', { name: g.name })}
                  </h3>
                )}
                {g && <p>{ofItem(s, i)}</p>}
                <dl>
                  {fieldsOf(project, s, i).map((f) => (
                    <div key={f} className="flex justify-between border-b border-line py-2">
                      <dt className="text-mute">{t(`field.${f}` as 'field.weld.haz')}</dt>
                      <dd dir="ltr" className="num">
                        {valueText(t, f, getField(project, f, i), unit)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ),
          )}
        </section>
      ))}
    </div>
  );
}
