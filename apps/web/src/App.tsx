import { Direction } from 'radix-ui';
import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, type Layout } from './Bar.tsx';
import { startShortcuts, type Command } from './commands.ts';
import { Phone, Tablet } from './Compact.tsx';
import { CommandWindow, Message, ProjectsWindow, TemplateWindow, Welcome } from './windows/Dialogs.tsx';
import { direction } from './i18n/index.ts';
import { Report } from './Report.tsx';
import { Checklist } from './windows/Checklist.tsx';
import { Help } from './windows/Help.tsx';
import { ExamWindow } from './windows/ExamWindow.tsx';
import { Glossary } from './windows/Glossary.tsx';
import { LanguageWindow } from './windows/LanguageWindow.tsx';
import { Lessons } from './windows/Lessons.tsx';
import { Questions } from './windows/Questions.tsx';
import { Wizard } from './windows/Wizard.tsx';
import { useMedia, useUi, type DialogName } from './ui.ts';
import { UnitsWindow } from './windows/UnitsWindow.tsx';
import { WedgeWindow } from './windows/WedgeWindow.tsx';

// The dock is the desk layout only: phones and tablets do not download it.
const Dock = lazy(() => import('./Dock.tsx').then((m) => ({ default: m.Dock })));
// Large windows that open rarely load on first use.
const BeamWindow = lazy(() => import('./windows/BeamWindow.tsx').then((m) => ({ default: m.BeamWindow })));
const BlocksWindow = lazy(() =>
  import('./windows/BlocksWindow.tsx').then((m) => ({ default: m.BlocksWindow })),
);
const Compare = lazy(() => import('./windows/Compare.tsx').then((m) => ({ default: m.Compare })));
const LibraryWindow = lazy(() =>
  import('./windows/LibraryWindow.tsx').then((m) => ({ default: m.LibraryWindow })),
);
const PodWindow = lazy(() => import('./windows/PodWindow.tsx').then((m) => ({ default: m.PodWindow })));
const StlWindow = lazy(() => import('./windows/StlWindow.tsx').then((m) => ({ default: m.StlWindow })));

/** Only the window that is open is mounted. The command window is not here: a chosen command runs after it closes. */
const WINDOWS: Record<Exclude<DialogName, 'commands'>, ComponentType> = {
  projects: ProjectsWindow,
  library: LibraryWindow,
  templates: TemplateWindow,
  checklist: Checklist,
  lessons: Lessons,
  help: Help,
  compare: Compare,
  beam3d: BeamWindow,
  units: UnitsWindow,
  blocks: BlocksWindow,
  wedge: WedgeWindow,
  wizard: Wizard,
  exam: ExamWindow,
  questions: Questions,
  language: LanguageWindow,
  glossary: Glossary,
  stl: StlWindow,
  pod: PodWindow,
};

const allows = (layout: Layout) => (c: Command) =>
  (!c.dock || layout === 'desk') && (!c.edit || layout !== 'phone');

export function App() {
  const { t } = useTranslation();
  const dialog = useUi((s) => s.dialog);
  const OpenWindow = dialog && dialog !== 'commands' ? WINDOWS[dialog] : null;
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
      <Message />
      <Welcome />
      {/* Not a window: it waits for the print event and must have the page ready at once, so it is always there. */}
      <Report />
      {OpenWindow && (
        <Suspense fallback={null}>
          <OpenWindow />
        </Suspense>
      )}
    </Direction.Provider>
  );
}
