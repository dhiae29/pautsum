import type { Project } from '@ultrasim/core';
import { compareTechnique } from '@ultrasim/physics';

// FMC takes seconds, so it goes last and the others show at once.
addEventListener('message', ({ data }: MessageEvent<Project>) => {
  for (const technique of ['linear', 'sector', 'compound', 'tfm'] as const)
    postMessage(compareTechnique(data, technique));
});
