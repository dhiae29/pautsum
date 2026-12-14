import type { Project } from '@ultrasim/core';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { picture } from './exports.ts';
import { factsOf } from './facts.ts';
import { noteText, notesOf } from './notes.ts';
import { plansOf, useCoverage } from './plan.ts';
import { fieldsOf, getField, useProject, type Section } from './store.ts';
import { usePrefs } from './ui.ts';
import { factText, percent, valueText } from './words.ts';

/** The printed page. It is built only when the browser is about to print. */
export function Report() {
  const [page, setPage] = useState<{ src: string; project: Project } | null>(null);
  useEffect(() => {
    const before = () => {
      const { project } = useProject.getState();
      const src = picture(project, 960, 460).toDataURL();
      // The browser takes its picture right after this event, so the page must be ready when it returns.
      flushSync(() => setPage({ src, project }));
    };
    const after = () => setPage(null);
    addEventListener('beforeprint', before);
    addEventListener('afterprint', after);
    return () => {
      removeEventListener('beforeprint', before);
      removeEventListener('afterprint', after);
    };
  }, []);
  return page && <Page {...page} />;
}

type Rows = [name: string, value: string][];

function Page({ src, project }: { src: string; project: Project }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const result = useCoverage.getState();
  const coverage = result.of === project ? result.coverage : null;
  const plans = plansOf(project);
  const notes = notesOf(project, plans, coverage);
  const values = (section: Section, index?: number): Rows =>
    fieldsOf(project, section, index).map((f) => [
      t(`field.${f}` as 'field.weld.haz'),
      valueText(t, f, getField(project, f, index), unit),
    ]);
  const { part, weld, material, groups, flaws } = project;
  return (
    <article data-paper="" className="report">
      <h1>
        {t('report.heading')}: {project.name}
      </h1>
      <p>
        {t('report.date')}:{' '}
        {new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date())}
      </p>
      <p>
        {t('report.by')}: ______________________ {t('report.checked')}: ______________________
      </p>
      <p className="notice">{t('app.notice')}</p>
      <img src={src} alt={t('panel.section')} />
      <p>{t('report.model')}</p>
      <div className="blocks">
        <Block title={t('report.component')} name={t(`part.${part.kind}`)} rows={values('part')} />
        <Block
          title={t('report.weld')}
          name={weld ? t(`part.${weld.kind}`) : t('step.noWeld')}
          rows={values('weld')}
        />
        <Block title={t('report.material')} name={material.name} rows={values('material')} />
        {groups.map((g, i) => (
          <Block
            key={i}
            title={t('report.group', { name: g.name })}
            name={[g.probe?.name, g.wedge?.name].filter(Boolean).join(', ')}
            rows={[
              ...values('group', i),
              ...values('probe', i),
              ...factsOf(project, g, plans[i] as (typeof plans)[number], 0).map((f): Rows[number] => [
                t(`explain.${f.id}.name`),
                factText(f.value, f.as, unit, i18n.language),
              ]),
            ]}
          />
        ))}
        {flaws.map((f, i) => (
          <Block
            key={i}
            title={t('flaw.ofFlaw', { name: f.name })}
            name={t(`choice.flaw.kind.${f.kind}`)}
            rows={values('flaws', i)}
          />
        ))}
        {coverage && (
          <Block
            title={t('report.coverage')}
            name={t('coverage.meaning')}
            rows={[
              [t('coverage.weld'), percent(coverage.weld)],
              ...(coverage.haz === null ? [] : ([[t('coverage.haz'), percent(coverage.haz)]] as Rows)),
            ]}
          />
        )}
      </div>
      <h2>{t('report.notes')}</h2>
      {notes.length === 0 && <p>{t('report.noNotes')}</p>}
      <ul>
        {notes.map((n, i) => {
          const { title, text, group } = noteText(t, n, project, unit, i18n.language);
          return (
            <li key={i}>
              {group && `${group}: `}
              {title}. {text}
            </li>
          );
        })}
      </ul>
      <p className="notice">
        {t('report.app')}. {t('app.notice')}
      </p>
    </article>
  );
}

function Block({ title, name, rows }: { title: string; name: string; rows: Rows }) {
  return (
    <section>
      <h2>{title}</h2>
      <p>{name}</p>
      <table>
        <tbody>
          {rows.map(([k, v], i) => (
            <tr key={i}>
              <th scope="row">{k}</th>
              <td dir="ltr">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
