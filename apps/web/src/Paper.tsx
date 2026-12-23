import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

/** What is printed while the window is open: this, and not the report of the project. */
export function Paper({ title, children }: { title: string; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  return createPortal(
    <article data-paper="" className="report">
      <h1>{title}</h1>
      <p>
        {t('report.date')}: {new Date().toLocaleDateString(i18n.language, { numberingSystem: 'latn' })}
      </p>
      <p className="notice">{t('app.notice')}</p>
      {children}
      <p className="notice">
        {t('report.app')}. {t('app.notice')}
      </p>
    </article>,
    document.body,
  );
}
