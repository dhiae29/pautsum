import type { Project } from '@ultrasim/core';
import type { Ask3 } from '@ultrasim/physics';
import { create } from 'zustand';
import type { SpaceAnswer, SpaceAsk } from './beam3d.worker.ts';
import { runner } from './runner.ts';
import { activeIndex, useProject } from '../store.ts';
import { useUi } from '../ui.ts';

interface Job {
  project: Project;
  index: number;
  ask: Ask3;
}
interface State {
  /** What the window asks for. null: it is closed. */
  want: Job | null;
  got: SpaceAnswer | 'failed' | null;
  /** The job of that answer. */
  of: Job | null;
}
export const useBeam3 = create<State>()(() => ({ want: null, got: null, of: null }));

export const sameJob = (a: Job | null, b: Job | null) =>
  !!a &&
  !!b &&
  a.project === b.project &&
  a.index === b.index &&
  (['beam', 'depth'] as const).every((k) => a.ask[k] === b.ask[k]);

/** The same part under the same group: its last picture may stay, paled, until the new one is there. */
export const nearJob = (a: Job | null, b: Job | null) =>
  !!a && !!b && a.index === b.index && a.project.part === b.project.part;

/** The beam in space is worked out next to the screen, only while its window is open. */
export function startBeam3() {
  const next = runner<SpaceAsk, SpaceAnswer, Job>(
    () => new Worker(new URL('./beam3d.worker.ts', import.meta.url), { type: 'module' }),
    () => {
      const { want } = useBeam3.getState();
      return want && useUi.getState().dialog === 'beam3d' ? { ask: want, key: want } : null;
    },
    (job) => sameJob(job, useBeam3.getState().of),
    (got, of) => {
      useBeam3.setState({ got, of });
      return true;
    },
  );
  useBeam3.subscribe(next);
}

export function wantBeam3(ask: Ask3) {
  const { project, active } = useProject.getState();
  useBeam3.setState({ want: { project, index: activeIndex({ project, active }), ask } });
}
