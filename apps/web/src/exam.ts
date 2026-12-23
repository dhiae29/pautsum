import {
  hiddenFlaw,
  placeOfFlaw,
  PLACE_FIELDS,
  type Flaw,
  type FlawKind,
  type Place,
  type Project,
} from '@ultrasim/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n from './i18n/index.ts';
import { newProject } from './projects.ts';
import { useProject } from './store.ts';
import { say, useUi } from './ui.ts';

/** What the learner writes down. A null kind: "there is no flaw". A null number: not measured. */
export type Given = { kind: FlawKind | null } & Record<(typeof PLACE_FIELDS)[number], number | null>;
interface Exam {
  running: boolean;
  /** Only after the answer. */
  result: { given: Given; truth: Place | null } | null;
}
export const useExam = create<Exam>()(() => ({ running: false, result: null }));

interface Past {
  day: string;
  kind: boolean;
  /** Differences from the flaw, metres. null: one of both was not there. */
  top: number | null;
  along: number | null;
}
/** Finished exams, on this device only. */
export const usePast = create<{ past: Past[] }>()(
  persist(() => ({ past: [] as Past[] }), { name: 'ultrasim-exams' }),
);

// The hidden flaw stays in this file until the answer is given. It is in no store, no project, no file and no link.
let secret: { flaw: Flaw | null; part: Project['part']; weld: Project['weld'] } | null = null;

/** The project as the probes hear it: with the hidden flaw. Only the workers of signals and TFM get it. */
export const heard = (project: Project): Project =>
  secret?.flaw && project.part === secret.part && project.weld === secret.weld
    ? { ...project, flaws: [...project.flaws, secret.flaw] }
    : project;

/** Hides a flaw in a copy of this project. The project itself stays in the list as it was. */
export async function startExam() {
  const { project } = useProject.getState();
  const copy: Project = {
    ...project,
    name: i18n.t('exam.projectName', { name: project.name }).slice(0, 120),
    // Own objects, so that no picture of the old project is taken for one of the exam.
    part: { ...project.part },
    weld: project.weld && { ...project.weld },
    flaws: [],
    indications: [],
  };
  secret = { flaw: hiddenFlaw(copy, Math.random), part: copy.part, weld: copy.weld };
  useExam.setState({ running: true, result: null });
  useUi.setState({ dialog: null, selected: 'group', checks: false });
  await newProject(copy);
}

/** Shows the flaw: from now on it is a flaw of the project like any other. */
export function answerExam(given: Given) {
  if (!secret) return;
  const { project, change } = useProject.getState();
  const { flaw } = secret;
  const truth = flaw && placeOfFlaw(project, flaw);
  secret = null;
  useExam.setState({ running: false, result: { given, truth } });
  const off = (k: 'top' | 'along') =>
    truth && given[k] !== null ? Math.abs((given[k] as number) - truth[k]) : null;
  usePast.setState(({ past }) => ({
    past: [
      ...past.slice(-49),
      {
        day: new Date().toISOString().slice(0, 10),
        kind: given.kind === (truth?.kind ?? null),
        top: off('top'),
        along: off('along'),
      },
    ],
  }));
  if (flaw) change({ ...project, flaws: [...project.flaws, flaw] });
}

/** Another part or weld, or another project: the hidden flaw does not belong there. */
export function watchExam() {
  useProject.subscribe(({ project }) => {
    if (!secret || (project.part === secret.part && project.weld === secret.weld)) return;
    secret = null;
    useExam.setState({ running: false });
    say(i18n.t('exam.stopped'), true);
  });
}
