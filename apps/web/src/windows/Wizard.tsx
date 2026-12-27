import { LIBRARY, fits, type Entry, type Probe, type Wedge } from '@ultrasim/core';
import type { AutoPlan } from '@ultrasim/physics';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { plain, Window } from './Dialogs.tsx';
import { Choice, ValueField } from '../form.tsx';
import { useOwn } from '../library.ts';
import { PartForm, WeldForm } from '../panels/panels.tsx';
import { planWorker } from '../workers/plan.ts';
import type { PlanAsk } from '../workers/plan.worker.ts';
import { useProject } from '../store.ts';
import { say, usePrefs, useUi } from '../ui.ts';
import { factText, percent } from '../words.ts';
import { named } from '../i18n/index.ts';

const STEPS = ['part', 'weld', 'probe', 'plan'] as const;
type Step = (typeof STEPS)[number];

const whole = (w: Wedge) => w.angle !== null && w.velocity !== null && w.height !== null && w.front !== null;
const arrays = (e: Entry): Probe[] =>
  e.type === 'probe' && e.record.elements && e.record.elements >= 8 && e.record.pitch && e.record.frequency
    ? [e.record]
    : [];

/** From the part to a scan plan in four steps. It works on the open project; one undo takes the groups back. */
export function Wizard() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'wizard');
  return (
    <Window
      open={open}
      className="top-[4vh] max-h-[92vh] overflow-auto !w-[min(44rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('wizard.title')}</Dialog.Title>}
    >
      <Steps />
    </Window>
  );
}

function Steps() {
  const { t } = useTranslation();
  const start = useUi((s) => s.wizard);
  const [step, setStep] = useState<Step>(start);
  const weld = useProject((s) => s.project.weld);
  const own = useOwn((s) => s.own);
  const now = useProject((s) => s.project.groups[0]);
  const choices = useMemo(() => {
    const all = [...own, ...LIBRARY];
    const wedges = all.flatMap((e) =>
      e.type === 'wedge' && whole(e.record) && e.record.wave === 'T' ? [e.record] : [],
    );
    const pairs = all
      .flatMap(arrays)
      .flatMap((probe) => wedges.filter((w) => fits(w, probe)).map((wedge) => ({ probe, wedge })));
    // The pair of the project comes first, also when the library does not hold it.
    if (now?.probe?.elements && now.wedge && whole(now.wedge) && now.wedge.wave === 'T')
      pairs.unshift({ probe: now.probe, wedge: now.wedge });
    return pairs;
  }, [own, now]);
  const [pick, setPick] = useState(0);
  const chosen = choices[pick] ?? choices[0];
  const at = STEPS.indexOf(step);
  return (
    <>
      <ol className="mt-3 flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              className={`${plain} aria-[current=step]:border-accent aria-[current=step]:bg-accent aria-[current=step]:text-accent-ink`}
              aria-current={s === step ? 'step' : undefined}
              onClick={() => setStep(s)}
            >
              {i + 1}. {t(`wizard.step.${s}`)}
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-3 min-h-64">
        {step === 'part' && <PartForm big={false} />}
        {step === 'weld' && (
          <>
            <WeldForm big={false} />
            {weld && <ValueField field="access.sides" big={false} />}
          </>
        )}
        {step === 'probe' && (
          <>
            <p className="mb-2 text-mute">{t('wizard.probeText')}</p>
            <Choice
              id="wizard-pair"
              label={t('wizard.pair')}
              wide
              value={String(pick)}
              options={choices.map(({ probe, wedge }, i) => [
                String(i),
                `${named(probe.name)} + ${named(wedge.name)}${probe.id.startsWith('own:') ? ` (${t('library.own')})` : ''}`,
              ])}
              onChange={(v) => setPick(Number(v))}
            />
          </>
        )}
        {step === 'plan' &&
          (!weld ? (
            <p className="text-gap">{t('wizard.noWeld')}</p>
          ) : chosen ? (
            <Found {...chosen} />
          ) : (
            <p className="text-gap">{t('wizard.noProbe')}</p>
          ))}
      </div>
      <div className="mt-4 flex justify-between gap-2">
        <button className={plain} disabled={at === 0} onClick={() => setStep(STEPS[at - 1] as Step)}>
          {t('wizard.back')}
        </button>
        {at < STEPS.length - 1 && (
          <button className={plain} onClick={() => setStep(STEPS[at + 1] as Step)}>
            {t('wizard.next')}
          </button>
        )}
      </div>
    </>
  );
}

function Found({ probe, wedge }: { probe: Probe; wedge: Wedge }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const [found, setFound] = useState<AutoPlan | null | 'busy' | 'failed'>('busy');
  // The plan is for the part as it is when this step opens. Taking it over changes the project, not the plan.
  const [project] = useState(() => useProject.getState().project);
  useEffect(() => {
    const worker = planWorker();
    worker.onmessage = ({ data }: MessageEvent<AutoPlan | null>) => setFound(data);
    worker.onerror = () => setFound('failed');
    worker.postMessage({ project, probe, wedge } satisfies PlanAsk);
    return () => worker.terminate();
  }, [project, probe, wedge]);
  if (found === 'busy')
    return (
      <p role="status" className="text-mute">
        {t('wizard.busy')}
      </p>
    );
  if (found === 'failed') return <p className="text-gap">{t('message.failed')}</p>;
  if (!found) return <p className="text-gap">{t('wizard.none')}</p>;
  const { groups, open, coverage } = found;
  const long = (v: number) => factText(v, 'length', unit, i18n.language);
  const share = (v: number) => percent(v, unit, i18n.language);
  const worst = coverage.faces.flatMap((f) => f.angles).reduce<number>((m, a) => Math.max(m, a ?? 90), 0);
  return (
    <div data-testid="found">
      <p className={`text-base font-medium ${open ? 'text-gap' : 'text-ok'}`}>
        {t(open ? 'wizard.gaps' : 'wizard.noGaps')}
      </p>
      <p>
        {t('coverage.weld')}: <span className="num">{share(coverage.weld)}</span>
        {coverage.haz !== null && (
          <>
            {' · '}
            {t('coverage.haz')}: <span className="num">{share(coverage.haz)}</span>
          </>
        )}
      </p>
      {coverage.faces.length > 0 && (
        <p>{t('wizard.square', { angle: factText(worst, 'angle', unit, i18n.language) })}</p>
      )}
      <ul className="mt-2 list-disc ps-5">
        {groups.map((g) => (
          <li key={g.name}>
            {t('wizard.group', {
              name: g.name,
              side: t(`choice.group.side.${g.side}`),
              offset: long(g.offset),
              first: g.first,
              last: g.first + g.active - 1,
              from: factText(g.angleFrom, 'angle', unit, i18n.language),
              to: factText(g.angleTo, 'angle', unit, i18n.language),
              legs: g.legTo,
            })}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-mute">{t('wizard.how')}</p>
      {project.groups.length > 0 && <p className="mt-1 text-mute">{t('wizard.replaces')}</p>}
      <button
        className="mt-3 min-h-9 rounded bg-accent px-4 font-medium text-accent-ink pointer-coarse:min-h-11"
        onClick={() => {
          const { project: now, change } = useProject.getState();
          change({ ...now, groups });
          useProject.setState({ active: 0 });
          useUi.setState({ dialog: null, selected: 'coverage', checks: false });
          say(t('wizard.taken'));
        }}
      >
        {t('wizard.take')}
      </button>
    </div>
  );
}
