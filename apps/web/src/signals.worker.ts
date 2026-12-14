import type { Group, Project } from '@ultrasim/core';
import {
  beamField,
  cScan,
  dScan,
  groupSignals,
  placesOf,
  prepareGroup,
  readyKey,
  screenOf,
  type BeamField,
  type GroupSignals,
  type Mute,
  type Ready,
} from '@ultrasim/physics';

export type Ask =
  | { what: 'signals'; project: Project; index: number }
  | { what: 'field'; project: Project; index: number; beam: number };

export interface Scans {
  signals: GroupSignals;
  /** Highest point in gate A, place after place. */
  top: Float32Array;
  /** Highest point at each depth, place after place. */
  side: Float32Array;
  depths: { from: number; to: number; rows: number };
}
export type Answer =
  | { what: 'progress'; share: number }
  | { what: 'signals'; result: Scans | Mute }
  | { what: 'field'; result: BeamField | Mute };

/** What was prepared for each group: a changed flaw, gate or gain then takes a moment only. */
const kept = new Map<number, { key: string; ready: Ready | Mute }>();
const ROWS = 160;

function signalsOf(project: Project, index: number): Scans | Mute {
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
  const places = placesOf(project);
  const ends = ready.plan.beams.flatMap((b) => b.legs.flatMap((l) => [l.a[1], l.b[1]]));
  const [from, to] = [Math.min(...ends), Math.max(...ends)];
  return {
    signals,
    top: cScan(screen, group, 'A', places),
    side: dScan(screen, ready.plan, places, from, to, ROWS),
    depths: { from, to, rows: ROWS },
  };
}

const send = (a: Answer) => postMessage(a);
addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  if (data.what === 'signals') send({ what: 'signals', result: signalsOf(data.project, data.index) });
  else send({ what: 'field', result: beamField(data.project, data.index, data.beam) });
});
