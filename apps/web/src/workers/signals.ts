import { hasTwo, needsFlat, seenBy, type Group, type Point, type Project } from '@ultrasim/core';
import {
  heights,
  placeOn,
  placesOf,
  screenOf,
  signalAt,
  type Beam,
  type BeamField,
  type GroupPlan,
  type Mute,
  type Screen,
} from '@ultrasim/physics';
import { layBeams, paint, type Heights, type View } from '@ultrasim/render';
import { create } from 'zustand';
import { heard } from '../exam.ts';
import { plansOf, useCoverage } from './plan.ts';
import { runner } from './runner.ts';
import type { Answer, Answered, Ask } from './signals.worker.ts';
import { activeIndex, sameResults, useProject } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';

/** Can a picture in the cross-section be made of this group? */
export const isMerged = (g: Group) =>
  !hasTwo(g.kind) && g.kind !== 'tfm' && g.kind !== 'surface' && !needsFlat(g);

interface Signals {
  /** The last answer. It can belong to an older project: compare `of`. */
  result: Answered | Mute | 'failed' | null;
  of: Project | null;
  index: number;
  /** 0 to 1 while something new is worked out. null: nothing is. */
  progress: number | null;
  /** How many views show signals. Without any, nothing is worked out. */
  wanted: number;
  /** Answers for every group that was asked for, all of the project `allOf`. */
  all: Partial<Record<number, Signals['result']>>;
  allOf: Project | null;
}
export const useSignals = create<Signals>()(() => ({
  result: null,
  of: null,
  index: 0,
  progress: null,
  wanted: 0,
  all: {},
  allOf: null,
}));

interface Field {
  field: BeamField | Mute | 'failed' | null;
  of: Project | null;
  index: number;
  beam: number;
}
/** The sound of the chosen beam. */
export const useField = create<Field>()(() => ({ field: null, of: null, index: 0, beam: 0 }));

/** For a view that shows signals: call it when it appears, and the answer when it goes. */
export function wantSignals() {
  useSignals.setState((s) => ({ wanted: s.wanted + 1 }));
  return () => useSignals.setState((s) => ({ wanted: s.wanted - 1 }));
}

/** Results stay when only a text changed, such as the name of the client. Call it before the work starts. */
export function keepResults() {
  useProject.subscribe(({ project: of }, { project: old }) => {
    if (of === old || !sameResults(of, old)) return;
    if (useCoverage.getState().of === old) useCoverage.setState({ of });
    if (useSignals.getState().of === old) useSignals.setState({ of });
    if (useSignals.getState().allOf === old) useSignals.setState({ allOf: of });
    if (useField.getState().of === old) useField.setState({ of });
  });
}

const worker = () => new Worker(new URL('./signals.worker.ts', import.meta.url), { type: 'module' });
/** main: the group on the screen, not one that is only merged with it. */
type Key = { project: Project; index: number; beam: number; main: boolean };

export function startSignals() {
  const signals = runner<Ask, Answer, Key>(
    worker,
    () => {
      const s = useProject.getState();
      const index = activeIndex(s);
      // A dragged probe changes many times a second. The signals follow when it is let go.
      if (!useSignals.getState().wanted || s.dragging || index < 0) return null;
      const { project } = s;
      // TFM has its own picture (tfm.ts).
      if (project.groups[index]?.kind === 'tfm') return null;
      const now = useSignals.getState();
      const rest =
        useUi.getState().scan === 'merged' && now.of === project && now.index === index
          ? project.groups.findIndex((g, i) => isMerged(g) && !(now.allOf === project && now.all[i]))
          : -1;
      const i = rest < 0 ? index : rest;
      return {
        ask: { what: 'signals', project: heard(project), index: i },
        key: { project, index: i, beam: 0, main: rest < 0 },
      };
    },
    ({ project, index, main }) => {
      const s = useSignals.getState();
      return main && s.of === project && s.index === index;
    },
    (a, { project, index, main }) => {
      if (a !== 'failed' && a.what === 'progress') {
        if (main) useSignals.setState({ progress: a.share });
        return false;
      }
      const result = a === 'failed' ? a : a.what === 'signals' ? a.result : null;
      useSignals.setState((s) => ({
        all: { ...(s.allOf === project && s.all), [index]: result ?? 'failed' },
        allOf: project,
        ...(main && { result, of: project, index, progress: null }),
      }));
      return true;
    },
  );
  const field = runner<Ask, Answer, Key>(
    worker,
    () => {
      const s = useProject.getState();
      const index = activeIndex(s);
      const { show, beam } = useUi.getState();
      if (!show.field || s.dragging || index < 0) return null;
      const { project } = s;
      if (project.groups[index]?.kind === 'tfm') return null;
      return { ask: { what: 'field', project, index, beam }, key: { project, index, beam, main: true } };
    },
    ({ project, index, beam }) => {
      const f = useField.getState();
      return f.of === project && f.index === index && f.beam === beam;
    },
    (a, { project, index, beam }) => {
      const field = a === 'failed' ? a : a.what === 'field' ? a.result : null;
      useField.setState({ field, of: project, index, beam });
      return true;
    },
  );
  const both = () => {
    signals();
    field();
  };
  useProject.subscribe(both);
  useUi.subscribe(field);
  useUi.subscribe((s, old) => {
    if (s.scan !== old.scan) signals();
  });
  useSignals.subscribe((s, old) => {
    if (s.wanted !== old.wanted) signals();
  });
  both();
}

/** One finished answer with everything it was made from, so that all pictures of it fit together. */
export interface Shown {
  scans: Answered;
  project: Project;
  group: Group;
  plan: GroupPlan;
  screen: Screen;
  places: number;
}
const ready = new WeakMap<Answered, Shown>();
/** The answer for the group on the screen, also an old one while the new one is worked out. null: there is none. */
export const shownOf = ({ result, of, index }: Signals, active: number): Shown | null =>
  index === active ? showOf(result, of, index) : null;

/** The answers of all groups that can lie in one cross-section, as far as they are there. */
export const mergedOf = ({ all, allOf }: Signals, project: Project): Shown[] =>
  allOf !== project
    ? []
    : project.groups.flatMap((g, i) => (isMerged(g) ? (showOf(all[i] ?? null, project, i) ?? []) : []));

function showOf(result: Signals['result'], of: Project | null, index: number): Shown | null {
  const group = of?.groups[index];
  if (!result || typeof result === 'string' || !of || !group) return null;
  let shown = ready.get(result);
  if (!shown) {
    shown = {
      scans: result,
      project: seenBy(of, group),
      group,
      plan: plansOf(of)[index] as GroupPlan,
      screen: screenOf(of, group, result.signals),
      places: placesOf(of),
    };
    ready.set(result, shown);
  }
  return shown;
}

const middleOf = (s: Shown) => (s.places - 1) >> 1;
/** Distance of a place from the middle of the scan, where the flaws count from. */
export const alongOf = (s: Shown, place: number) => (place - (s.places - 1) / 2) * s.project.signal.step;
/** The chosen place along the weld, as a step of this scan. */
export const placeNow = (s: Shown, place: number | null) => Math.min(place ?? middleOf(s), s.places - 1);

/** The echoes of all beams at one place, laid in the cross-section. */
export interface Laid {
  picture: HTMLCanvasElement;
  view: View;
}
let last: { of: readonly Shown[]; place: number | null; palette: string; laid: Laid } | null = null;
const WIDE = 900;
/** place: one place of the scan. null: the highest echo of all places, seen from the end of the weld. */
export function echoesAt(of: readonly Shown[], place: number | null): Laid {
  const { palette } = usePrefs.getState();
  if (
    last?.place === place &&
    last.palette === palette &&
    last.of.length === of.length &&
    last.of.every((s, i) => s === of[i])
  )
    return last.laid;
  const ends = of.flatMap(({ plan }) => plan.beams.flatMap((b) => b.legs.flatMap((l) => [l.a, l.b])));
  const [xs, zs] = [ends.map((p) => p[0]), ends.map((p) => p[1])];
  const [x1, x2, z1, z2] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  // One pixel of room on each side, and never so fine that a single steep beam gives a huge picture.
  const scale = WIDE / Math.max(x2 - x1, z2 - z1, 0.01);
  const view = { scale, x: 2 - x1 * scale, y: 2 - z1 * scale };
  const [wide, high] = [Math.ceil((x2 - x1) * scale) + 4, Math.ceil((z2 - z1) * scale) + 4];
  const each = of.map(({ plan, screen, scans }) => {
    const { beams, samples, dt, c } = screen.signals;
    return layBeams(
      wide,
      high,
      Array.from({ length: beams }, (_, b) =>
        place === null
          ? scans.end.subarray(b * samples, (b + 1) * samples)
          : heights(signalAt(screen, b, place)),
      ),
      (b, k) => {
        const at = placeOn(plan.beams[b] as Beam, (k * dt * c) / 2);
        return at && [view.x + at.x * scale, view.y + at.z * scale, at.leg];
      },
    );
  });
  // Where groups see the same place, the higher echo counts.
  const [first, ...rest] = each as [Heights, ...Heights[]];
  for (const { value } of rest)
    value.forEach((v, i) => {
      if (!((first.value[i] as number) >= v) && !Number.isNaN(v)) first.value[i] = v;
    });
  last = { of, place, palette, laid: { picture: paint(first, 'over'), view } };
  return last.laid;
}

/** Points along a beam from where it enters the part to the place of an echo. */
export function wayTo(beam: Beam, path: number): Point[] {
  const at = placeOn(beam, path);
  if (!at) return [];
  const { a, via = [] } = beam.legs[at.leg] as Beam['legs'][number];
  const far = Math.hypot(at.x - a[0], at.z - a[1]);
  return [
    beam.entry,
    ...beam.legs.slice(0, at.leg).flatMap((l) => [...(l.via ?? []), l.b]),
    ...via.filter((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < far),
    [at.x, at.z],
  ];
}

/** Puts that picture on a drawing with another scale. */
export function drawEchoes(g: CanvasRenderingContext2D, { picture, view }: Laid, to: View) {
  const k = to.scale / view.scale;
  g.drawImage(picture, to.x - view.x * k, to.y - view.y * k, picture.width * k, picture.height * k);
}
