import type { Project } from '@ultrasim/core';
import { coverageOf, missedOf, planGroup, type Coverage } from '@ultrasim/physics';

/** With a coverage: why it left places out. Without one: the coverage itself. */
export type PlanAsk = { project: Project; coverage?: Coverage };

addEventListener('message', ({ data: { project, coverage } }: MessageEvent<PlanAsk>) =>
  postMessage(
    coverage
      ? missedOf(project, coverage)
      : coverageOf(
          project,
          project.groups.map((g) => planGroup(project, g)),
        ),
  ),
);
