import { arcEdge, boxOf, lines, type Edge } from './geometry.ts';
import type { Part, Weld } from './partTypes.ts';
import { Impossible, type Section } from './sectionTypes.ts';

/** A layer of another metal on the inside of the wall, bonded all over. Even metal: its grain is not known here. */
export interface Clad {
  /** Part of the wall thickness, not added to it. */
  thickness: number;
  cL: number;
  cT: number;
  density: number;
}

/** Parts whose wall is as thick everywhere, so that the layer is too. */
const CLAD_PARTS = ['plate', 'pipe-girth', 'pipe-long', 'plain-plate', 'plain-pipe'];
export const canClad = (part: { kind: string }) => CLAD_PARTS.includes(part.kind);

/** The line between both metals, from left to right. The clad lies below it, or inside it on a round part. */
export function bondOf(section: Section, part: Part, weld: Weld | null, clad: Clad): Edge[] {
  if (!canClad(part)) throw new Impossible('cladPart', 'clad.thickness');
  const { thickness, od, width } = part as { thickness: number; od: number; width: number };
  if (clad.thickness >= thickness) throw new Impossible('cladTooThick', 'clad.thickness');
  const { hiLo = 0, peaking = 0 } = (weld ?? {}) as { hiLo?: number; peaking?: number };
  if (hiLo || peaking) throw new Impossible('cladStep', hiLo ? 'weld.hiLo' : 'weld.peaking');
  const deep = thickness - clad.thickness;
  if (part.kind === 'pipe-long') {
    const outer = od / 2;
    const half = Math.min(width / 2 / outer, 0.95 * Math.PI);
    return [arcEdge([0, outer], outer - deep, -Math.PI / 2 - half, -Math.PI / 2 + half, 'fusion')];
  }
  const { x1, x2 } = boxOf(section.solids.flat());
  return lines('fusion', [x1, deep], [x2, deep]);
}
