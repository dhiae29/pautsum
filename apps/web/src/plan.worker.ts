import type { Project } from '@ultrasim/core';
import { coverageOf, planGroup } from '@ultrasim/physics';

addEventListener('message', ({ data }: MessageEvent<Project>) =>
  postMessage(
    coverageOf(
      data,
      data.groups.map((g) => planGroup(data, g)),
    ),
  ),
);
