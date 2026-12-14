import type { Field } from './fields.ts';
import { missing, type Entry } from './library/records.ts';
import type { Project } from './project.ts';
import { sectionOf } from './section.ts';

/** Things the user should know about a valid project. Coverage and beam checks join here in phase 5. */
export type Check =
  | { code: 'noWeldArea' | 'noHaz'; step: 'weld' }
  | { code: 'coarse'; step: 'material' }
  | { code: 'missing'; step: 'material' | 'probe'; type: Entry['type']; fields: Field[] };

/** A cap on two plates that touch is not a weld yet. */
function hasMetal(project: Project): boolean {
  const w = project.weld as unknown as Record<string, number>;
  return 'capHeight' in w
    ? ['rootGap', 'bevel', 'bevelBack', 'radius'].some((k) => (w[k] ?? 0) > 0)
    : sectionOf(project).welds.length > 0;
}

export function checkProject(project: Project): Check[] {
  const { weld, material, probe, wedge } = project;
  const found: Check[] = [];
  if (weld && !hasMetal(project)) found.push({ code: 'noWeldArea', step: 'weld' });
  if (weld?.haz === 0) found.push({ code: 'noHaz', step: 'weld' });
  if (material.coarse === 'yes') found.push({ code: 'coarse', step: 'material' });
  const entries: Entry[] = [
    { type: 'material', record: material },
    ...(probe ? [{ type: 'probe' as const, record: probe }] : []),
    ...(wedge ? [{ type: 'wedge' as const, record: wedge }] : []),
  ];
  for (const e of entries) {
    const fields = missing(e);
    if (fields.length)
      found.push({
        code: 'missing',
        step: e.type === 'material' ? 'material' : 'probe',
        type: e.type,
        fields,
      });
  }
  return found;
}
