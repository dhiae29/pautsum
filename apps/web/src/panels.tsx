import {
  checkProject,
  CHOICES,
  emptyRecord,
  isChoice,
  PARTS,
  weldsFor,
  withWeld,
  type Field,
  type Material,
  type PartKind,
  type Probe,
  type RecordType,
  type Wedge,
  type WeldKind,
} from '@ultrasim/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { choosePart, importDxf, keepRecord, putRecord } from './library.ts';
import { NumberField } from './NumberField.tsx';
import { fieldsOf, getField, setField, useProject, type Section } from './store.ts';
import { useUi } from './ui.ts';

const select = (selected: Section) => {
  useUi.setState({ selected, checks: false });
  useUi.getState().dock?.getPanel('properties')?.api.setActive();
};
const openLibrary = (library: RecordType) => useUi.setState({ dialog: 'library', library });

export const STEPS = [
  ['component', 'part'],
  ['weld', 'weld'],
  ['material', 'material'],
  ['probe', 'probe'],
] as const;

export function StepsPanel() {
  const { t } = useTranslation();
  const selected = useUi((s) => s.selected);
  const { part, weld, material, probe } = useProject((s) => s.project);
  const now: Record<Section, string> = {
    part: t(`part.${part.kind}`),
    weld: weld ? t(`part.${weld.kind}`) : t('step.noWeld'),
    material: material.name,
    probe: probe?.name ?? t('step.none'),
  };
  const row = 'flex w-full items-baseline justify-between gap-2 rounded px-2 py-1.5 text-start';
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
                className={`min-w-0 truncate text-xs ${selected === section ? '' : 'text-mute'}`}
              >
                {now[section]}
              </span>
            </button>
          </li>
        ))}
        {(['groups', 'coverage', 'flaws', 'report'] as const).map((step) => (
          <li key={step} className={`${row} text-mute`}>
            <span>{t(`step.${step}`)}</span>
            <span className="text-xs">{t('step.later')}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

const button = 'min-h-8 rounded border border-line bg-panel px-3 hover:border-accent pointer-coarse:min-h-11';

function Choice(props: {
  id: string;
  label: string;
  value: string;
  options: [value: string, text: string][];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <label htmlFor={props.id} className="text-mute">
        {props.label}
      </label>
      <select
        id={props.id}
        className="h-7.5 w-40 min-w-0 rounded border border-line bg-field px-1 pointer-coarse:h-12 pointer-coarse:text-base"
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
function ValueField({ field, big }: { field: string; big: boolean }) {
  const { t } = useTranslation();
  const value = useProject((s) => getField(s.project, field));
  if (!isChoice(field)) return <NumberField field={field} look={big ? 'keys' : 'form'} />;
  return (
    <Choice
      id={`form-${field}`}
      label={t(`field.${field}`)}
      value={String(value)}
      options={CHOICES[field].map((v) => [v, t(`choice.${field}.${v}` as 'choice.wedge.wave.T')])}
      onChange={(v) => {
        const { project, change } = useProject.getState();
        change(setField(project, field, v));
      }}
    />
  );
}

function RecordName({ type, name }: { type: RecordType; name: string }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const finish = () => {
    const next = draft?.trim();
    setDraft(null);
    const { project, change } = useProject.getState();
    if (next && next !== name) change({ ...project, [type]: { ...project[type], name: next } });
  };
  return (
    <div className="py-1">
      <label htmlFor={`name-${type}`} className="mb-1 block text-mute">
        {t('record.name')}
      </label>
      <input
        id={`name-${type}`}
        dir="auto"
        maxLength={120}
        className="h-7.5 w-full rounded border border-line bg-field px-1.5 pointer-coarse:h-12 pointer-coarse:text-base"
        data-typing={(draft !== null && draft !== name) || undefined}
        value={draft ?? name}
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

/** A record of the project: where it comes from, its values, and what to do with it. */
function RecordForm({ type, big, onlyOne }: { type: RecordType; big: boolean; onlyOne?: boolean }) {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const record: Material | Probe | Wedge | null = project[type];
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
        {record && type !== 'material' && (
          <button
            className={button}
            aria-label={t('record.removeOf', { name: title })}
            onClick={() => useProject.getState().change({ ...project, [type]: null })}
          >
            {t('record.remove')}
          </button>
        )}
      </div>
      {!record ? (
        <p className="text-mute">{t(`record.no-${type as 'probe'}`)}</p>
      ) : (
        <>
          <RecordName key={record.name} type={type} name={record.name} />
          {(record.source || record.note) && (
            <p className="mb-1 text-xs text-mute">
              {record.note}{' '}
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
        </>
      )}
    </section>
  );
}

function Fields({ section, big }: { section: Section; big: boolean }) {
  const project = useProject((s) => s.project);
  return (
    <div className={big ? 'grid gap-x-10 md:grid-cols-2' : ''}>
      {fieldsOf(project, section).map((f) => (
        <ValueField key={f} field={f} big={big} />
      ))}
    </div>
  );
}

function PartForm({ big }: { big: boolean }) {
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
      <button className={`${button} mt-3`} onClick={importDxf}>
        {t('command.dxf')}
      </button>
    </>
  );
}

function WeldForm({ big }: { big: boolean }) {
  const { t } = useTranslation();
  const { part, weld } = useProject((s) => s.project);
  if (!weld) return <p className="text-mute">{t('step.noWeldText')}</p>;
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
      <Fields section="weld" big={big} />
    </>
  );
}

export function PropertiesPanel({ big = false }: { big?: boolean }) {
  const { t } = useTranslation();
  const selected = useUi((s) => s.selected);
  const step = STEPS.find((s) => s[1] === selected)?.[0] ?? 'component';
  return (
    <section className="h-full overflow-auto p-3">
      <h2 className="mb-2 text-base font-semibold">{t(`step.${step}`)}</h2>
      {selected === 'part' && <PartForm big={big} />}
      {selected === 'weld' && <WeldForm big={big} />}
      {selected === 'material' && <RecordForm type="material" big={big} onlyOne />}
      {selected === 'probe' && (
        <>
          <RecordForm type="probe" big={big} />
          <RecordForm type="wedge" big={big} />
        </>
      )}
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
        {found.map((c) => {
          const names = 'fields' in c ? c.fields.map((f: Field) => t(`field.${f}`)).join(', ') : '';
          return (
            <li key={c.code + ('type' in c ? c.type : '')}>
              <button
                className="w-full rounded border border-line p-2 text-start hover:border-accent"
                onClick={() => select(c.step)}
              >
                <span className="block font-medium text-gap">
                  {c.code === 'missing'
                    ? t('check.missing', { what: t(`record.${c.type}`) })
                    : t(`check.${c.code}`)}
                </span>
                <span className="text-mute">
                  {c.code === 'missing' ? t('check.missingDo', { names }) : t(`check.${c.code}Do`)}
                </span>
              </button>
            </li>
          );
        })}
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
