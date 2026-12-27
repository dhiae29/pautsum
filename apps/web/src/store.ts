import {
  isPair,
  defaultProject,
  findProblem,
  frameOn,
  FLAW_FIELDS,
  gateFields,
  groupFields,
  pulserFields,
  PARTS,
  PROBE_FIELDS,
  WELDS,
  withKind,
  withProbe,
  withValue,
  withWedge,
  type Flaw,
  type Group,
  type GroupKind,
  type Material,
  type Probe,
  type Problem,
  type Project,
  type RecordType,
  type Wedge,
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
  /** The group on the screen. Not part of the project: undo leaves it alone. */
  active: number;
  /** The flaw on the screen, in the same way. */
  flaw: number;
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
  active: 0,
  flaw: 0,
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
  open: (project, id = crypto.randomUUID()) =>
    set({ id, project, past: [], future: [], dragging: false, active: 0, flaw: 0 }),
}));

export type Section =
  'job' | 'part' | 'weld' | 'material' | 'probe' | 'group' | 'coverage' | 'flaws' | 'signals' | 'report';
export type Value = number | string | null;

const split = (field: string) => field.split('.') as [string, string];

/**
 * The group on the screen, or the last one when that was removed. null: there is none.
 * Without an index, groupAt, flawAt, withGroup and withFlaw take the one that is on the screen now, from the store.
 */
export const activeIndex = ({ project, active }: Pick<Store, 'project' | 'active'>) =>
  Math.min(active, project.groups.length - 1);
export const groupAt = (project: Project, index = useProject.getState().active): Group | null =>
  project.groups[activeIndex({ project, active: index })] ?? null;

/** The flaw on the screen, or the last one. */
export const flawIndex = ({ project, flaw }: Pick<Store, 'project' | 'flaw'>) =>
  Math.min(flaw, project.flaws.length - 1);
export const flawAt = (project: Project, index = useProject.getState().flaw): Flaw | null =>
  project.flaws[flawIndex({ project, flaw: index })] ?? null;
/** What no beam, signal or coverage depends on. */
const TEXT_ONLY = ['name', 'job', 'checklist', 'indications'];
export const sameResults = (a: Project, b: Project) =>
  (Object.keys(a) as (keyof Project)[]).every((k) => TEXT_ONLY.includes(k) || a[k] === b[k]);

export const withFlaw = (project: Project, change: (f: Flaw) => Flaw): Project => {
  const i = flawIndex({ project, flaw: useProject.getState().flaw });
  return { ...project, flaws: project.flaws.map((f, k) => (k === i ? change(f) : f)) };
};

/** The probe and the wedge are those of one group: the one on the screen, unless another is named. */
export function recordOf(
  project: Project,
  type: RecordType,
  index?: number,
): Material | Probe | Wedge | null {
  return type === 'material' ? project.material : (groupAt(project, index)?.[type] ?? null);
}

export const withGroup = (project: Project, change: (g: Group) => Group): Project => {
  const i = activeIndex({ project, active: useProject.getState().active });
  return { ...project, groups: project.groups.map((g, k) => (k === i ? change(g) : g)) };
};

/** Puts a record in its place, in the group on the screen when it is a probe or a wedge. */
export function withRecord(
  project: Project,
  type: RecordType,
  record: Material | Probe | Wedge | null,
): Project {
  if (type === 'material') return { ...project, material: record as Material };
  return withGroup(project, (g) =>
    type === 'probe' ? withProbe(g, record as Probe | null) : withWedge(g, record as Wedge | null),
  );
}

/** Parts of a project whose fields are read and set directly. */
type Plain = 'part' | 'weld' | 'clad' | 'plan' | 'signal' | 'job' | 'access';

const isRecord = (top: string): top is RecordType => ['material', 'probe', 'wedge'].includes(top);

/** null: not known, or this project has no such part. */
export function getField(project: Project, field: string, index?: number): Value {
  const [top, key] = split(field);
  const holder: object | null = isRecord(top)
    ? recordOf(project, top, index)
    : top === 'group'
      ? groupAt(project, index)
      : top === 'flaw'
        ? flawAt(project, index)
        : project[top as Plain];
  return (holder as Record<string, Value> | null)?.[key] ?? null;
}

export function setField(project: Project, field: string, value: Value): Project {
  const [top, key] = split(field);
  if (top === 'group')
    return withGroup(project, (g) =>
      key === 'kind'
        ? {
            ...withKind(g, value as GroupKind),
            ...(value === 'tfm' && g.kind !== 'tfm' ? frameOn(project) : {}),
          }
        : { ...g, [key]: value },
    );
  if (top === 'flaw') return withFlaw(project, (f) => ({ ...f, [key]: value }));
  if (isRecord(top)) {
    const record = recordOf(project, top);
    if (!record) return project;
    const next = withValue(record, key, value);
    // A typed number changes only itself: the angle of the group stays as it was typed.
    return top === 'material'
      ? { ...project, material: next as Material }
      : withGroup(project, (g) => ({ ...g, [top]: next }));
  }
  const holder = project[top as Plain];
  return { ...project, [top]: { ...holder, [key]: value } };
}

/** Every field a section of this project has, in the order of the screen. */
export function fieldsOf(project: Project, section: Section, index?: number): string[] {
  const { part, weld, clad } = project;
  const group = groupAt(project, index);
  const { probe = null, wedge = null } = group ?? {};
  const own = (group: string, o: object) =>
    Object.keys(o)
      .filter((k) => k !== 'kind')
      .map((k) => `${group}.${k}`);
  if (section === 'part')
    return [...(part.kind === 'profile' ? [] : own('part', PARTS[part.kind])), ...own('clad', clad ?? {})];
  if (section === 'weld') return weld ? own('weld', WELDS[weld.kind]) : [];
  if (section === 'material') return MATERIAL_FIELDS;
  if (section === 'flaws') {
    const flaw = flawAt(project, index);
    return flaw ? FLAW_FIELDS[flaw.kind] : [];
  }
  if (section === 'signals')
    return [
      ...signalFields(project),
      ...SPEED_FIELDS,
      ...(group ? [...gateFields(group), ...pulserFields(group)] : []),
    ];
  if (section === 'group') return group ? groupFields(group) : [];
  if (section !== 'probe') return [];
  return [
    ...(probe ? ['probe.kind', ...PROBE_FIELDS[probe.kind]] : []),
    ...(wedge
      ? wedge.contour === 'flat'
        ? WEDGE_FIELDS.filter((f) => f !== 'wedge.radius')
        : WEDGE_FIELDS
      : []),
  ];
}

export const SPEED_FIELDS = ['prf', 'averages', 'sampling'].map((k) => `signal.${k}`);
const SIGNAL_FIELDS = [
  'hole',
  'path',
  'correction',
  'disc',
  'surfaceLoss',
  'transfer',
  'noise',
  'length',
  'step',
  'wallLimit',
  'lost',
  'lostFrom',
  'lostTo',
].map((k) => `signal.${k}`);
/** The flat reflector is asked for only when it is the reference. */
export const signalFields = ({ signal, groups }: Project) =>
  SIGNAL_FIELDS.filter(
    (f) =>
      (f !== 'signal.disc' || signal.correction === 'dgs') &&
      // A wall map needs a group that can look straight down.
      (f !== 'signal.wallLimit' || groups.some((g) => g.wave === 'L' && !isPair(g.kind))) &&
      // Lost contact is asked for with a zonal scan. It holds for all groups, so it stays in sight while it is set.
      (f !== 'signal.lost' || signal.lost > 0 || groups.some((g) => g.kind === 'zonal')) &&
      (!['signal.lostFrom', 'signal.lostTo'].includes(f) || signal.lost > 0),
  );
const MATERIAL_FIELDS = [
  'group',
  'cL',
  'cT',
  'density',
  'coarse',
  'attL1',
  'attL4',
  'attT1',
  'attT4',
  'temperature',
  'cLT',
  'cTT',
].map((k) => `material.${k}`);
const WEDGE_FIELDS = [
  'wave',
  'nominal',
  'angle',
  'velocity',
  'temperature',
  'velocityT',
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
