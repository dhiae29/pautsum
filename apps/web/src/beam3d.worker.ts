import type { Project } from '@ultrasim/core';
import { beam3d, planGroup, type Ask3, type Beam3, type Mute3 } from '@ultrasim/physics';

export interface SpaceAsk {
  project: Project;
  index: number;
  ask: Ask3;
}
export type SpaceAnswer = Beam3 | Mute3;

addEventListener('message', ({ data: { project, index, ask } }: MessageEvent<SpaceAsk>) => {
  const group = project.groups[index];
  postMessage(group ? beam3d(project, group, planGroup(project, group), ask) : 'noBeams');
});
