import type { Field } from './fields.ts';
import { missing, type Entry } from './library/records.ts';
import type { Project } from './project.ts';
import { sectionOf } from './section.ts';

/** Things the user should know about a valid project. What the beams do is checked in the physics package. */
export type Check =
  | { code: 'noWeldArea' | 'noHaz'; step: 'weld' }
  | { code: 'coarse'; step: 'material' }
  | { code: 'missing'; step: 'material' | 'probe'; type: Entry['type']; fields: Field[]; group?: number };

/** A cap on two plates that touch is not a weld yet. */
function hasMetal(project: Project): boolean {
  const w = project.weld as unknown as Record<string, number>;
  return 'capShape' in w
    ? ['rootGap', 'bevel', 'bevelBack', 'bevelTop', 'radius', 'buttering', 'peaking'].some((k) => w[k])
    : sectionOf(project).welds.length > 0;
}

export function checkProject(project: Project): Check[] {
  const { weld, material, groups } = project;
  const found: Check[] = [];
  if (weld && !hasMetal(project)) found.push({ code: 'noWeldArea', step: 'weld' });
  if (weld?.haz === 0) found.push({ code: 'noHaz', step: 'weld' });
  if (material.coarse === 'yes') found.push({ code: 'coarse', step: 'material' });
  const entries: [Entry, number | undefined][] = [[{ type: 'material', record: material }, undefined]];
  groups.forEach(({ probe, wedge }, i) => {
    if (probe) entries.push([{ type: 'probe', record: probe }, i]);
    if (wedge) entries.push([{ type: 'wedge', record: wedge }, i]);
  });
  for (const [e, group] of entries) {
    const fields = missing(e);
    if (!fields.length) continue;
    const step = e.type === 'material' ? 'material' : 'probe';
    found.push({ code: 'missing', step, type: e.type, fields, ...(group === undefined ? {} : { group }) });
  }
  return found;
}
