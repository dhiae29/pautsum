import type { Group, GroupKind } from './groups.ts';
import type { Project } from './project.ts';

/** The four ways this app sets up a scan. Each has its own list of values. */
export type Technique = 'ut' | 'pa' | 'tofd' | 'tfm';

export const TECHNIQUE: Record<GroupKind, Technique> = {
  conventional: 'ut',
  single: 'ut',
  'pitch-catch': 'ut',
  tandem: 'ut',
  through: 'ut',
  surface: 'ut',
  sector: 'pa',
  linear: 'pa',
  compound: 'pa',
  zonal: 'pa',
  tofd: 'tofd',
  tfm: 'tfm',
};

/** One line of the checklist. `fields`: the first one with a value is shown. Our own list, not an official table. */
export interface Item {
  id: string;
  fields: readonly string[];
}

const ITEMS = {
  material: { id: 'material', fields: ['material.name'] },
  speed: { id: 'speed', fields: ['material.cL'] },
  thickness: { id: 'thickness', fields: ['part.thickness'] },
  probe: { id: 'probe', fields: ['probe.name'] },
  frequency: { id: 'frequency', fields: ['probe.frequency'] },
  angle: { id: 'angle', fields: ['group.angle'] },
  hole: { id: 'hole', fields: ['signal.hole'] },
  path: { id: 'path', fields: ['signal.path'] },
  correction: { id: 'correction', fields: ['signal.correction'] },
  noise: { id: 'noise', fields: ['signal.noise'] },
  wedge: { id: 'wedge', fields: ['wedge.angle'] },
  wave: { id: 'wave', fields: ['group.wave'] },
  offset: { id: 'offset', fields: ['group.offset'] },
} satisfies Record<string, Item>;

const COMMON = [ITEMS.material, ITEMS.speed, ITEMS.thickness, ITEMS.probe, ITEMS.frequency, ITEMS.angle];
const SIGNAL = [ITEMS.hole, ITEMS.path, ITEMS.correction, ITEMS.noise];
const ELEMENT = { id: 'element', fields: ['probe.diameter', 'probe.length'] };
const ARRAY = [
  { id: 'elements', fields: ['probe.elements'] },
  { id: 'element', fields: ['probe.length', 'probe.diameter'] },
  { id: 'width', fields: ['probe.width'] },
  { id: 'first', fields: ['group.first'] },
  { id: 'active', fields: ['group.active'] },
];

export const CHECKLIST: Record<Technique, readonly Item[]> = {
  ut: [...COMMON, ELEMENT, ITEMS.wedge, ITEMS.wave, ...SIGNAL],
  pa: [...COMMON, ...ARRAY, { id: 'step', fields: ['group.step'] }, ITEMS.wedge, ITEMS.wave, ...SIGNAL],
  tofd: [...COMMON, ELEMENT, ITEMS.offset, ...SIGNAL],
  tfm: [...COMMON, ...ARRAY, ITEMS.wedge, { id: 'gridLimit', fields: ['plan.gridLimit'] }, ...SIGNAL],
};

export type Note = { clause: string; limit: string };
export type Notes = Project['checklist'];

export interface Row {
  id: string;
  /** The field the value came from, null when no field has a value. */
  field: string | null;
  /** Null: not set in the project. The screen shows a warning. Never guessed. */
  value: number | string | null;
  note: Note;
}

const EMPTY: Note = { clause: '', limit: '' };
export const noteKey = (technique: Technique, id: string) => `${technique}.${id}`;

/** The value of a field on the group it belongs to. Null when the field is not set. */
function read(project: Project, group: Group, field: string): number | string | null {
  const [top = '', key = ''] = field.split('.');
  const from: Record<string, object | null | undefined> = {
    group,
    probe: group.probe,
    wedge: group.wedge,
    material: project.material,
    part: project.part,
    signal: project.signal,
    plan: project.plan,
  };
  const value = (from[top] as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === 'number' || typeof value === 'string' ? value : null;
}

/** The first group of a technique, unless an index is given. */
export function groupFor(project: Project, technique: Technique, index?: number): Group | null {
  if (index !== undefined) return project.groups[index] ?? null;
  return project.groups.find((g) => TECHNIQUE[g.kind] === technique) ?? null;
}

/** Rows of the checklist for one technique, with the user's clause and limit for each. */
export function checklistOf(project: Project, technique: Technique, index?: number): Row[] {
  const group = groupFor(project, technique, index);
  if (!group) return [];
  return CHECKLIST[technique].map((item) => {
    const field = item.fields.find((f) => read(project, group, f) !== null) ?? null;
    return {
      id: item.id,
      field,
      value: field ? read(project, group, field) : null,
      note: project.checklist[noteKey(technique, item.id)] ?? EMPTY,
    };
  });
}

/** Sets the clause or the limit the user types for one line. Returns a new project. */
export function withNote(project: Project, technique: Technique, id: string, change: Partial<Note>): Project {
  const key = noteKey(technique, id);
  const note = { ...EMPTY, ...project.checklist[key], ...change };
  return { ...project, checklist: { ...project.checklist, [key]: note } };
}
