import type { CalibrationBlock, Field, Group, Project } from '@ultrasim/core';
import {
  delayFrom,
  gainFor,
  mistaken,
  shownHeight,
  shownPath,
  shownWay,
  speedFrom,
  stepsFrom,
  targetsOf,
  tofdTargets,
  type GroupPlan,
  type KnownPath,
  type Mute,
  type Setting,
} from '@ultrasim/physics';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { plain } from './Dialogs.tsx';
import { Choice } from '../form.tsx';
import { Paper } from '../Paper.tsx';
import { plansOf } from '../workers/plan.ts';
import type { Answer, Ask } from '../workers/signals.worker.ts';
import { activeIndex, useProject } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';
import { ValueBox } from '../ValueBox.tsx';
import { factText, numberText, unitSign, valueText } from '../words.ts';
import { named } from '../i18n/index.ts';

/** Encoder of the example instrument, steps for one metre. */
const STEPS = 10_000;
const FIELD: Record<keyof Setting, Field> = {
  speed: 'calibration.speed',
  delay: 'calibration.delay',
  gain: 'calibration.gain',
  steps: 'calibration.steps',
};
const KEYS = Object.keys(FIELD) as (keyof Setting)[];
const byChance = (truth: Setting) =>
  mistaken(truth, [Math.random(), Math.random(), Math.random(), Math.random()]);

/** An instrument with wrong settings, to be put right with the block. It uses the active group and its beam. */
export function Calibration({ block }: { block: CalibrationBlock }) {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const index = useProject(activeIndex);
  const wanted = useUi((s) => s.beam);
  const group = project.groups[index];
  const plan = plansOf(project)[index];
  const n = Math.min(wanted, (plan?.beams.length ?? 0) - 1);
  const beam = plan?.beams[n];
  if (!group || !plan || !beam) return <p className="text-base">{t('calibrate.noGroup')}</p>;
  const tofd = group.kind === 'tofd';
  if (['tfm', 'tandem', 'pitch-catch', 'through', 'surface'].includes(group.kind))
    return <p className="text-base">{t('calibrate.notThis')}</p>;
  const known = tofd ? tofdTargets(block, group.pcs) : targetsOf(block, beam.angle);
  if (!known.length) return <p className="text-base">{t('calibrate.noTarget')}</p>;
  const slow = group.wedge?.velocity;
  const ways = tofd ? plan.beams : [beam, beam];
  const delay = slow ? ways.reduce((sum, b) => sum + b.wedgePath / slow, 0) : 0;
  return (
    <Instrument
      // Another probe, beam or material is another calibration.
      key={JSON.stringify([group, project.material, n])}
      {...{ block, project, index, group, plan, n, known, tofd }}
      truth={{ speed: plan.c, delay, gain: 0, steps: STEPS }}
    />
  );
}

/** Heights of the holes for this beam, from the beam field model. null: they are being worked out. */
function useHeights(project: Project, index: number, beam: number, c: number, known: KnownPath[]) {
  const [heights, setHeights] = useState<number[] | Mute | 'failed' | null>(null);
  const holes = JSON.stringify(
    known.filter((k) => k.kind === 'hole').map(({ path, radius }) => ({ path, radius })),
  );
  useEffect(() => {
    const list = JSON.parse(holes) as { path: number; radius: number }[];
    if (!list.length) return;
    const worker = new Worker(new URL('../workers/signals.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (data.what === 'holes') setHeights(data.result);
    };
    worker.onerror = () => setHeights('failed');
    worker.postMessage({ what: 'holes', project, index, beam, c, holes: list } satisfies Ask);
    return () => worker.terminate();
  }, [project, index, beam, c, holes]);
  return heights;
}

function Instrument(props: {
  block: CalibrationBlock;
  project: Project;
  index: number;
  group: Group;
  plan: GroupPlan;
  n: number;
  known: KnownPath[];
  tofd: boolean;
  truth: Setting;
}) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { block, project, index, group, plan, n, known, tofd, truth } = props;
  const [start, setStart] = useState(() => byChance(truth));
  const [set, setSet] = useState(start);
  const [reference, setReference] = useState(0);
  const holes = useMemo(() => known.filter((k) => k.kind === 'hole'), [known]);
  const heights = useHeights(project, index, n, truth.speed, known);

  const length = (v: number) => valueText(t, 'flaw.x', v, unit);
  const change = (c: Partial<Setting>) => {
    setSet((s) => ({ ...s, ...c }));
    return null;
  };
  const nameOf = (k: KnownPath) =>
    k.kind === 'hole' ? t('calibrate.hole', { n: k.index + 1 }) : t(`calibrate.${k.kind}`);
  const shown = known.map((k) => shownPath(k.path, truth, set));
  const [near, far] = [known[0] as KnownPath, known.at(-1) as KnownPath];
  const two = far.path - near.path > 1e-6;
  const [first, last] = [shown[0] as number, shown.at(-1) as number];
  const way = Math.min(0.1, (block.length ?? 0) / 2);
  const wayShown = shownWay(way, truth, set);

  const list = Array.isArray(heights) ? heights : null;
  const base = list?.[Math.min(reference, list.length - 1)] ?? 0;
  const screen = list && base ? list.map((h) => shownHeight(h / base, set)) : null;
  const level = (v: number) => factText(v, 'level', unit, i18n.language);
  const share = (v: number) => `${Math.round(v * 100)} %`;

  const paths = (
    <Table head={['calibrate.target', 'calibrate.known', 'calibrate.shown', 'calibrate.off']}>
      {known.map((k, i) => (
        <tr key={i} className="border-t border-line">
          <th scope="row">{nameOf(k)}</th>
          <td dir="ltr">{length(k.path)}</td>
          <td dir="ltr">{length(shown[i] as number)}</td>
          <td dir="ltr">{length((shown[i] as number) - k.path)}</td>
        </tr>
      ))}
    </Table>
  );
  const levels = screen && (
    <Table head={['calibrate.target', 'calibrate.known', 'calibrate.height', 'calibrate.toAdd']}>
      {holes.map((k, i) => (
        <tr key={i} className="border-t border-line">
          <th scope="row">{nameOf(k)}</th>
          <td dir="ltr">{length(k.path)}</td>
          <td dir="ltr">{share(screen[i] as number)}</td>
          <td dir="ltr">{level(gainFor(screen[i] as number))}</td>
        </tr>
      ))}
    </Table>
  );
  const drive = (
    <Table head={['calibrate.target', 'calibrate.known', 'calibrate.shown', 'calibrate.off']}>
      <tr className="border-t border-line">
        <th scope="row">{t('calibrate.way')}</th>
        <td dir="ltr">{length(way)}</td>
        <td dir="ltr">{length(wayShown)}</td>
        <td dir="ltr">{length(wayShown - way)}</td>
      </tr>
    </Table>
  );
  const box = (key: keyof Setting) => (
    <ValueBox
      label={t(`calibrate.set.${key}`)}
      field={FIELD[key]}
      value={set[key]}
      onChange={(v) => change({ [key]: v })}
    />
  );
  const find = (text: string, on: () => void, off = false) => (
    <div className="mt-1 flex flex-wrap items-center gap-3">
      <button className={plain} disabled={off} onClick={on}>
        {t('calibrate.find')}
      </button>
      <span className="text-mute">{text}</span>
    </div>
  );

  return (
    <div className="space-y-4 text-base">
      <p>
        {t('calibrate.intro', {
          group: group.name,
          angle: factText(plan.beams[n]?.angle ?? 0, 'angle', unit, i18n.language),
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className={plain}
          onClick={() => {
            const next = byChance(truth);
            setStart(next);
            setSet(next);
          }}
        >
          {t('calibrate.again')}
        </button>
        <button className={plain} onClick={() => print()}>
          {t('calibrate.print')}
        </button>
      </div>
      {paths}
      <div className="grid gap-4 lg:grid-cols-2">
        <Step n={1} name="speed">
          {box('speed')}
          {two
            ? find(t('calibrate.formula.speed'), () =>
                change({ speed: speedFrom([near.path, far.path], [first, last], set.speed) }),
              )
            : t('calibrate.needTwo')}
        </Step>
        <Step n={2} name="delay">
          {box('delay')}
          {find(t('calibrate.formula.delay'), () => change({ delay: delayFrom(near.path, first, set) }))}
        </Step>
        <Step n={3} name="gain">
          {tofd ? (
            <p>{t('calibrate.gainTofd')}</p>
          ) : !holes.length ? (
            <p>{t('calibrate.noHoles')}</p>
          ) : heights === null ? (
            <p role="status">{t('calibrate.busy')}</p>
          ) : !screen ? (
            <p>{typeof heights === 'string' ? t(`signals.mute.${heights}`) : t('signals.mute.noBeams')}</p>
          ) : (
            <>
              <Choice
                id="calibrate-reference"
                label={t('calibrate.reference')}
                value={String(reference)}
                options={holes.map((k, i) => [String(i), nameOf(k)])}
                onChange={(v) => setReference(Number(v))}
              />
              {box('gain')}
              {find(t('calibrate.formula.gain'), () =>
                change({ gain: set.gain + gainFor(screen[reference] as number) }),
              )}
            </>
          )}
        </Step>
        <Step n={4} name="tcg">
          {levels ?? <p>{t('calibrate.tcgLater')}</p>}
        </Step>
        <Step n={5} name="steps">
          {drive}
          {box('steps')}
          {find(t('calibrate.formula.steps'), () => change({ steps: stepsFrom(way, wayShown, set) }))}
        </Step>
      </div>
      <p className="text-mute">{t('calibrate.model')}</p>
      <Paper title={t('calibrate.report')}>
        <p>
          {[
            named(block.name),
            project.name,
            group.name,
            factText(plan.beams[n]?.angle ?? 0, 'angle', unit, i18n.language),
            group.probe && named(group.probe.name),
            group.wedge && named(group.wedge.name),
            named(project.material.name),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <Table head={['calibrate.setting', 'calibrate.before', 'calibrate.after']}>
          {KEYS.map((k) => (
            <tr key={k}>
              <th scope="row">{t(`calibrate.set.${k}`)}</th>
              {[start, set].map((s, i) => (
                <td key={i} dir="ltr">
                  {numberText(FIELD[k], s[k], unit, i18n.language)} {unitSign(FIELD[k], unit)}
                </td>
              ))}
            </tr>
          ))}
        </Table>
        <h2>{t('calibrate.step.speed')}</h2>
        {paths}
        {levels && <h2>{t('calibrate.step.tcg')}</h2>}
        {levels}
        <h2>{t('calibrate.step.steps')}</h2>
        {drive}
        <p>{t('calibrate.model')}</p>
      </Paper>
    </div>
  );
}

function Step({ n, name, children }: { n: number; name: keyof Setting | 'tcg'; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby={`step-${name}`} className="rounded border border-line p-3">
      <h3 id={`step-${name}`} className="font-semibold">
        {n}. {t(`calibrate.step.${name}`)}
      </h3>
      <p className="mb-1 text-mute">{t(`calibrate.text.${name}`)}</p>
      {children}
    </section>
  );
}

type Head =
  | 'calibrate.target'
  | 'calibrate.known'
  | 'calibrate.shown'
  | 'calibrate.off'
  | 'calibrate.height'
  | 'calibrate.toAdd'
  | 'calibrate.setting'
  | 'calibrate.before'
  | 'calibrate.after';
function Table({ head, children }: { head: Head[]; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <table className="w-full text-end [&_th]:py-1 [&_th]:text-start [&_th]:font-normal">
      <thead className="text-mute">
        <tr>
          {head.map((h, i) => (
            <th key={h} scope="col" className={i ? '!text-end' : ''}>
              {t(h)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="num">{children}</tbody>
    </table>
  );
}
