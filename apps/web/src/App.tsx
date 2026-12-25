import { Direction } from 'radix-ui';
import { lazy, Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, type Layout } from './Bar.tsx';
import { startShortcuts, type Command } from './commands.ts';
import { Phone, Tablet } from './Compact.tsx';
import { CommandWindow, Message, ProjectsWindow, TemplateWindow, Welcome } from './Dialogs.tsx';
import { direction } from './i18n/index.ts';
import { Report } from './Report.tsx';
import { Checklist } from './Checklist.tsx';
import { BeamWindow } from './BeamWindow.tsx';
import { PodWindow } from './PodWindow.tsx';
import { StlWindow } from './StlWindow.tsx';
import { Compare } from './Compare.tsx';
import { Help } from './Help.tsx';
import { ExamWindow } from './ExamWindow.tsx';
import { Glossary } from './Glossary.tsx';
import { LanguageWindow } from './LanguageWindow.tsx';
import { Lessons } from './Lessons.tsx';
import { Questions } from './Questions.tsx';
import { Wizard } from './Wizard.tsx';
import { useMedia, useUi } from './ui.ts';
import { UnitsWindow } from './UnitsWindow.tsx';
import { WedgeWindow } from './WedgeWindow.tsx';

// The library is large and opens rarely: it loads on first use.
// The dock is the desk layout only: phones and tablets do not download it.
const Dock = lazy(() => import('./Dock.tsx').then((m) => ({ default: m.Dock })));
const BlocksWindow = lazy(() => import('./BlocksWindow.tsx').then((m) => ({ default: m.BlocksWindow })));
const LibraryWindow = lazy(() => import('./LibraryWindow.tsx').then((m) => ({ default: m.LibraryWindow })));

const allows = (layout: Layout) => (c: Command) =>
  (!c.dock || layout === 'desk') && (!c.edit || layout !== 'phone');

export function App() {
  const { t } = useTranslation();
  const blocksOpen = useUi((s) => s.dialog === 'blocks');
  const libraryOpen = useUi((s) => s.dialog === 'library');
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
          {layout === 'desk' ? (
            <Suspense fallback={null}>
              <Dock />
            </Suspense>
          ) : layout === 'tablet' ? (
            <Tablet />
          ) : (
            <Phone />
          )}
        </main>
        <footer className="flex flex-wrap justify-between gap-x-6 border-t border-line bg-panel px-3 py-1 text-xs text-mute">
          <span>{t('app.model')}</span>
          <span>{t('app.notice')}</span>
        </footer>
      </div>
      <CommandWindow allowed={allows(layout)} />
      <ProjectsWindow />
      {libraryOpen && (
        <Suspense fallback={null}>
          <LibraryWindow />
        </Suspense>
      )}
      <TemplateWindow />
      <Message />
      <Welcome />
      <Report />
      <Checklist />
      <Compare />
      <BeamWindow />
      <Lessons />
      <Questions />
      <Glossary />
      <LanguageWindow />
      <ExamWindow />
      <Wizard />
      <Help />
      <UnitsWindow />
      <WedgeWindow />
      <StlWindow />
      <PodWindow />
      {blocksOpen && (
        <Suspense fallback={null}>
          <BlocksWindow />
        </Suspense>
      )}
    </Direction.Provider>
  );
}
