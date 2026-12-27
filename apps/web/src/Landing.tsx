import { LanguageButtons } from './windows/LanguageWindow.tsx';
import { useTranslation } from 'react-i18next';

/** The public page, at ?about. No planner is started here, so it works without loading the app. */
export function Landing() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-base leading-relaxed">
      <LanguageButtons />
      <h1 className="text-xl font-semibold">{t('landing.title')}</h1>
      <p className="text-lg">{t('landing.tagline')}</p>
      <p>{t('landing.what')}</p>
      <ul className="list-disc space-y-1 ps-6">
        <li>{t('landing.free')}</li>
        <li>{t('landing.private')}</li>
        <li>{t('landing.languages')}</li>
      </ul>
      <p className="text-mute">{t('landing.limits')}</p>
      <a
        href="./"
        className="inline-flex min-h-9 items-center rounded bg-accent px-4 font-medium text-accent-ink pointer-coarse:min-h-11"
      >
        {t('landing.open')}
      </a>
    </main>
  );
}
