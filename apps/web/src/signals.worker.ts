import type { Group, Project } from '@ultrasim/core';
import {
  beamField,
  groupSignals,
  placesOf,
  prepareGroup,
  readyKey,
  scansOf,
  screenOf,
  type BeamField,
  type GroupSignals,
  type Mute,
  type Ready,
  type Scans,
} from '@ultrasim/physics';

export type Ask =
  | { what: 'signals'; project: Project; index: number }
  | { what: 'field'; project: Project; index: number; beam: number };

export interface Answered extends Scans {
  signals: GroupSignals;
}
export type Answer =
  | { what: 'progress'; share: number }
  | { what: 'signals'; result: Answered | Mute }
  | { what: 'field'; result: BeamField | Mute };

/** What was prepared for each group: a changed flaw, gate or gain then takes a moment only. */
const kept = new Map<number, { key: string; ready: Ready | Mute }>();
const ROWS = 160;

function signalsOf(project: Project, index: number): Answered | Mute {
  const key = readyKey(project, index);
  let now = kept.get(index);
  if (now?.key !== key) {
    const ready = prepareGroup(project, index, (share) => send({ what: 'progress', share }));
    now = { key, ready };
    kept.set(index, now);
  }
  const { ready } = now;
  const signals = groupSignals(project, index, ready);
  if (typeof signals === 'string' || typeof ready === 'string') return signals as Mute;
  const group = project.groups[index] as Group;
  const screen = screenOf(project, group, signals);
  return { signals, ...scansOf(screen, group, ready.plan, placesOf(project), ROWS) };
}

const send = (a: Answer) => postMessage(a);
addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  if (data.what === 'signals') send({ what: 'signals', result: signalsOf(data.project, data.index) });
  else send({ what: 'field', result: beamField(data.project, data.index, data.beam) });
});
