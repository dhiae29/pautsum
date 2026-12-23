import { OPEN_ACCESS, sectionOf, type Point, type Project } from '@ultrasim/core';
import { planGroup } from './beams.ts';
import { coverageOf, gridOf, type Coverage, type Loose } from './coverage.ts';

/** Why no beam counts there, the first that is true. never: also none of the changes tried here would reach it. */
export type Why = 'access' | 'leg' | 'apart' | 'deadZone' | 'moreLegs' | 'never';

/** A connected piece of the weld or its heat-affected zone that no beam reached. */
export interface Missed {
  zone: 'weld' | 'haz';
  why: Why;
  /** Of the whole weld, or of the whole zone. */
  share: number;
  /** Corners of the box around it, on the drawing. */
  from: Point;
  to: Point;
}

const MOST = 12;
/** Smaller pieces are edges of the grid, not places to look at. */
const LEAST_CELLS = 4;

/**
 * Tries what would let the sound in: free access, all legs of the beams, beams without a limit to their distance, no
 * dead zones, one more leg. Takes up to six times the coverage: call it next to the screen.
 */
export function missedOf(project: Project, coverage: Coverage): Missed[] {
  const grid = gridOf(sectionOf(project));
  if (!grid) return [];
  const { kind, nx } = grid;
  const why: (Why | null)[] = Array.from(kind, (k, i) => (k && !coverage.seen[i] ? 'never' : null));
  if (!why.includes('never')) return [];
  const attempt = (name: Why, of: Project, loose: Loose = {}) => {
    if (!why.includes('never')) return;
    const seen = coverageOf(
      of,
      of.groups.map((g) => planGroup(of, g)),
      loose,
    )?.seen;
    if (seen) why.forEach((w, i) => w === 'never' && seen[i] && (why[i] = name));
  };
  const { sides, faces, obstructions } = project.access;
  if (sides !== 'both' || faces !== 'both' || obstructions.length)
    attempt('access', { ...project, access: OPEN_ACCESS });
  if (project.groups.some((g) => g.legFrom > 1)) attempt('leg', project, { allLegs: true });
  attempt('apart', project, { apart: true });
  if (project.groups.some((g) => g.kind === 'tofd')) attempt('deadZone', project, { deadZones: true });
  attempt('moreLegs', {
    ...project,
    groups: project.groups.map((g) => ({ ...g, legTo: Math.min(8, g.legTo + 1) })),
  });

  const all = [0, 0, 0];
  for (const k of kind) all[k] = (all[k] as number) + 1;
  const done = new Uint8Array(kind.length);
  const found: Missed[] = [];
  const middle = (i: number): Point => [
    grid.x0 + ((i % nx) + 0.5) * grid.step,
    grid.z0 + (Math.floor(i / nx) + 0.5) * grid.step,
  ];
  why.forEach((reason, start) => {
    if (!reason || done[start]) return;
    const cells = [start];
    done[start] = 1;
    for (const i of cells)
      for (const j of [i % nx ? i - 1 : -1, (i + 1) % nx ? i + 1 : -1, i - nx, i + nx])
        if (j >= 0 && j < kind.length && !done[j] && why[j] === reason && kind[j] === kind[start]) {
          done[j] = 1;
          cells.push(j);
        }
    if (cells.length < LEAST_CELLS) return;
    let [x1, z1, x2, z2] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const i of cells) {
      const [x, z] = middle(i);
      [x1, x2, z1, z2] = [Math.min(x1, x), Math.max(x2, x), Math.min(z1, z), Math.max(z2, z)];
    }
    const h = grid.step / 2;
    found.push({
      zone: kind[start] === 1 ? 'weld' : 'haz',
      why: reason,
      share: cells.length / (all[kind[start] as number] as number),
      from: [x1 - h, z1 - h],
      to: [x2 + h, z2 + h],
    });
  });
  return found.sort((a, b) => b.share - a.share).slice(0, MOST);
}
