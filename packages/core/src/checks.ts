import { capHalfWidth, type Project } from './project.ts';

/** Things the user should know about a valid project. Coverage and beam checks join here in phase 5. */
export type Check = 'noWeldArea' | 'noHaz';

export function checkProject({ part, weld }: Project): Check[] {
  const found: Check[] = [];
  if (capHalfWidth(part.thickness, weld) === 0) found.push('noWeldArea');
  if (weld.haz === 0) found.push('noHaz');
  return found;
}
