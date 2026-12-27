import {
  clockOf,
  clockText,
  FLAW_SOURCES,
  flawSchema,
  formatNumber,
  flawsToSuggest,
  gateFields,
  MOST_FLAWS,
  newFlaw,
  placeOfClock,
  pulserFields,
  readClock,
  SIMPLE_FLAWS,
  type Flaw,
  type FlawKind,
} from '@ultrasim/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Explain } from '../Explain.tsx';
import { button, Fields, TextField, ValueField } from '../form.tsx';
import { useField } from '../workers/signals.ts';
import { activeIndex, flawIndex, signalFields, SPEED_FIELDS, useProject, withFlaw } from '../store.ts';
import { say, usePrefs, useUi } from '../ui.ts';
import { mostPace, mostPrf, shotsOf } from '@ultrasim/physics';
import { plansOf } from '../workers/plan.ts';
import { problemText, valueText } from '../words.ts';

const setFlaws = (flaws: Flaw[], flaw: number) => {
  const { project, change } = useProject.getState();
  if (!change({ ...project, flaws })) useProject.setState({ flaw });
};
/** The list in the order of the screen. A kind that is in no group would be missed, so a test counts them. */
export const GROUPS = {
  cracks: ['crack', 'toe', 'rootCrack', 'crater', 'transverse', 'branched'],
  weld: [
    'fusion',
    'penetration',
    'porosity',
    'poreLine',
    'wormhole',
    'slag',
    'undercut',
    'concavity',
    'overlap',
  ],
  service: ['corrosion', 'lamination', 'hic'],
  made: ['notch', 'hole', 'disc'],
} satisfies Record<string, FlawKind[]>;

/** Flaws the user keeps for other projects, on this device. */
const useSaved = create<{ own: Flaw[] }>()(
  persist(() => ({ own: [] as Flaw[] }), {
    name: 'ultrasim-flaws',
    merge: (saved) => {
      const own = (saved as { own?: unknown } | null)?.own;
      return {
        own: (Array.isArray(own) ? own : []).flatMap((x) => flawSchema.safeParse(x).data ?? []),
      };
    },
  }),
);

function SavedFlaws({ now, full, add }: { now?: Flaw; full: boolean; add: (f: Flaw) => void }) {
  const { t } = useTranslation();
  const { own } = useSaved();
  if (!own.length && !now) return null;
  const keep = (own: Flaw[]) => useSaved.setState({ own });
  return (
    <section aria-label={t('flaw.saved')} className="mt-3 border-t border-line pt-2">
      <h3 className="font-semibold">{t('flaw.saved')}</h3>
      <p className="text-xs text-mute">{t('flaw.savedText')}</p>
      <ul>
        {own.map((f, i) => (
          <li key={i} className="flex items-center gap-2 py-0.5">
            <span className="min-w-0 flex-1 truncate">
              <bdi>{f.name}</bdi>, {t(`choice.flaw.kind.${f.kind}`)}
            </span>
            <button
              className={button}
              disabled={full}
              aria-label={t('flaw.addSaved', { name: f.name })}
              onClick={() => add(f)}
            >
              {t('job.add')}
            </button>
            <button
              className={button}
              aria-label={t('flaw.removeSaved', { name: f.name })}
              onClick={() => keep(own.toSpliced(i, 1))}
            >
              {t('flaw.takeOff')}
            </button>
          </li>
        ))}
      </ul>
      {now && (
        <button
          className={`${button} mt-1`}
          onClick={() => keep([...own.filter((f) => f.name !== now.name), now])}
        >
          {t('flaw.keep')}
        </button>
      )}
    </section>
  );
}

/** The first letter that no flaw has as its name. Groups have numbers. */
const freeName = (flaws: Flaw[]) =>
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((l) => !flaws.some((f) => f.name === l)) ?? 'Z';
/** Its own name, or a free letter when a flaw here has that name already. */
const nameFor = (flaws: Flaw[], name: string) =>
  flaws.some((f) => f.name === name) ? freeName(flaws) : name;

export function FlawForm({ big }: { big: boolean }) {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const active = useProject(flawIndex);
  const [kind, setKind] = useState<FlawKind>('crack');
  const { flaws } = project;
  const now = flaws[active];
  const full = flaws.length >= MOST_FLAWS;
  const add = (k: FlawKind) => setFlaws([...flaws, newFlaw(project, k, freeName(flaws))], flaws.length);
  const suggested = project.weld ? flawsToSuggest(project.job) : [];
  const unit = usePrefs((s) => s.unit);
  const clock = now ? clockOf(project, now.y) : null;
  return (
    <>
      {flaws.length === 0 && <p className="mb-2 text-mute">{t('flaw.none')}</p>}
      {flaws.length > 0 && (
        <ul aria-label={t('flaw.title')} className="mb-2 divide-y divide-line rounded border border-line">
          {flaws.map((f, i) => (
            <li key={i}>
              <button
                aria-current={i === active || undefined}
                className={`flex min-h-8 w-full items-center gap-3 px-2 text-start pointer-coarse:min-h-11 ${i === active ? 'bg-accent text-accent-ink' : 'hover:bg-bg'}`}
                onClick={() => useProject.setState({ flaw: i })}
              >
                <bdi className="max-w-24 min-w-4 truncate font-medium">{f.name}</bdi>
                <span className="min-w-0 flex-1 truncate">{t(`choice.flaw.kind.${f.kind}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mb-2 flex flex-wrap gap-2">
        <select
          aria-label={t('field.flaw.kind')}
          className="h-8 min-w-0 flex-1 rounded border border-line bg-field px-1 pointer-coarse:h-11 pointer-coarse:text-base"
          value={kind}
          onChange={(e) => setKind(e.target.value as FlawKind)}
        >
          {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((g) => (
            <optgroup key={g} label={t(`flaw.groups.${g}`)}>
              {GROUPS[g].map((k) => (
                <option key={k} value={k}>
                  {t(`choice.flaw.kind.${k}`)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button className={button} disabled={full} onClick={() => add(kind)}>
          {t('flaw.add')}
        </button>
        {now && (
          <button
            className={button}
            onClick={() => setFlaws(flaws.toSpliced(active, 1), Math.max(0, active - 1))}
          >
            {t('flaw.remove')}
          </button>
        )}
      </div>
      {full && <p className="mb-2 text-xs text-mute">{t('flaw.most')}</p>}
      {suggested.length > 0 && (
        <section aria-label={t('flaw.suggested')} className="mb-3 rounded border border-line p-2">
          <h3 className="font-medium">{t('flaw.suggested')}</h3>
          <ul>
            {suggested.map((k) => (
              <li key={k} className="flex items-center gap-2 py-0.5">
                <span className="min-w-0 flex-1">{t(`choice.flaw.kind.${k}`)}</span>
                <a
                  className="text-xs underline hover:text-ink"
                  href={FLAW_SOURCES[k]}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t('flaw.sourceOf', { kind: t(`choice.flaw.kind.${k}`) })}
                >
                  {t('flaw.source')}
                </a>
                <button
                  className={button}
                  disabled={full}
                  aria-label={t('flaw.addOne', { kind: t(`choice.flaw.kind.${k}`) })}
                  onClick={() => add(k)}
                >
                  {t('job.add')}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-mute">{t('flaw.suggestedText')}</p>
        </section>
      )}
      {now && (
        <>
          <p className="mb-1 text-xs text-mute">
            {t('flaw.first')} {t('flaw.drag')}
          </p>
          <TextField
            key={`${active} ${now.name}`}
            id="flaw-name"
            label={t('flaw.name')}
            value={now.name}
            most={60}
            onChange={(name) => {
              const { project, change } = useProject.getState();
              change(withFlaw(project, (f) => ({ ...f, name })));
            }}
          />
          {SIMPLE_FLAWS.includes(now.kind) && <p className="mb-1 text-xs text-mute">{t('flaw.simple')}</p>}
          <Fields section="flaws" big={big} />
          {clock !== null && (
            <TextField
              id="flaw-clock"
              label={t('flaw.clock')}
              value={clockText(clock)}
              most={5}
              onChange={(typed) => {
                const { project, change } = useProject.getState();
                const hours = readClock(typed);
                if (hours === null) return say(t('flaw.notClock'), true);
                const y = placeOfClock(project, hours) as number;
                const problem = change(withFlaw(project, (f) => ({ ...f, y })));
                if (problem) say(problemText(t, problem, unit), true);
              }}
            />
          )}
        </>
      )}
      <SavedFlaws
        now={now}
        full={full}
        add={(f) => setFlaws([...flaws, { ...f, name: nameFor(flaws, f.name) }], flaws.length)}
      />
    </>
  );
}

export function SignalForm({ big }: { big: boolean }) {
  const { t, i18n } = useTranslation();
  const project = useProject((s) => s.project);
  const group = project.groups[useProject(activeIndex)];
  const show = useUi((s) => s.show);
  const { field, of } = useField();
  const plans = plansOf(project);
  const [prf, pace] = [mostPrf(project, plans), mostPace(project, plans)];
  const unit = usePrefs((s) => s.unit);
  const numberOf = (v: number) => formatNumber(v, 0, i18n.language, unit.decimal);
  const grid = big ? 'grid gap-x-10 md:grid-cols-2' : '';
  return (
    <>
      <h3 className="flex items-center gap-2 font-semibold">
        {t('signals.reference')}
        <Explain id="hole" />
      </h3>
      <p className="mt-1 text-xs text-mute">{t('signals.referenceText')}</p>
      <div className={grid}>
        {signalFields(project).map((f) => (
          <ValueField key={f} field={f} big={big} />
        ))}
      </div>
      {group && (
        <section className="mt-3 border-t border-line pt-2">
          <h3 className="font-semibold">{t('signals.gates', { name: group.name })}</h3>
          <p className="mt-1 text-xs text-mute">{t('signals.gatesText')}</p>
          <div className={grid}>
            {gateFields(group).map((f) => (
              <ValueField key={f} field={f} big={big} />
            ))}
          </div>
        </section>
      )}
      {group && (
        <section className="mt-3 border-t border-line pt-2">
          <h3 className="font-semibold">{t('signals.pulser', { name: group.name })}</h3>
          <p className="mt-1 text-xs text-mute">{t('signals.pulserText')}</p>
          <div className={grid}>
            {pulserFields(group).map((f) => (
              <ValueField key={f} field={f} big={big} />
            ))}
          </div>
        </section>
      )}
      <section className="mt-3 border-t border-line pt-2">
        <h3 className="font-semibold">{t('signals.speed')}</h3>
        <p className="mt-1 text-xs text-mute">{t('signals.speedText')}</p>
        <div className={grid}>
          {SPEED_FIELDS.map((f) => (
            <ValueField key={f} field={f} big={big} />
          ))}
        </div>
        <dl>
          {(
            [
              ['shots', numberOf(shotsOf(project, plans))],
              ['mostPrf', prf === null ? '–' : valueText(t, 'signal.prf', Math.floor(prf), unit)],
              [
                'mostPace',
                pace === null ? '–' : valueText(t, 'job.pace', Math.floor(pace * 1e4) / 1e4, unit),
              ],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex items-center gap-2 py-0.5">
              <dt className="min-w-0 flex-1 text-mute">{t(`signals.${k}`)}</dt>
              <dd dir="ltr" className="num" data-testid={k}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <fieldset className="mt-3 border-t border-line pt-2">
        <legend className="float-left w-full font-semibold">{t('signals.onDrawing')}</legend>
        {(['beams', 'field', 'echoes', 'coverage'] as const).map((k) => (
          <label key={k} className="flex w-full items-center gap-1.5 py-0.5 pointer-coarse:min-h-11">
            <input
              type="checkbox"
              checked={show[k]}
              onChange={(e) => useUi.setState({ show: { ...show, [k]: e.target.checked } })}
            />
            {t(
              (
                {
                  beams: 'coverage.showBeams',
                  coverage: 'coverage.showCoverage',
                  field: 'signals.showField',
                  echoes: 'signals.showEchoes',
                } as const
              )[k],
            )}
          </label>
        ))}
        {show.field && of === project && typeof field === 'string' && (
          <p className="text-xs text-mute">{t(`signals.mute.${field}`)}</p>
        )}
      </fieldset>
    </>
  );
}
