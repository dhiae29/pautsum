import { Dialog } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { Window, plain } from './Dialogs.tsx';
import { useUi } from '../ui.ts';

/** What the app is, what it is not, where the data is, and its limits. Texts only; no outside links. */
export function Help() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'help');
  return (
    <Window
      open={open}
      className="top-[4vh] !w-[min(44rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('help.title')}</Dialog.Title>}
    >
      <div className="mt-3 space-y-3 text-base">
        <p>{t('help.about')}</p>
        <p className="font-medium">{t('help.purpose')}</p>
        <p>{t('help.start')}</p>
        <p>{t('help.data')}</p>
        <p>{t('help.tools')}</p>
        <p className="text-mute">{t('help.limits')}</p>
        <p className="text-mute">{t('help.languages')}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={plain} onClick={() => useUi.setState({ dialog: 'lessons' })}>
          {t('help.openLessons')}
        </button>
        <button type="button" className={plain} onClick={() => useUi.setState({ dialog: 'questions' })}>
          {t('command.questions')}
        </button>
        <button type="button" className={plain} onClick={() => useUi.setState({ dialog: 'checklist' })}>
          {t('help.openChecklist')}
        </button>
        <a className={`${plain} inline-flex items-center`} href="?about">
          {t('help.about_page')}
        </a>
      </div>
    </Window>
  );
}
