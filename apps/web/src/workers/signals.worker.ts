import type { Group, Project } from '@ultrasim/core';
import {
  beamField,
  groupSignals,
  holesOn,
  placesOf,
  prepareGroup,
  readyKey,
  scansOf,
  screenOf,
  type BeamField,
  type GroupSignals,
  type HoleAt,
  type Mute,
  type Ready,
  type Scans,
} from '@ultrasim/physics';

export type Ask =
  | { what: 'signals'; project: Project; index: number }
  | { what: 'field'; project: Project; index: number; beam: number }
  | { what: 'holes'; project: Project; index: number; beam: number; c: number; holes: HoleAt[] };

export interface Answered extends Scans {
  signals: GroupSignals;
}
export type Answer =
  | { what: 'progress'; share: number }
  | { what: 'signals'; result: Answered | Mute }
  | { what: 'field'; result: BeamField | Mute }
  | { what: 'holes'; result: number[] | Mute };

/** What was prepared for each group: a changed flaw, gate or gain then takes a moment only. */
const kept = new Map<number, { key: string; ready: Ready | Mute }>();
const ROWS = 160;

function signalsOf(project: Project, index: number): Answered | Mute {
  const key = readyKey(project, index);
  let now = kept.get(index);
  // The flaws come after the walls. Walls that are known already take no part of the bar.
  const walls = now?.key === key ? 0 : 0.6;
  if (now?.key !== key) {
    const ready = prepareGroup(project, index, (share) => send({ what: 'progress', share: walls * share }));
    now = { key, ready };
    kept.set(index, now);
  }
  const { ready } = now;
  const signals = groupSignals(project, index, ready, (share) =>
    send({ what: 'progress', share: walls + (1 - walls) * share }),
  );
  if (typeof signals === 'string' || typeof ready === 'string') return signals as Mute;
  const group = project.groups[index] as Group;
  const screen = screenOf(project, group, signals);
  return { signals, ...scansOf(screen, group, ready.plan, placesOf(project), ROWS) };
}

const send = (a: Answer) => postMessage(a);
addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  if (data.what === 'signals') send({ what: 'signals', result: signalsOf(data.project, data.index) });
  else if (data.what === 'holes') {
    const { project, index, beam, c, holes } = data;
    const all = holesOn(project, project.groups[index] as Group, c, holes, beam);
    send({ what: 'holes', result: typeof all === 'string' ? all : (all[beam] ?? []) });
  } else send({ what: 'field', result: beamField(data.project, data.index, data.beam) });
});
