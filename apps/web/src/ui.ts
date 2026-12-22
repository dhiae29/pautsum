import type { DockviewApi } from 'dockview-react';
import type { RecordType, Unit } from '@ultrasim/core';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Section } from './store.ts';

/** The looks of the app. Each one is a list of tokens and sizes in styles.css. */
export const THEMES = ['dark', 'light', 'flow', 'dense'] as const;
export type Theme = (typeof THEMES)[number];

interface Prefs {
  unit: Unit;
  theme: Theme;
  noticeRead: boolean;
}

/** Choices of this person on this device. They are not part of a project, so undo and links leave them alone. */
export const usePrefs = create<Prefs>()(
  persist((): Prefs => ({ unit: 'mm', theme: 'dark', noticeRead: false }), {
    name: 'ultrasim-prefs',
    merge: (saved, start) => {
      const s = (saved ?? {}) as Partial<Prefs>;
      return {
        unit: s.unit === 'inch' ? 'inch' : start.unit,
        theme: THEMES.includes(s.theme as Theme) ? (s.theme as Theme) : start.theme,
        noticeRead: s.noticeRead === true,
      };
    },
  }),
);

const applyTheme = (p: Prefs) => void (document.documentElement.dataset.theme = p.theme);
applyTheme(usePrefs.getState());
usePrefs.subscribe(applyTheme);

interface Ui {
  selected: Section;
  /** Tablet: the checks are shown instead of the fields. */
  checks: boolean;
  dialog:
    'commands' | 'projects' | 'library' | 'templates' | 'checklist' | 'lessons' | 'help' | 'compare' | null;
  /** The table of the library that is open. */
  library: RecordType;
  message: { text: string; bad: boolean } | null;
  dock: DockviewApi | null;
  /** The beam of the active group that is drawn thick, counted from 0. */
  beam: number;
  /** What lies over the drawing. */
  show: { beams: boolean; coverage: boolean; field: boolean; echoes: boolean };
  /** Place of the probe along the weld, counted from the start of the scan. null: its middle. */
  place: number | null;
  /** Two marks along the sound path, metres. */
  marks: [number, number] | null;
  /** The scan beside the A-scan. */
  scan: 'sector' | 'along' | 'top' | 'side';
  /** Counts requests to fit the drawing. */
  fit: number;
  /** The TFM panel: what it shows, the target of its maps, and the group beside it. */
  tfm: {
    show: 'picture' | 'sets' | 'sensitivity' | 'spot';
    flat: boolean;
    angle: number;
    compare: number | null;
  };
}

export const useUi = create<Ui>()(() => ({
  selected: 'weld',
  checks: false,
  dialog: null,
  library: 'probe',
  message: null,
  dock: null,
  beam: 0,
  show: { beams: true, coverage: true, field: false, echoes: false },
  place: null,
  marks: null,
  scan: 'sector',
  fit: 0,
  tfm: { show: 'picture', flat: false, angle: 90, compare: null },
}));

export const say = (text: string, bad = false) => useUi.setState({ message: { text, bad } });

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const m = matchMedia(query);
      m.addEventListener('change', changed);
      return () => m.removeEventListener('change', changed);
    },
    () => matchMedia(query).matches,
  );
}
