import { noneCounted, tfmOnly } from '../notes.ts';
import {
  emptyRecord,
  PARTS,
  weldsFor,
  withWeld,
  type PartKind,
  type Material,
  type Project,
  type RecordType,
  type Wedge,
  type WeldKind,
  EXTRAS,
  idleFields,
} from '@ultrasim/core';
import { memo, useDeferredValue } from 'react';
import { useTranslation } from 'react-i18next';
import { button, Choice, Fields, TextField, ValueField } from '../form.tsx';
import { FlawForm, SignalForm } from './FlawPanels.tsx';
import { CoverageForm, GroupForm } from './GroupPanels.tsx';
import { ReportForm } from './ReportForm.tsx';
import { JobForm } from './JobForm.tsx';
import { Temperature } from './Temperature.tsx';
import { CladForm } from './CladForm.tsx';
import { PipeSizes } from './PipeSizes.tsx';
import { choosePart, importDxf, keepRecord, putRecord } from '../library.ts';
import { noteText, notesOf, placeOf } from '../notes.ts';
import { plansOf, useCoverage } from '../workers/plan.ts';
import {
  activeIndex,
  fieldsOf,
  groupAt,
  recordOf,
  useProject,
  withGroup,
  withRecord,
  type Section,
} from '../store.ts';
import { openStl, usePrefs, useUi } from '../ui.ts';
import { percent } from '../words.ts';
import { named } from '../i18n/index.ts';

const select = (selected: Section) => {
  useUi.setState({ selected, checks: false });
  useUi.getState().dock?.getPanel('properties')?.api.setActive();
};
const openLibrary = (library: RecordType) => useUi.setState({ dialog: 'library', library });

export const STEPS = [
  ['job', 'job'],
  ['component', 'part'],
  ['weld', 'weld'],
  ['material', 'material'],
  ['probe', 'probe'],
  ['groups', 'group'],
  ['coverage', 'coverage'],
  ['flaws', 'flaws'],
  ['signals', 'signals'],
  ['report', 'report'],
] as const;

export function StepsPanel() {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const selected = useUi((s) => s.selected);
  const { job, part, weld, material, groups, flaws, signal } = useProject((s) => s.project);
  const probe = useProject((s) => groupAt(s.project, s.active)?.probe);
  const coverage = useCoverage((s) => s.coverage);
  const now: Record<Section, string> = {
    job: job.number || job.client || t('step.empty'),
    part: t(`part.${part.kind}`),
    weld: weld ? t(`part.${weld.kind}`) : t('step.noWeld'),
    material: named(material.name),
    probe: probe ? named(probe.name) : t('step.none'),
    group: groups.length ? t('step.groupCount', { count: groups.length }) : t('step.none'),
    coverage: tfmOnly(groups)
      ? t('step.tfmCoverage')
      : noneCounted(groups)
        ? t('step.notCounted')
        : coverage
          ? percent(coverage.weld, unit, i18n.language)
          : t('step.noCoverage'),
    flaws: flaws.length ? t('step.flawCount', { count: flaws.length }) : t('step.none'),
    signals: t(`choice.signal.correction.${signal.correction}`),
    report: t('step.print'),
  };
  const row = 'flex w-full flex-wrap items-baseline justify-between gap-x-2 rounded px-2 py-1.5 text-start';
  return (
    <nav aria-label={t('step.title')} className="h-full overflow-auto p-2">
      <ol>
        {STEPS.map(([step, section]) => (
          <li key={step}>
            <button
              aria-current={selected === section ? 'step' : undefined}
              className={`${row} ${selected === section ? 'bg-accent font-medium text-accent-ink' : 'hover:bg-bg'}`}
              onClick={() => select(section)}
            >
              <span className="shrink-0">{t(`step.${step}`)}</span>
              <span
                title={now[section]}
                className={`ms-auto min-w-[8ch] max-w-full break-words text-end text-xs ${selected === section ? '' : 'text-mute'}`}
              >
                {now[section]}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** A record of the project: where it comes from, its values, and what to do with it. */
function RecordForm({ type, big, onlyOne }: { type: RecordType; big: boolean; onlyOne?: boolean }) {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const record = useProject((s) => recordOf(s.project, type, s.active));
  const title = t(`record.${type}`);
  const fields = fieldsOf(project, type === 'material' ? 'material' : 'probe').filter((f) =>
    f.startsWith(`${type}.`),
  );
  const fresh = () => putRecord(emptyRecord(type, t('record.newName')));
  return (
    <section aria-label={title} className="mb-4">
      {!onlyOne && <h3 className="mt-1 font-semibold">{title}</h3>}
      <div className="my-2 flex flex-wrap gap-2">
        <button
          className={button}
          aria-label={t('record.chooseOf', { name: title })}
          onClick={() => openLibrary(type)}
        >
          {t('record.choose')}
        </button>
        <button className={button} aria-label={t('record.newOf', { name: title })} onClick={fresh}>
          {t('record.new')}
        </button>
        {record && (
          <button
            className={button}
            aria-label={t('record.keepOf', { name: title })}
            onClick={() => void keepRecord(type)}
          >
            {t('record.keep')}
          </button>
        )}
        {type === 'wedge' && (
          <button className={button} onClick={() => useUi.setState({ dialog: 'wedge' })}>
            {t('wedge.open')}
          </button>
        )}
        {record && type !== 'material' && (
          <button
            className={button}
            aria-label={t('record.removeOf', { name: title })}
            onClick={() => useProject.getState().change(withRecord(project, type, null))}
          >
            {t('record.remove')}
          </button>
        )}
      </div>
      {!record ? (
        <p className="text-mute">{t(`record.no-${type as 'probe'}`)}</p>
      ) : (
        <>
          <TextField
            key={record.name}
            id={`name-${type}`}
            label={t('record.name')}
            value={named(record.name)}
            most={120}
            onChange={(name) => {
              const { project: now, change } = useProject.getState();
              const old = recordOf(now, type);
              // Only the name: the technique and the angles of the group stay.
              if (type === 'material') change({ ...now, material: { ...now.material, name } });
              else if (old) change(withGroup(now, (g) => ({ ...g, [type]: { ...old, name } })));
            }}
          />
          {(record.source || record.note) && (
            <p className="mb-1 text-xs text-mute">
              {record.note && named(record.note)}{' '}
              {record.source && (
                <a className="underline hover:text-ink" href={record.source} target="_blank" rel="noreferrer">
                  {t('library.source', { date: record.date ?? t('value.unknown') })}
                </a>
              )}
            </p>
          )}
          <div className={big ? 'grid gap-x-10 md:grid-cols-2' : ''}>
            {fields.map((f) => (
              <ValueField key={f} field={f} big={big} />
            ))}
          </div>
          {type !== 'probe' && (
            <Temperature key={record.id} type={type} record={record as Material | Wedge} />
          )}
        </>
      )}
    </section>
  );
}

export function PartForm({ big }: { big: boolean }) {
  const { t } = useTranslation();
  const part = useProject((s) => s.project.part);
  const kinds = Object.keys(PARTS) as PartKind[];
  return (
    <>
      <Choice
        id="form-part.kind"
        label={t('field.kind')}
        value={part.kind}
        options={[...kinds, ...(part.kind === 'profile' ? (['profile'] as const) : [])].map((k) => [
          k,
          t(`part.${k}`),
        ])}
        onChange={choosePart}
      />
      {part.kind === 'profile' && (
        <p className="py-1 text-mute">{t('dxf.holds', { count: part.loops.length })}</p>
      )}
      <Fields section="part" big={big} />
      <CladForm />
      <PipeSizes />
      <button className={`${button} mt-3`} onClick={importDxf}>
        {t('command.dxf')}
      </button>
      <button className={`${button} mt-2`} onClick={openStl}>
        {t('command.stl')}
      </button>
    </>
  );
}

export function WeldForm({ big }: { big: boolean }) {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const { part, weld } = project;
  if (!weld) return <p className="text-mute">{t('step.noWeldText')}</p>;
  const all = fieldsOf(project, 'weld');
  const more = all.filter((f) => f.slice(5) in EXTRAS);
  const main = all.filter((f) => !more.includes(f));
  const idle = idleFields(weld);
  return (
    <>
      <Choice
        id="form-weld.kind"
        label={t('field.kind')}
        value={weld.kind}
        options={weldsFor(part.kind).map((k) => [k, t(`part.${k}`)])}
        onChange={(k) => {
          const { project, change } = useProject.getState();
          change(withWeld(project, k as WeldKind));
        }}
      />
      {main.map((f) => (
        <ValueField key={f} field={f} big={big} />
      ))}
      {more.length > 0 && (
        <details className="mt-3 border-t border-line pt-2" open={more.some((f) => !idle.includes(f))}>
          <summary className="cursor-pointer font-semibold pointer-coarse:min-h-11">
            {t('weldMore.title')}
          </summary>
          <p className="my-1 text-xs text-mute">{t('weldMore.text')}</p>
          {more.map((f) => (
            <ValueField key={f} field={f} big={big} />
          ))}
        </details>
      )}
    </>
  );
}

/** Which group the probe belongs to, when there are several. */
function WhichGroup() {
  const { t } = useTranslation();
  const groups = useProject((s) => s.project.groups);
  const active = useProject(activeIndex);
  if (groups.length < 2) return null;
  return (
    <Choice
      id="probe-group"
      label={t('group.title')}
      value={String(active)}
      options={groups.map((g, i) => [String(i), t('group.ofGroup', { name: g.name })])}
      onChange={(i) => useProject.setState({ active: Number(i) })}
    />
  );
}

export function PropertiesPanel({ big = false }: { big?: boolean }) {
  const { t } = useTranslation();
  const selected = useUi((s) => s.selected);
  const step = STEPS.find((s) => s[1] === selected)?.[0] ?? 'job';
  return (
    <section className="h-full overflow-auto p-3">
      <h2 className="mb-2 text-base font-semibold">{t(`step.${step}`)}</h2>
      {selected === 'job' && <JobForm big={big} />}
      {selected === 'part' && <PartForm big={big} />}
      {selected === 'weld' && <WeldForm big={big} />}
      {selected === 'material' && <RecordForm type="material" big={big} onlyOne />}
      {selected === 'group' && <GroupForm big={big} />}
      {selected === 'coverage' && <CoverageForm />}
      {selected === 'flaws' && <FlawForm big={big} />}
      {selected === 'signals' && <SignalForm big={big} />}
      {selected === 'report' && <ReportForm />}
      {selected === 'probe' && (
        <>
          <WhichGroup />
          <RecordForm type="probe" big={big} />
          <RecordForm type="wedge" big={big} />
        </>
      )}
    </section>
  );
}

export function ChecksPanel() {
  // While something is dragged the drawing comes first, and the checks follow when there is time.
  return <Notes project={useDeferredValue(useProject((s) => s.project))} />;
}

const Notes = memo(function Notes({ project }: { project: Project }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { coverage, of } = useCoverage();
  const found = notesOf(project, plansOf(project), of === project ? coverage : null);
  const dock = useUi((s) => s.dock);
  return (
    <section aria-live="polite" className="h-full overflow-auto p-3">
      {found.length === 0 && (
        <>
          <p className="font-medium text-ok">{t('check.none')}</p>
          <p className="mt-1 text-mute">{t('check.noneMore')}</p>
        </>
      )}
      <ul className="grid gap-2">
        {found.map((n, i) => {
          const { title, text, group } = noteText(t, n, project, unit, i18n.language);
          return (
            <li key={i}>
              <button
                className="w-full rounded border border-line p-2 text-start hover:border-accent"
                onClick={() => {
                  if ('group' in n && n.group !== undefined) useProject.setState({ active: n.group });
                  if ('flaw' in n) useProject.setState({ flaw: n.flaw });
                  select(placeOf(n));
                }}
              >
                {group && <span className="block text-xs text-mute">{group}</span>}
                <span className="block font-medium text-gap">{title}</span>
                <span className="text-mute">{text}</span>
              </button>
              {n.code === 'flawSmall' && dock && (
                <button
                  className="mt-1 text-sm text-accent underline pointer-coarse:min-h-11"
                  onClick={() => dock.getPanel('wave')?.api.setActive()}
                >
                  {t('wave.seeIt')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
});
