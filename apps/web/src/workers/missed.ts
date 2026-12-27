import type { Project } from '@ultrasim/core';
import type { Missed } from '@ultrasim/physics';
import { create } from 'zustand';
import { planWorker, useCoverage } from './plan.ts';
import type { PlanAsk } from './plan.worker.ts';
import { runner } from './runner.ts';
import { useUi } from '../ui.ts';

/** Places the sound did not reach. Worked out only while the coverage step is open: it takes several coverages. */
export const useMissed = create<{ missed: Missed[] | 'failed'; of: Project | null }>()(() => ({
  missed: [],
  of: null,
}));

export function startMissed() {
  const why = runner<PlanAsk, Missed[], Project>(
    planWorker,
    () => {
      const { coverage, of } = useCoverage.getState();
      if (!coverage || !of || useUi.getState().selected !== 'coverage') return null;
      return { ask: { project: of, coverage }, key: of };
    },
    (project) => useMissed.getState().of === project,
    (missed, of) => {
      useMissed.setState({ missed, of });
      return true;
    },
  );
  useCoverage.subscribe(why);
  useUi.subscribe(why);
}
