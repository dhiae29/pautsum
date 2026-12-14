import { Direction } from 'radix-ui';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, type Layout } from './Bar.tsx';
import { startShortcuts, type Command } from './commands.ts';
import { Phone, Tablet } from './Compact.tsx';
import { CommandWindow, Message, ProjectsWindow, TemplateWindow, Welcome } from './Dialogs.tsx';
import { Dock } from './Dock.tsx';
import { direction } from './i18n/index.ts';
import { LibraryWindow } from './LibraryWindow.tsx';
import { Report } from './Report.tsx';
import { useMedia } from './ui.ts';

const allows = (layout: Layout) => (c: Command) =>
  (!c.dock || layout === 'desk') && (!c.edit || layout !== 'phone');

export function App() {
  const { t } = useTranslation();
  // A phone on its side is wide but not high.
  const small = useMedia('(max-width: 699px), (max-height: 479px) and (pointer: coarse)');
  const touch = useMedia('(max-width: 1023px), (pointer: coarse)');
  const layout: Layout = small ? 'phone' : touch ? 'tablet' : 'desk';
  useEffect(() => startShortcuts(allows(layout)), [layout]);

  return (
    <Direction.Provider dir={direction}>
      <div className="screen flex h-full flex-col">
        <Bar layout={layout} />
        <main className="min-h-0 flex-1">
          {layout === 'desk' ? <Dock /> : layout === 'tablet' ? <Tablet /> : <Phone />}
        </main>
        <footer className="flex flex-wrap justify-between gap-x-6 border-t border-line bg-panel px-3 py-1 text-xs text-mute">
          <span>{t('app.model')}</span>
          <span>{t('app.notice')}</span>
        </footer>
      </div>
      <CommandWindow allowed={allows(layout)} />
      <ProjectsWindow />
      <LibraryWindow />
      <TemplateWindow />
      <Message />
      <Welcome />
      <Report />
    </Direction.Provider>
  );
}
