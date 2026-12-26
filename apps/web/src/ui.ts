import type { DockviewApi } from 'dockview-react';
import {
  METRIC,
  readStl,
  readUnits,
  US,
  type Drop,
  type Mesh,
  type RecordType,
  type Units,
} from '@ultrasim/core';
import { PALETTES, setPalette, type Palette } from '@ultrasim/render';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { pickFile } from './files.ts';
import i18n from './i18n/index.ts';
import type { Section } from './store.ts';

/** The looks of the app. Each one is a list of tokens and sizes in styles.css. */
export const THEMES = ['dark', 'light', 'flow', 'dense'] as const;
export type Theme = (typeof THEMES)[number];

export const PROFILES = ['metric', 'us', 'own'] as const;
export type Profile = (typeof PROFILES)[number];

/** What the sound path axis of the signals counts. */
export const AXES = ['path', 'depth', 'time'] as const;
export type PathAxis = (typeof AXES)[number];

interface Prefs {
  profile: Profile;
  /** The list of the user, or null when none was made. */
  own: Units | null;
  /** The units of the profile. */
  unit: Units;
  theme: Theme;
  /** Colours of the echo heights. */
  palette: Palette;
  axis: PathAxis;
  noticeRead: boolean;
}

/** An own profile that was never made starts as metric. */
const unitsOf = (profile: Profile, own: Units | null) => ({
  profile,
  own,
  unit: profile === 'us' ? US : profile === 'own' ? (own ?? METRIC) : METRIC,
});

/** Choices of this person on this device. They are not part of a project, so undo and links leave them alone. */
export const usePrefs = create<Prefs>()(
  persist(
    (): Prefs => ({
      profile: 'metric',
      own: null,
      unit: METRIC,
      theme: 'dark',
      palette: 'rainbow',
      axis: 'path',
      noticeRead: false,
    }),
    {
      name: 'ultrasim-prefs',
      merge: (saved, start) => {
        const s = (saved ?? {}) as Partial<Omit<Prefs, 'unit'>> & { unit?: unknown };
        const own = s.own ? readUnits(s.own) : null;
        // Before the profiles, the saved unit was the word mm or inch.
        const profile = s.unit === 'inch' ? 'us' : (PROFILES.find((p) => p === s.profile) ?? start.profile);
        return {
          ...unitsOf(profile, own),
          theme: THEMES.includes(s.theme as Theme) ? (s.theme as Theme) : start.theme,
          palette: PALETTES.find((p) => p === s.palette) ?? start.palette,
          axis: AXES.find((a) => a === s.axis) ?? start.axis,
          noticeRead: s.noticeRead === true,
        };
      },
    },
  ),
);

/** Without a list, the own profile starts from the units on the screen. */
export function setUnits(profile: Profile, own?: Units) {
  usePrefs.setState((s) => unitsOf(profile, own ?? s.own ?? (profile === 'own' ? s.unit : null)));
}

const applyTheme = (p: Prefs) => {
  document.documentElement.dataset.theme = p.theme;
  setPalette(p.palette);
};
applyTheme(usePrefs.getState());
usePrefs.subscribe(applyTheme);

/** The windows that open over the screen. */
export type DialogName =
  | 'commands'
  | 'projects'
  | 'library'
  | 'templates'
  | 'checklist'
  | 'lessons'
  | 'help'
  | 'compare'
  | 'beam3d'
  | 'units'
  | 'blocks'
  | 'wedge'
  | 'wizard'
  | 'exam'
  | 'questions'
  | 'language'
  | 'glossary'
  | 'stl'
  | 'pod';

interface Ui {
  selected: Section;
  /** Tablet: the checks are shown instead of the fields. */
  checks: boolean;
  dialog: DialogName | null;
  /** The 3D part that is open. It is not kept: only the outline goes into the project. */
  stl: { mesh: Mesh; name: string } | null;
  /** Where the wizard starts: at the part, or at the plan when only offset and angles are asked for. */
  wizard: 'part' | 'plan';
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
  scan: 'sector' | 'along' | 'top' | 'side' | 'end' | 'merged' | 'wall' | 'strip' | 'list';
  /** The part of the sound path that all pictures show, metres. null: all of it. */
  zoom: [from: number, to: number] | null;
  /** Sizes are measured where the echo has fallen by this, dB. */
  drop: Drop;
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
  stl: null,
  wizard: 'part',
  library: 'probe',
  message: null,
  dock: null,
  beam: 0,
  show: { beams: true, coverage: true, field: false, echoes: false },
  place: null,
  marks: null,
  scan: 'sector',
  zoom: null,
  drop: 6,
  fit: 0,
  tfm: { show: 'picture', flat: false, angle: 90, compare: null },
}));

export const say = (text: string, bad = false) => useUi.setState({ message: { text, bad } });

export function openStl() {
  pickFile('.stl', async (file) => {
    const mesh = file.size > 300_000_000 ? 'tooLarge' : readStl(await file.arrayBuffer());
    if (typeof mesh === 'string') return say(i18n.t(`stl.${mesh}`), true);
    useUi.setState({ stl: { mesh, name: file.name }, dialog: 'stl' });
  });
}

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
