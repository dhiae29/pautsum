import { flawShape, newFlaw, type Flaw, type FlawKind, type FlawShape } from './flaws.ts';
import type { Point } from './geometry.ts';
import { sectionOf } from './section.ts';
import type { Project } from './project.ts';

const mm = (v: number) => v / 1000;
/** What an exam can hide, with a weld and without one. */
export const examKinds = (project: Pick<Project, 'weld'>): FlawKind[] =>
  project.weld
    ? ['fusion', 'crack', 'rootCrack', 'toe', 'penetration', 'slag', 'porosity']
    : ['corrosion', 'lamination', 'crack'];

/** Where a flaw lies, as an inspector would write it down. */
export interface Place {
  kind: FlawKind;
  /** Its middle across the weld, its upper end and its height. */
  x: number;
  top: number;
  height: number;
  /** Its middle along the weld and its length. */
  along: number;
  length: number;
}
export const PLACE_FIELDS = ['x', 'top', 'height', 'along', 'length'] as const;

const pointsIn = (shape: FlawShape): Point[] => {
  const round = ([x, z]: Point, r: number): Point[] => [
    [x - r, z - r],
    [x + r, z + r],
  ];
  switch (shape.kind) {
    case 'faces':
    case 'body':
    case 'sheet':
      return shape.points;
    case 'tree':
      return shape.rows.flatMap((r) => r.points);
    case 'disc':
      return [shape.a, shape.b];
    case 'circle':
      return round(shape.at, shape.radius);
    case 'pores':
      return shape.pores.flatMap((p) => round(p.at, shape.radius));
  }
};

/** null: the flaw does not lie in the metal. */
export function placeOfFlaw(project: Project, flaw: Flaw): Place | null {
  const shape = flawShape(sectionOf(project), flaw);
  if (!shape) return null;
  const p = pointsIn(shape);
  const [xs, zs] = [p.map((q) => q[0]), p.map((q) => q[1])];
  const top = Math.min(...zs);
  return {
    kind: flaw.kind,
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    top,
    height: Math.max(...zs) - top,
    along: flaw.y,
    length: flaw.length,
  };
}

/** One part in six has no flaw, so that "nothing" can be the right answer. */
const EMPTY = 1 / 6;

/** A flaw for an exam, somewhere in this part. null: nothing is hidden, or nothing fits. */
export function hiddenFlaw(project: Project, random: () => number): Flaw | null {
  if (random() < EMPTY) return null;
  const between = (a: number, b: number) => a + (b - a) * random();
  const kinds = examKinds(project);
  const wall = (project.part as { thickness?: number }).thickness ?? mm(20);
  const scan = project.signal.length;
  for (let i = 0; i < 60; i++) {
    const kind = kinds[Math.floor(random() * kinds.length)] as FlawKind;
    const start = newFlaw(project, kind, 'X');
    const length = between(mm(8), Math.max(mm(10), Math.min(mm(40), scan / 3)));
    const room = Math.max(0, (scan - length) / 2 - mm(5));
    const height = between(mm(1.5), Math.min(mm(5), Math.max(mm(2), wall / 4)));
    const free = kind === 'crack' || kind === 'slag' || kind === 'porosity' || kind === 'lamination';
    const flaw: Flaw = {
      ...start,
      side: random() < 0.5 ? 'before' : 'after',
      length,
      y: between(-room, room),
      height: kind === 'penetration' ? start.height : height,
      ...(kind === 'fusion' || free ? { z: between(0.15, 0.85) * wall } : {}),
      ...(free ? { x: between(-0.25, 0.25) * (project.weld ? wall : 2 * wall) } : {}),
      ...(kind === 'corrosion' ? { x: between(-1, 1) * wall, width: between(mm(10), mm(25)) } : {}),
      ...(kind === 'lamination' ? { width: between(mm(8), mm(25)) } : {}),
    };
    if (placeOfFlaw(project, flaw)) return flaw;
  }
  return null;
}
