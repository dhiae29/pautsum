import {
  CHOICES,
  CODES,
  codeText,
  JOB_FIELDS,
  MOST_CODES,
  MOST_OBSTRUCTIONS,
  scanTime,
  TIME_FIELDS,
  type Access,
  type Job,
  type Obstruction,
  type Project,
  isGirth,
} from '@ultrasim/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { button, Choice, TextField, ValueField } from '../form.tsx';
import { useProject } from '../store.ts';
import { usePrefs } from '../ui.ts';
import { ValueBox } from '../ValueBox.tsx';
import { problemText, timeText } from '../words.ts';

const change = (to: (p: Project) => Project) => {
  const { project, change } = useProject.getState();
  return change(to(project));
};
const changeJob = (job: Partial<Job>) => change((p) => ({ ...p, job: { ...p.job, ...job } }));
const changeAccess = (access: Partial<Access>) =>
  change((p) => ({ ...p, access: { ...p.access, ...access } }));

const part = 'mt-4 border-t border-line pt-2';

/** Who the plan is for, which codes, how it was welded, and where a probe can stand. */
export function JobForm({ big }: { big: boolean }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const project = useProject((s) => s.project);
  const { job } = project;
  const time = scanTime(job);
  return (
    <>
      {(['client', 'number', 'revision', 'reviewer'] as const).map((k) => (
        <TextField
          key={k}
          id={`job-${k}`}
          label={t(`job.${k}`)}
          value={job[k]}
          most={120}
          canBeEmpty
          onChange={(v) => changeJob({ [k]: v })}
        />
      ))}
      <Codes codes={job.codes} />
      <section className={part}>
        <h3 className="font-semibold">{t('job.welding')}</h3>
        {JOB_FIELDS.map((f) => (
          <ValueField key={f} field={f} big={big} />
        ))}
        <p className="text-xs text-mute">{t('job.weldingText')}</p>
      </section>
      {isGirth(project.part) && (
        <section className={part}>
          <h3 className="font-semibold">{t('job.clock')}</h3>
          <ValueField field="job.zero" big={big} />
          <ValueField field="job.turn" big={big} />
          <p className="text-xs text-mute">{t('job.clockText')}</p>
        </section>
      )}
      <section className={part}>
        <h3 className="font-semibold">{t('job.access')}</h3>
        {project.weld && <ValueField field="access.sides" big={big} />}
        <ValueField field="access.faces" big={big} />
        <Obstructions list={project.access.obstructions} />
      </section>
      <section className={part}>
        <h3 className="font-semibold">{t('job.time')}</h3>
        {TIME_FIELDS.map((f) => (
          <ValueField key={f} field={f} big={big} />
        ))}
        <p>
          {time === null
            ? t('job.noTime')
            : t('job.timeIs', { time: timeText(t, time, unit, i18n.language) })}
        </p>
        <p className="text-xs text-mute">{t('job.timeText')}</p>
      </section>
    </>
  );
}

function Codes({ codes }: { codes: string[] }) {
  const { t } = useTranslation();
  const [own, setOwn] = useState('');
  const add = (code: string) => {
    if (code && !codes.includes(code)) changeJob({ codes: [...codes, code] });
  };
  const full = codes.length >= MOST_CODES;
  return (
    <section className={part}>
      <h3 className="font-semibold">{t('job.codes')}</h3>
      <ul aria-label={t('job.codes')}>
        {codes.map((c, i) => {
          const known = CODES.find((x) => codeText(x) === c);
          return (
            <li key={c} className="flex items-start gap-2 border-b border-line py-1">
              <div className="min-w-0 flex-1">
                <bdi className="font-medium">{c}</bdi>
                {known && (
                  <p className="text-xs text-mute">
                    {known.title}.{' '}
                    <a
                      className="underline hover:text-ink"
                      href={known.link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t('job.codeSource', { date: known.date })}
                    </a>
                    {!known.edition && ` ${t('job.noEdition')}`}
                  </p>
                )}
              </div>
              <button
                className={button}
                aria-label={t('job.removeOne', { name: c })}
                onClick={() => changeJob({ codes: codes.toSpliced(i, 1) })}
              >
                {t('job.remove')}
              </button>
            </li>
          );
        })}
      </ul>
      <select
        aria-label={t('job.addCode')}
        disabled={full}
        className="mt-2 h-8 w-full rounded border border-line bg-field px-1 pointer-coarse:h-11 pointer-coarse:text-base"
        value=""
        onChange={(e) => add(e.target.value)}
      >
        <option value="">{t('job.addCode')}</option>
        {CODES.map((c) => (
          <option key={c.id} value={codeText(c)}>
            {codeText(c)}: {c.title}
          </option>
        ))}
      </select>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add(own.trim());
          setOwn('');
        }}
      >
        <input
          aria-label={t('job.ownCode')}
          placeholder={t('job.ownCode')}
          dir="auto"
          maxLength={120}
          className="h-8 min-w-0 flex-1 rounded border border-line bg-field px-1.5 pointer-coarse:h-11 pointer-coarse:text-base"
          value={own}
          onChange={(e) => setOwn(e.target.value)}
        />
        <button className={button} disabled={full || !own.trim()}>
          {t('job.add')}
        </button>
      </form>
      <p className="mt-1 text-xs text-mute">{t('job.codesText')}</p>
    </section>
  );
}

function Obstructions({ list }: { list: Obstruction[] }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const put = (obstructions: Obstruction[]) => {
    const problem = changeAccess({ obstructions });
    return problem && problemText(t, problem, unit);
  };
  const edit = (i: number, c: Partial<Obstruction>) =>
    put(list.map((o, j) => (j === i ? { ...o, ...c } : o)));
  return (
    <>
      <h4 className="mt-2 font-medium">{t('job.obstructions')}</h4>
      <p className="text-xs text-mute">{t('job.obstructionsText')}</p>
      {list.map((o, i) => (
        <fieldset key={i} className="border-b border-line py-1">
          <legend className="sr-only">{o.name}</legend>
          <TextField
            id={`obstruction-${i}`}
            label={t('job.obstructionName')}
            value={o.name}
            most={60}
            onChange={(name) => edit(i, { name })}
          />
          <Choice
            id={`obstruction-face-${i}`}
            label={t('field.access.face')}
            value={o.face}
            options={CHOICES['access.face'].map((f) => [f, t(`choice.access.face.${f}`)])}
            onChange={(face) => edit(i, { face: face as Obstruction['face'] })}
          />
          {(['from', 'to'] as const).map((k) => (
            <ValueBox
              key={k}
              label={t(`field.access.${k}`)}
              field={`access.${k}`}
              value={o[k]}
              onChange={(v) => edit(i, { [k]: v as number })}
            />
          ))}
          <button
            className={button}
            aria-label={t('job.removeOne', { name: o.name })}
            onClick={() => put(list.toSpliced(i, 1))}
          >
            {t('job.remove')}
          </button>
        </fieldset>
      ))}
      <button
        className={`${button} mt-2`}
        disabled={list.length >= MOST_OBSTRUCTIONS}
        onClick={() =>
          put([
            ...list,
            { name: t('job.newObstruction', { n: list.length + 1 }), face: 'top', from: 0.1, to: 0.12 },
          ])
        }
      >
        {t('job.addObstruction')}
      </button>
    </>
  );
}
