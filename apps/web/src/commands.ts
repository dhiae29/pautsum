import type { DockviewApi } from 'dockview-react';
import { defaultProject } from '@ultrasim/core';
import { resetLayout, applyLayout } from './dockLayout.ts';
import { savePicture } from './exports.ts';
import i18n from './i18n/index.ts';
import { importDxf } from './library.ts';
import { copyLink, newProject, openFile, saveFile } from './projects.ts';
import { openStl } from './StlWindow.tsx';
import { useProject } from './store.ts';
import { PALETTES } from '@ultrasim/render';
import { setUnits, THEMES, usePrefs, useUi, say } from './ui.ts';

const PANELS = ['project', 'section', 'space', 'properties', 'checks', 'signals', 'wave'] as const;

export interface Command {
  id: string;
  label: string;
  run: () => void;
  /** Letter pressed with Ctrl, or Cmd on a Mac. "shift+z" needs Shift too. */
  key?: string;
  /** Needs the dock, so it is not offered on a tablet or phone. */
  dock?: boolean;
  /** Changes the project, so it is not offered on a phone. */
  edit?: boolean;
}

const t = i18n.t;

/** The panels load a moment after the page. A command given before that waits for them, or it would be lost. */
function inDock(run: (dock: DockviewApi) => void) {
  const { dock } = useUi.getState();
  if (dock) return run(dock);
  const stop = useUi.subscribe((s) => {
    if (!s.dock) return;
    stop();
    run(s.dock);
  });
}

const resize = (by: number) =>
  inDock(({ activeGroup: group }) => group?.api.setSize({ width: Math.max(160, group.api.width + by) }));

/** One list for the menus, the command window and the shortcuts. */
export const COMMANDS = {
  new: {
    label: t('command.new'),
    run: () => void newProject(defaultProject(t('newName'))),
    edit: true,
  },
  template: {
    label: t('command.template'),
    run: () => useUi.setState({ dialog: 'templates' }),
    edit: true,
  },
  wizard: {
    label: t('command.wizard'),
    run: () => useUi.setState({ dialog: 'wizard', wizard: 'part' }),
    edit: true,
  },
  projects: { label: t('command.projects'), run: () => useUi.setState({ dialog: 'projects' }) },
  open: { label: t('command.open'), run: openFile, key: 'o' },
  save: { label: t('command.save'), run: saveFile, key: 's' },
  dxf: { label: t('command.dxf'), run: importDxf, edit: true },
  stl: { label: t('command.stl'), run: openStl, edit: true },
  pod: { label: t('command.pod'), run: () => useUi.setState({ dialog: 'pod' }) },
  checklist: { label: t('command.checklist'), run: () => useUi.setState({ dialog: 'checklist' }) },
  beam3d: { label: t('beam3d.title'), run: () => useUi.setState({ dialog: 'beam3d' }) },
  compare: { label: t('command.compare'), run: () => useUi.setState({ dialog: 'compare' }) },
  lessons: { label: t('command.lessons'), run: () => useUi.setState({ dialog: 'lessons' }) },
  questions: { label: t('command.questions'), run: () => useUi.setState({ dialog: 'questions' }) },
  exam: { label: t('command.exam'), run: () => useUi.setState({ dialog: 'exam' }), edit: true },
  help: { label: t('command.help'), run: () => useUi.setState({ dialog: 'help' }) },
  library: {
    label: t('command.library'),
    run: () => useUi.setState({ dialog: 'library' }),
    edit: true,
  },
  link: { label: t('command.link'), run: () => void copyLink() },
  undo: { label: t('command.undo'), run: () => useProject.getState().undo(), key: 'z', edit: true },
  redo: { label: t('command.redo'), run: () => useProject.getState().redo(), key: 'shift+z', edit: true },
  unit: {
    label: t('command.unit'),
    run: () => {
      const { profile, own } = usePrefs.getState();
      setUnits(profile === 'metric' ? 'us' : profile === 'us' && own ? 'own' : 'metric');
    },
  },
  blocks: { label: t('command.blocks'), run: () => useUi.setState({ dialog: 'blocks' }) },
  wedge: { label: t('command.wedge'), run: () => useUi.setState({ dialog: 'wedge' }) },
  // The word in every language: a person who cannot read this one must find it.
  language: {
    label: [...new Set([t('language.title'), 'Language', 'Langue', 'اللغة'])].join(' · '),
    run: () => useUi.setState({ dialog: 'language' }),
  },
  glossary: { label: t('glossary.title'), run: () => useUi.setState({ dialog: 'glossary' }) },
  units: { label: t('command.units'), run: () => useUi.setState({ dialog: 'units' }) },
  theme: {
    label: t('command.theme'),
    run: () => {
      const { theme } = usePrefs.getState();
      const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] ?? 'dark';
      usePrefs.setState({ theme: next });
      say(t('theme.now', { name: t(`theme.${next}`) }));
    },
  },
  palette: {
    label: t('command.palette'),
    run: () => {
      const { palette } = usePrefs.getState();
      const next = PALETTES[(PALETTES.indexOf(palette) + 1) % PALETTES.length] ?? 'rainbow';
      usePrefs.setState({ palette: next });
      say(t('palette.now', { name: t(`palette.${next}`) }));
    },
  },
  fit: { label: t('command.fit'), run: () => useUi.setState((s) => ({ fit: s.fit + 1 })) },
  selectPart: {
    label: t('command.selectPart'),
    run: () => useUi.setState({ selected: 'part', checks: false }),
    edit: true,
  },
  selectWeld: {
    label: t('command.selectWeld'),
    run: () => useUi.setState({ selected: 'weld', checks: false }),
    edit: true,
  },
  selectMaterial: {
    label: t('command.selectMaterial'),
    run: () => useUi.setState({ selected: 'material', checks: false }),
    edit: true,
  },
  selectProbe: {
    label: t('command.selectProbe'),
    run: () => useUi.setState({ selected: 'probe', checks: false }),
    edit: true,
  },
  selectGroup: {
    label: t('command.selectGroup'),
    run: () => useUi.setState({ selected: 'group', checks: false }),
    edit: true,
  },
  selectCoverage: {
    label: t('command.selectCoverage'),
    run: () => useUi.setState({ selected: 'coverage', checks: false }),
    edit: true,
  },
  selectFlaws: {
    label: t('command.selectFlaws'),
    run: () => useUi.setState({ selected: 'flaws', checks: false }),
    edit: true,
  },
  selectSignals: {
    label: t('command.selectSignals'),
    run: () => useUi.setState({ selected: 'signals', checks: false }),
    edit: true,
  },
  selectReport: {
    label: t('command.selectReport'),
    run: () => useUi.setState({ selected: 'report', checks: false }),
    edit: true,
  },
  print: { label: t('command.print'), run: () => print(), key: 'p' },
  picture: { label: t('command.picture'), run: savePicture },
  wider: { label: t('command.wider'), run: () => resize(40), dock: true },
  narrower: { label: t('command.narrower'), run: () => resize(-40), dock: true },
  reset: { label: t('command.reset'), run: () => inDock(resetLayout), dock: true },
  layoutAnalyse: {
    label: t('command.layoutAnalyse'),
    run: () => inDock(() => applyLayout('analyse')),
    dock: true,
  },
  layoutTfm: { label: t('command.layoutTfm'), run: () => inDock(() => applyLayout('tfm')), dock: true },
  layoutTeach: { label: t('command.layoutTeach'), run: () => inDock(() => applyLayout('teach')), dock: true },
} satisfies Record<string, Omit<Command, 'id'>>;

export const commandList = (): Command[] => [
  ...Object.entries(COMMANDS).map(([id, c]) => ({ id, ...c })),
  ...PANELS.map((p) => ({
    id: `go-${p}`,
    label: t('command.goTo', { panel: t(`panel.${p}`) }),
    dock: true,
    run: () =>
      inDock((dock) => {
        const panel = dock.getPanel(p);
        panel?.api.setActive();
        panel?.focus();
      }),
  })),
];

const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
export const keyText = (key: string) => {
  const parts = key.split('+').map((k) => (k === 'shift' ? (mac ? '⇧' : 'Shift') : k.toUpperCase()));
  return [mac ? '⌘' : 'Ctrl', ...parts].join(' ');
};

/** Shortcuts. `allowed` leaves out what the present layout does not offer. */
export function startShortcuts(allowed: (c: Command) => boolean) {
  const down = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    // On an Arabic or Russian keyboard `key` is not a Latin letter. Then the place of the key counts.
    const letter = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code.replace('Key', '').toLowerCase();
    const key = letter === 'y' ? 'shift+z' : (e.shiftKey ? 'shift+' : '') + letter;
    if (!usePrefs.getState().noticeRead) return;
    const { dialog } = useUi.getState();
    if (key === 'k') {
      e.preventDefault();
      if (!dialog || dialog === 'commands') useUi.setState({ dialog: dialog ? null : 'commands' });
      return;
    }
    const command = commandList().find((c) => c.key === key);
    if (!command || dialog || !allowed(command)) return;
    // Text that is still being typed has its own undo.
    if (command.edit && e.target instanceof HTMLElement && e.target.dataset.typing) return;
    e.preventDefault();
    command.run();
  };
  addEventListener('keydown', down);
  return () => removeEventListener('keydown', down);
}
