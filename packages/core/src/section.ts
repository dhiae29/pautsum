import { buttSection } from './butt.ts';
import { cornerSection } from './corner.ts';
import { boxOf, contains, crossesItself, isClosed, type Box, type Edge, type Point } from './geometry.ts';
import type { Field } from './fields.ts';
import { lapSection } from './lap.ts';
import type { Part, Weld } from './project.ts';
import { solidSection } from './solids.ts';

/** Reasons why numbers that are fine alone cannot be together. The screen turns them into words. */
export type Reason =
  | 'rootFaceTooThick'
  | 'grooveTooDeep'
  | 'radiusTooLarge'
  | 'partTooNarrow'
  | 'wallTooThick'
  | 'counterTooDeep'
  | 'hiLoTooLarge'
  | 'branchesMeet'
  | 'branchTooShort'
  | 'bevelTooWide'
  | 'legTooSmall'
  | 'legTooLarge'
  | 'tooManyThreads'
  | 'boreTooLarge'
  | 'partTooShort'
  | 'keywayOutside'
  | 'stepOrder'
  | 'outlineOpen'
  | 'shapeCrosses'
  | 'taperTooClose';

export class Impossible extends Error {
  readonly reason: Reason;
  readonly field: string;
  constructor(reason: Reason, field: string) {
    super(reason);
    this.reason = reason;
    this.field = field;
  }
}

/** A measure for the drawing: the distance a to b, or an angle opening at a. */
export interface Dimension {
  field: Field;
  side: 'above' | 'below' | 'left' | 'right';
  a: Point;
  b?: Point;
  /** Directions of the two legs, radians. */
  angle?: [from: number, to: number];
}

/** The drawing of a project, worked out from its numbers. Never stored. */
export interface Section {
  /** Every piece of base metal as a closed outline. */
  solids: Edge[][];
  welds: Edge[][];
  /** Edges of the heat-affected zones, open lines. They can run out of the metal and are cut off in the drawing. */
  haz: Edge[][];
  /** The same zones as closed outlines. What lies in a solid and in one of these is HAZ. */
  hazAreas: Edge[][];
  dims: Dimension[];
  /** What to show first. null: everything. */
  focus: Box | null;
}

let last: { key: string; section: Section } | null = null;

/** Throws Impossible when the numbers give no real shape. Keeps the last one: check, drawing and texts all ask. */
export function sectionOf({ part, weld }: { part: Part; weld: Weld | null }): Section {
  const key = JSON.stringify([part, weld]);
  if (last?.key === key) return last.section;
  const section =
    weld === null
      ? solidSection(part)
      : part.kind === 'lap-joint'
        ? lapSection(part as never, weld as never)
        : weld.kind === 'fillet' || weld.kind === 'corner-single' || weld.kind === 'corner-double'
          ? cornerSection(part as never, weld as never)
          : buttSection(part as never, weld as never);
  for (const loop of [...section.solids, ...section.welds]) {
    if (!isClosed(loop)) throw new Impossible('outlineOpen', 'part');
    if (crossesItself(loop)) {
      // A weld over the slope of a taper is the usual cause. Say what to move.
      if (weld && part.kind === 'taper') throw new Impossible('taperTooClose', 'part.taperStart');
      throw new Impossible('shapeCrosses', weld ? 'weld' : 'part');
    }
  }
  last = { key, section };
  return section;
}

/** Is there metal at a point? An outline inside another one is a hole. */
export const metalAt = (s: Section, p: Point): 'weld' | 'part' | null =>
  s.welds.some((w) => contains(w, p))
    ? 'weld'
    : s.solids.filter((o) => contains(o, p)).length % 2
      ? 'part'
      : null;

export const focusOf = (s: Section): Box => s.focus ?? boxOf([...s.solids.flat(), ...s.welds.flat()]);
