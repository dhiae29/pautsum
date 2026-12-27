import { looksAlong, needsFlat, seenBy, type Group, type Project } from '@ultrasim/core';
import { planGroup, type Coverage, type GroupPlan } from '@ultrasim/physics';
import { create } from 'zustand';
import { runner } from './runner.ts';
import type { PlanAsk } from './plan.worker.ts';
import { useProject } from '../store.ts';

const known = new WeakMap<Project, GroupPlan[]>();
/** A group that did not change keeps its plan while another one is dragged. */
const ofGroup = new WeakMap<Group, { project: Project; plan: GroupPlan }>();

function planOf(project: Project, group: Group): GroupPlan {
  const old = ofGroup.get(group);
  const same = (['part', 'weld', 'material', 'access'] as const).every((k) => old?.project[k] === project[k]);
  // The section along the weld is as long as the scan.
  const long = !needsFlat(group) || old?.project.signal === project.signal;
  const plan = old && same && long ? old.plan : planGroup(project, group);
  ofGroup.set(group, { project, plan });
  return plan;
}

/** The beams of every group. Quick enough (a few milliseconds) to do while a probe is dragged. */
export function plansOf(project: Project): GroupPlan[] {
  let plans = known.get(project);
  if (!plans) known.set(project, (plans = project.groups.map((g) => planOf(project, g))));
  return plans;
}

/** What the drawing shows: the section of the active group, and the beams that lie in it. */
export function drawnOf(project: Project, active: number) {
  const group = project.groups[active];
  const along = looksAlong(project, group);
  const plans = plansOf(project).map((plan, i) =>
    looksAlong(project, project.groups[i]) === along
      ? plan
      : { ...plan, beams: [], shapes: [], cone: null, stand: null },
  );
  return { seen: seenBy(project, group), along, plans };
}

interface Result {
  /** null: nothing to cover, because there is no weld or no group. */
  coverage: Coverage | null;
  /** The project it was worked out for. Another one is open: the result is old, and a new one is on its way. */
  of: Project | null;
}
export const useCoverage = create<Result>()(() => ({ coverage: null, of: null }));

export const planWorker = () => new Worker(new URL('./plan.worker.ts', import.meta.url), { type: 'module' });

/** Works out the coverage next to the screen, always for the newest project. */
export function startCoverage() {
  const ask = runner<PlanAsk, Coverage | null, Project>(
    planWorker,
    () => {
      const { project } = useProject.getState();
      if (project.weld && project.groups.length) return { ask: { project }, key: project };
      if (useCoverage.getState().of !== project) useCoverage.setState({ coverage: null, of: project });
      return null;
    },
    (project) => useCoverage.getState().of === project,
    (a, project) => {
      useCoverage.setState({ coverage: a === 'failed' ? null : a, of: project });
      return true;
    },
  );
  useProject.subscribe(ask);
  ask();
}
