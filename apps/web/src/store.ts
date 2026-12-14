import { defaultProject, findProblem, type Problem, type Project } from '@ultrasim/core';
import { create } from 'zustand';

const KEEP = 200;

interface Store {
  /** Key of the project in this browser's storage. */
  id: string;
  project: Project;
  past: Project[];
  future: Project[];
  /** While a drag runs, all its changes are one undo step. */
  dragging: boolean;
  /** Applies a change, or refuses it and says why. Nothing invalid ever enters the store. */
  change: (next: Project) => Problem | null;
  beginDrag: () => void;
  endDrag: () => void;
  undo: () => void;
  redo: () => void;
  /** Opens another project with an empty history. */
  open: (project: Project, id?: string) => void;
}

export const useProject = create<Store>()((set, get) => ({
  id: crypto.randomUUID(),
  project: defaultProject('New project'),
  past: [],
  future: [],
  dragging: false,
  change: (next) => {
    const problem = findProblem(next);
    if (problem) return problem;
    const { project, past, dragging } = get();
    set({ project: next, future: [], past: dragging ? past : [...past, project].slice(-KEEP) });
    return null;
  },
  beginDrag: () => set(({ project, past }) => ({ dragging: true, past: [...past, project].slice(-KEEP) })),
  endDrag: () =>
    // A drag that ended where it began leaves no step behind.
    set(({ project, past }) => ({
      dragging: false,
      past: past.at(-1) === project ? past.slice(0, -1) : past,
    })),
  undo: () =>
    set(({ project, past, future, dragging }) => {
      const before = past.at(-1);
      return before && !dragging
        ? { project: before, past: past.slice(0, -1), future: [project, ...future] }
        : {};
    }),
  redo: () =>
    set(({ project, past, future, dragging }) => {
      const [after, ...rest] = future;
      return after && !dragging ? { project: after, past: [...past, project], future: rest } : {};
    }),
  open: (project, id = crypto.randomUUID()) => set({ id, project, past: [], future: [], dragging: false }),
}));

export type Section = 'part' | 'weld';
export type FieldPath = `${Section}.${string}`;

export function getField(project: Project, field: string): number {
  const [group, key] = field.split('.') as [Section, string];
  return (project[group] as unknown as Record<string, number>)[key] as number;
}

export function setField(project: Project, field: string, value: number): Project {
  const [group, key] = field.split('.') as [Section, string];
  return { ...project, [group]: { ...project[group], [key]: value } };
}
