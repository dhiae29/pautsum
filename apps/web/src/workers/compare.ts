import type { Project } from '@ultrasim/core';
import type { TechniqueName, TechniqueResult } from '@ultrasim/physics';
import { create } from 'zustand';
import { runner } from './runner.ts';
import { useProject } from '../store.ts';
import { useUi } from '../ui.ts';

interface Result {
  rows: Partial<Record<TechniqueName, TechniqueResult>>;
  /** The project of these rows. */
  of: Project | null;
  /** No more rows will come for it. */
  ready: boolean;
}
export const useCompare = create<Result>()(() => ({ rows: {}, of: null, ready: false }));

/** Compares the techniques next to the screen, only while the window is open. */
export function startCompare() {
  const ask = runner<Project, TechniqueResult, Project>(
    () => new Worker(new URL('./compare.worker.ts', import.meta.url), { type: 'module' }),
    () => {
      const { project } = useProject.getState();
      return useUi.getState().dialog === 'compare' ? { ask: project, key: project } : null;
    },
    (project) => useCompare.getState().of === project && useCompare.getState().ready,
    (a, project) => {
      const last = a === 'failed' || a.technique === 'tfm';
      useCompare.setState((s) => ({
        of: project,
        rows: { ...(s.of === project ? s.rows : {}), ...(a !== 'failed' && { [a.technique]: a }) },
        ready: last,
      }));
      return last;
    },
  );
  useUi.subscribe(ask);
}
