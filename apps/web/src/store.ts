import {
  defaultProject,
  findProblem,
  PARTS,
  PROBE_FIELDS,
  WELDS,
  withValue,
  type Problem,
  type Project,
  type RecordType,
} from '@ultrasim/core';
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

export type Section = 'part' | 'weld' | 'material' | 'probe';
type Group = 'part' | 'weld' | RecordType;
export type Value = number | string | null;

const split = (field: string) => field.split('.') as [Group, string];
const isRecord = (group: Group): group is RecordType => group !== 'part' && group !== 'weld';

/** null: not known, or this project has no such part. */
export function getField(project: Project, field: string): Value {
  const [group, key] = split(field);
  return (project[group] as unknown as Record<string, Value> | null)?.[key] ?? null;
}

export function setField(project: Project, field: string, value: Value): Project {
  const [group, key] = split(field);
  if (isRecord(group)) {
    const record = project[group];
    return record ? { ...project, [group]: withValue(record, key, value) } : project;
  }
  return { ...project, [group]: { ...project[group], [key]: value } };
}

/** Every field a section of this project has, in the order of the screen. */
export function fieldsOf(project: Project, section: Section): string[] {
  const { part, weld, probe, wedge } = project;
  const own = (group: string, o: object) =>
    Object.keys(o)
      .filter((k) => k !== 'kind')
      .map((k) => `${group}.${k}`);
  if (section === 'part') return part.kind === 'profile' ? [] : own('part', PARTS[part.kind]);
  if (section === 'weld') return weld ? own('weld', WELDS[weld.kind]) : [];
  if (section === 'material') return MATERIAL_FIELDS;
  return [
    ...(probe ? ['probe.kind', ...PROBE_FIELDS[probe.kind]] : []),
    ...(wedge
      ? wedge.contour === 'flat'
        ? WEDGE_FIELDS.filter((f) => f !== 'wedge.radius')
        : WEDGE_FIELDS
      : []),
  ];
}

const MATERIAL_FIELDS = ['group', 'cL', 'cT', 'density', 'coarse', 'attL1', 'attL4', 'attT1', 'attT4'].map(
  (k) => `material.${k}`,
);
const WEDGE_FIELDS = [
  'wave',
  'nominal',
  'angle',
  'velocity',
  'reference',
  'height',
  'front',
  'side',
  'roof',
  'contour',
  'radius',
  'length',
  'width',
  'tall',
].map((k) => `wedge.${k}`);
