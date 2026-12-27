import { Dialog } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { plain, Window } from './Dialogs.tsx';
import { language, LANGUAGES, setLanguage, type Language } from '../i18n/index.ts';
import { useUi } from '../ui.ts';

/** Every language under its own name, so it is found from any other one. */
export function LanguageButtons() {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('language.title')} className="flex flex-wrap gap-2">
      {(Object.keys(LANGUAGES) as Language[]).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === language}
          onClick={() => l !== language && setLanguage(l)}
          className={`${plain} aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink`}
        >
          {LANGUAGES[l]}
        </button>
      ))}
    </div>
  );
}

export function LanguageWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'language');
  return (
    <Window
      open={open}
      className="top-[12vh]"
      title={<Dialog.Title className="mb-3 text-lg font-semibold">{t('language.title')}</Dialog.Title>}
    >
      <LanguageButtons />
      <p className="mt-3">{t('language.draft')}</p>
      <p className="mt-2 text-mute">{t('language.text')}</p>
    </Window>
  );
}
