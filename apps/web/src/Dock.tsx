import {
  DockviewDefaultTab,
  DockviewReact,
  type DockviewApi,
  type IDockviewPanelProps,
} from 'dockview-react';
import { lazy, Suspense, type FunctionComponent } from 'react';
import i18n, { direction } from './i18n/index.ts';
import { ChecksPanel, PropertiesPanel, StepsPanel } from './panels/panels.tsx';
import { SectionView } from './panels/SectionView.tsx';
import { SignalsPanel } from './panels/SignalsPanel.tsx';
import { defaultLayout } from './dockLayout.ts';
import { useUi } from './ui.ts';
import { WavePanel } from './panels/WavePanel.tsx';

const rtl = direction === 'rtl';
const SAVED = `ultrasim-layout-4${rtl ? '-rtl' : ''}`;

// The dock itself always runs left to right, because its drag maths does. The default layout is mirrored instead,
// and the words inside the panels follow the language.
const inLanguage = (Panel: FunctionComponent): FunctionComponent<IDockviewPanelProps> =>
  function InLanguage() {
    return (
      <div dir={direction} className="h-full">
        <Panel />
      </div>
    );
  };

// The 3D library is large. It loads when the view is opened.
const SpaceView = lazy(() => import('./panels/SpaceView.tsx'));
const components = {
  project: inLanguage(StepsPanel),
  section: inLanguage(SectionView),
  space: inLanguage(() => (
    <Suspense fallback={<p className="p-3 text-mute">{i18n.t('space.loading')}</p>}>
      <SpaceView />
    </Suspense>
  )),
  properties: inLanguage(PropertiesPanel),
  checks: inLanguage(ChecksPanel),
  signals: inLanguage(SignalsPanel),
  wave: inLanguage(WavePanel),
};
const Tab: typeof DockviewDefaultTab = (p) => <DockviewDefaultTab {...p} hideClose />;
const THEME = { name: 'ultrasim', className: 'dock' };

function start(api: DockviewApi) {
  try {
    const saved = localStorage.getItem(SAVED);
    if (saved) api.fromJSON(JSON.parse(saved));
  } catch {
    // A damaged layout is replaced below.
  }
  if (Object.keys(components).some((id) => !api.getPanel(id))) {
    api.clear();
    defaultLayout(api);
  }
  let timer = 0;
  api.onDidLayoutChange(() => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      try {
        // It is empty for a moment after a reset, and when the window becomes a tablet layout.
        if (api.panels.length) localStorage.setItem(SAVED, JSON.stringify(api.toJSON()));
      } catch {
        // No storage: the layout lasts until the page closes.
      }
    }, 200);
  });
  useUi.setState({ dock: api });
}

export function Dock() {
  return (
    <div dir="ltr" className="h-full">
      <DockviewReact
        theme={THEME}
        components={components}
        defaultTabComponent={Tab}
        disableFloatingGroups
        // The drag and drop of the browser itself is not reliable in every Safari.
        dndStrategy="pointer"
        announcements={false}
        onReady={(e) => start(e.api)}
      />
    </div>
  );
}
