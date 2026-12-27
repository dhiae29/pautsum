import type { Field } from './fields.ts';
import type { Box, Edge, Point } from './geometry.ts';

/** Reasons why numbers that are fine alone cannot be together. The screen turns them into words. */
export type Reason =
  | 'rootFaceTooThick'
  | 'grooveTooDeep'
  | 'radiusTooLarge'
  | 'partTooNarrow'
  | 'partTooWide'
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
  | 'taperTooClose'
  | 'capTooHigh'
  | 'fillTooDeep'
  | 'crotchTooLarge'
  | 'headRadii'
  | 'backingNotFlat'
  | 'backingTooNarrow'
  | 'repairTooDeep'
  | 'repairOutside'
  | 'cladPart'
  | 'cladTooThick'
  | 'cladStep';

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
  /** Faces between the buttering and the weld, left and right, from top to bottom. */
  butter?: [Edge[], Edge[]];
  /** A repair as a closed outline: its surface, then the ground groove. */
  repair?: Edge[];
  /** Between the base metal and the clad, from left to right. */
  bond?: Edge[];
  dims: Dimension[];
  /** What to show first. null: everything. */
  focus: Box | null;
}
