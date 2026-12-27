import type { Group, Project } from '@ultrasim/core';
import { dataKey, type Mute, type Target, type TfmMaps } from '@ultrasim/physics';
import { create } from 'zustand';
import { heard } from '../exam.ts';
import { runner } from './runner.ts';
import type { Answer, Ask, Picture } from './tfm.worker.ts';
import { activeIndex, useProject } from '../store.ts';
import { useUi } from '../ui.ts';

type Result<T> = T | Mute | 'failed';
interface Tfm {
  /** The last picture of each group, by the key of what it was made from. */
  pictures: Record<number, { key: string; result: Result<Picture> }>;
  maps: { key: string; result: Result<TfmMaps> } | null;
  /** 0 to 1 while something new is worked out. */
  progress: number | null;
  mapsProgress: number | null;
  /** How many views show TFM. Without any, nothing is worked out. */
  wanted: number;
}
export const useTfm = create<Tfm>()(() => ({
  pictures: {},
  maps: null,
  progress: null,
  mapsProgress: null,
  wanted: 0,
}));

export function wantTfm() {
  useTfm.setState((s) => ({ wanted: s.wanted + 1 }));
  return () => useTfm.setState((s) => ({ wanted: s.wanted - 1 }));
}

/** How the signals are added up. */
export const sumKey = (g: Group) => [
  g.method,
  g.envelope,
  g.surface,
  ...(g.method === 'pwi' ? [g.angleFrom, g.angleTo, g.angleStep] : []),
];

/** All that a picture depends on, but the gain, which the screen adds. */
export const pictureKey = (project: Project, index: number) => {
  const g = project.groups[index];
  return g
    ? dataKey(heard(project), index) +
        JSON.stringify([g.frameLeft, g.frameRight, g.frameTop, g.frameBottom, g.pixel, g.paths, ...sumKey(g)])
    : '';
};
export const targetOf = (project: Project): Target => {
  const { flat, angle } = useUi.getState().tfm;
  return flat ? { kind: 'flat', angle, height: 3e-3 } : { kind: 'hole', diameter: project.signal.hole };
};
export const mapsKey = (project: Project, index: number, target: Target) =>
  pictureKey(project, index) + JSON.stringify(target);

/** The TFM groups the panel shows: the active one, and the one beside it. */
export function shownGroups(project: Project, active: number): number[] {
  const { compare } = useUi.getState().tfm;
  return [active, compare ?? -1].filter((i) => project.groups[i]?.kind === 'tfm');
}

const worker = () => new Worker(new URL('./tfm.worker.ts', import.meta.url), { type: 'module' });
type Key = { key: string; index: number };

export function startTfm() {
  const pictures = runner<Ask, Answer, Key>(
    worker,
    () => {
      const s = useProject.getState();
      if (!useTfm.getState().wanted || s.dragging) return null;
      const { project } = s;
      const { pictures: have } = useTfm.getState();
      const index = shownGroups(project, activeIndex(s)).find((i) => have[i]?.key !== pictureKey(project, i));
      if (index === undefined) return null;
      return {
        ask: { what: 'picture', project: heard(project), index },
        key: { key: pictureKey(project, index), index },
      };
    },
    ({ key, index }) => useTfm.getState().pictures[index]?.key === key,
    (a, { key, index }) => {
      if (a !== 'failed' && a.what === 'progress') {
        useTfm.setState({ progress: a.share });
        return false;
      }
      const result = a === 'failed' ? a : a.what === 'picture' ? a.result : 'failed';
      useTfm.setState((s) => ({ pictures: { ...s.pictures, [index]: { key, result } }, progress: null }));
      return true;
    },
  );
  const maps = runner<Ask, Answer, Key>(
    worker,
    () => {
      const s = useProject.getState();
      const index = activeIndex(s);
      const { show } = useUi.getState().tfm;
      if (!useTfm.getState().wanted || s.dragging || show === 'picture') return null;
      const { project } = s;
      if (project.groups[index]?.kind !== 'tfm') return null;
      const target = targetOf(project);
      return {
        ask: { what: 'maps', project, index, target },
        key: { key: mapsKey(project, index, target), index },
      };
    },
    ({ key }) => useTfm.getState().maps?.key === key,
    (a, { key }) => {
      if (a !== 'failed' && a.what === 'progress') {
        useTfm.setState({ mapsProgress: a.share });
        return false;
      }
      const result = a === 'failed' ? a : a.what === 'maps' ? a.result : 'failed';
      useTfm.setState({ maps: { key, result }, mapsProgress: null });
      return true;
    },
  );
  const both = () => {
    pictures();
    maps();
  };
  useProject.subscribe(both);
  useUi.subscribe((s, old) => {
    if (s.tfm !== old.tfm) both();
  });
  useTfm.subscribe((s, old) => {
    if (s.wanted !== old.wanted) both();
  });
  both();
}
