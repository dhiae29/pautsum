import type { Group, Project } from '@ultrasim/core';
import { planGroup, type Coverage, type GroupPlan } from '@ultrasim/physics';
import { create } from 'zustand';
import { useProject } from './store.ts';

const known = new WeakMap<Project, GroupPlan[]>();
/** A group that did not change keeps its plan while another one is dragged. */
const ofGroup = new WeakMap<Group, { project: Project; plan: GroupPlan }>();

function planOf(project: Project, group: Group): GroupPlan {
  const old = ofGroup.get(group);
  const same = (['part', 'weld', 'material'] as const).every((k) => old?.project[k] === project[k]);
  const plan = old && same ? old.plan : planGroup(project, group);
  ofGroup.set(group, { project, plan });
  return plan;
}

/** The beams of every group. Quick enough (a few milliseconds) to do while a probe is dragged. */
export function plansOf(project: Project): GroupPlan[] {
  let plans = known.get(project);
  if (!plans) known.set(project, (plans = project.groups.map((g) => planOf(project, g))));
  return plans;
}

interface Result {
  /** null: nothing to cover, because there is no weld or no group. */
  coverage: Coverage | null;
  /** The project it was worked out for. Another one is open: the result is old, and a new one is on its way. */
  of: Project | null;
}
export const useCoverage = create<Result>()(() => ({ coverage: null, of: null }));

/** Works out the coverage next to the screen, always for the newest project. */
export function startCoverage() {
  const worker = new Worker(new URL('./plan.worker.ts', import.meta.url), { type: 'module' });
  let asked: Project | null = null;
  const ask = () => {
    const { project } = useProject.getState();
    if (asked || useCoverage.getState().of === project) return;
    if (!project.weld || !project.groups.length) return useCoverage.setState({ coverage: null, of: project });
    asked = project;
    worker.postMessage(project);
  };
  worker.onmessage = ({ data }: MessageEvent<Coverage | null>) => {
    useCoverage.setState({ coverage: data, of: asked });
    asked = null;
    ask();
  };
  useProject.subscribe(ask);
  ask();
}
