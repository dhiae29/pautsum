import type { Probe, Project, Wedge } from '@ultrasim/core';
import { autoPlan, coverageOf, missedOf, planGroup, type Coverage } from '@ultrasim/physics';

/** With a coverage: why it left places out. Without one: the coverage itself. */
export type PlanAsk =
  | { project: Project; coverage?: Coverage }
  /** Find the groups for this probe and wedge. */
  | { project: Project; probe: Probe; wedge: Wedge };

addEventListener('message', ({ data }: MessageEvent<PlanAsk>) => {
  const { project } = data;
  if ('probe' in data) postMessage(autoPlan(project, data.probe, data.wedge));
  else if (data.coverage) postMessage(missedOf(project, data.coverage));
  else
    postMessage(
      coverageOf(
        project,
        project.groups.map((g) => planGroup(project, g)),
      ),
    );
});
