import type { Project, ReportSection, ReportTemplate } from '@ultrasim/core';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import i18n, { directionOf, language as pageLanguage, named, reportLanguage } from './i18n/index.ts';
import { picture, REPORT_PICTURE } from './exports.ts';
import { useCoverage } from './workers/plan.ts';
import { reportOf, type ReportBlock } from './reportData.ts';
import { templateOf, useTemplates } from './reportTemplates.ts';
import { useProject } from './store.ts';
import { usePrefs, useUi } from './ui.ts';

interface PageOf {
  src: string;
  project: Project;
  template: ReportTemplate;
}

/** The printed page. It is built only when the browser is about to print. */
export function Report() {
  const [page, setPage] = useState<PageOf | null>(null);
  useEffect(() => {
    const before = () => {
      // That window has a page of its own.
      if (useUi.getState().dialog === 'blocks') return;
      const { project } = useProject.getState();
      const src = picture(
        project,
        ...REPORT_PICTURE,
        i18n.getFixedT(reportLanguage()),
        reportLanguage(),
      ).toDataURL();
      // The browser takes its picture right after this event, so the page must be ready when it returns.
      flushSync(() => setPage({ src, project, template: templateOf(useTemplates.getState()) }));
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

function Page({ src, project, template }: PageOf) {
  const language = reportLanguage();
  const t = i18n.getFixedT(language);
  const unit = usePrefs((s) => s.unit);
  const result = useCoverage.getState();
  const coverage = result.of === project ? result.coverage : null;
  const { title, date, reviewer, blocks, notes } = reportOf(project, coverage, t, unit, language, (n) =>
    named(n, language),
  );
  const has = (section: ReportSection) => template.sections.includes(section);
  const line = '______________________';
  const signed = (['by', 'checked'] as const).filter((f) => template.fields.includes(f));
  return (
    <article
      data-paper=""
      className="report"
      lang={language}
      // The mirrored page of the layout test keeps its direction.
      dir={language === pageLanguage ? undefined : directionOf(language)}
    >
      {template.logo && <img className="logo" src={template.logo} alt="" />}
      <h1>{title}</h1>
      {template.fields.includes('date') && (
        <p>
          {t('report.date')}: {date}
        </p>
      )}
      {signed.length > 0 && <p>{signed.map((f) => `${t(`report.${f}`)}: ${line}`).join(' ')}</p>}
      {template.fields.includes('reviewed') && (
        <p>
          {t('report.reviewed')}: {reviewer || line}
        </p>
      )}
      <p className="notice">{t('app.notice')}</p>
      {template.pictures.includes('section') && <img src={src} alt={t('panel.section')} />}
      <p>{t('report.model')}</p>
      <div className="blocks">
        {blocks
          .filter((b) => has(b.section))
          .map((b, i) => (
            <Block key={i} {...b} />
          ))}
      </div>
      {has('notes') && (
        <>
          <h2>{t('report.notes')}</h2>
          {notes.length === 0 && <p>{t('report.noNotes')}</p>}
          <ul>
            {notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </>
      )}
      <p className="notice">
        {t('report.app')}. {t('app.notice')}
      </p>
    </article>
  );
}

function Block({ title, name, rows }: ReportBlock) {
  return (
    <section>
      <h2>{title}</h2>
      {name && <p>{name}</p>}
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
