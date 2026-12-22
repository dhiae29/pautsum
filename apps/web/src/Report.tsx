import type { Project } from '@ultrasim/core';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { picture } from './exports.ts';
import { useCoverage } from './plan.ts';
import { reportOf, type ReportBlock } from './reportData.ts';
import { useProject } from './store.ts';
import { usePrefs } from './ui.ts';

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

function Page({ src, project }: { src: string; project: Project }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const result = useCoverage.getState();
  const coverage = result.of === project ? result.coverage : null;
  const { title, date, blocks, notes } = reportOf(project, coverage, t, unit, i18n.language);
  return (
    <article data-paper="" className="report">
      <h1>{title}</h1>
      <p>
        {t('report.date')}: {date}
      </p>
      <p>
        {t('report.by')}: ______________________ {t('report.checked')}: ______________________
      </p>
      <p className="notice">{t('app.notice')}</p>
      <img src={src} alt={t('panel.section')} />
      <p>{t('report.model')}</p>
      <div className="blocks">
        {blocks.map((b, i) => (
          <Block key={i} {...b} />
        ))}
      </div>
      <h2>{t('report.notes')}</h2>
      {notes.length === 0 && <p>{t('report.noNotes')}</p>}
      <ul>
        {notes.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ul>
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
