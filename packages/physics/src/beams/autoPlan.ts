import { newGroup, sectionOf, type Group, type Probe, type Project, type Wedge } from '@ultrasim/core';
import { planGroup } from './beams.ts';
import { coverageOf, gridOf, type Coverage, type Grid } from './coverage.ts';

const mm = (v: number) => v / 1000;
/** Smaller pieces are edges of the grid, not places to look at (as in missed.ts). */
const LEAST_CELLS = 4;
/** No more sets of groups than this: past it, another probe or technique is the answer. */
const MOST_SETS = 4;
/** Places of the probe that are tried, spread over those where it lies on the surface. */
const OFFSETS = 17;

/** The cells that nothing reached, in pieces that are large enough to count. */
export function openCells({ kind, nx }: Grid, seen: Uint8Array): number {
  const done = new Uint8Array(kind.length);
  let open = 0;
  kind.forEach((k, start) => {
    if (!k || seen[start] || done[start]) return;
    const cells = [start];
    done[start] = 1;
    for (const i of cells)
      for (const j of [i % nx ? i - 1 : -1, (i + 1) % nx ? i + 1 : -1, i - nx, i + nx])
        if (j >= 0 && j < kind.length && kind[j] === k && !seen[j] && !done[j]) {
          done[j] = 1;
          cells.push(j);
        }
    if (cells.length >= LEAST_CELLS) open += cells.length;
  });
  return open;
}

export interface AutoPlan {
  groups: Group[];
  /** Cells that stay open: none means a plan without gaps. */
  open: number;
  coverage: Coverage;
}

/**
 * Looks for sector scans that reach the whole weld and its heat-affected zone. It works out the coverage of many
 * places of the probe, aperture and number of legs, one by one, and takes the set that adds the most, then the next,
 * until nothing is open (greedy set cover, Chvatal 1979: few sets, not always the fewest). Of two sets that add as much,
 * within 1 %, the one that meets the fusion faces nearer to square is taken, then the one with fewer legs.
 */
export function autoPlan(project: Project, probe: Probe, wedge: Wedge | null): AutoPlan | null {
  const grid = gridOf(sectionOf(project));
  if (!grid || !probe.elements) return null;
  const base = newGroup('1', probe, wedge);
  const active = Math.min(16, probe.elements);
  const wall = grid.nz * grid.step;
  const half = (grid.nx * grid.step) / 2;
  // From the edge of the weld to one full skip of the steepest beam that is asked for.
  const far = Math.max(mm(20), 2 * wall * Math.tan((60 * Math.PI) / 180));
  const firsts = [
    ...new Set([1, Math.floor((probe.elements - active) / 2) + 1, probe.elements - active + 1]),
  ];
  const sides = (['before', 'after'] as const).filter(
    (side) => project.access.sides === 'both' || project.access.sides === side,
  );
  const made = (team: readonly Group['side'][], offset: number, first: number, legTo: number) => {
    const groups = team.map((side): Group => ({ ...base, side, offset, first, active, legTo }));
    const plans = groups.map((g) => planGroup(project, g));
    return plans.some((p) => p.trouble.length || !p.beams.length) ? null : { groups, plans };
  };
  /** Some of the places where the wedge lies flat, between the cap and the end of the part. */
  const offsetsOf = (team: readonly Group['side'][]) => {
    const lies = Array.from({ length: Math.ceil((half + far) * 1000) }, (_, i) => mm(i + 1)).filter((o) =>
      made(team, o, 1, 2),
    );
    const some = Array.from(
      { length: OFFSETS },
      (_, k) => lies[Math.round((k * (lies.length - 1)) / (OFFSETS - 1))],
    );
    return [...new Set(some)].filter((o) => o !== undefined);
  };
  interface Tried {
    groups: Group[];
    seen: Uint8Array;
    square: number;
  }
  const tried: Tried[] = [];
  // Both sides at the same distance is easiest to scan. Where only one side has room, each side goes by itself.
  const pair = offsetsOf(sides);
  const teams = pair.length
    ? [{ team: sides, offsets: pair }]
    : sides.map((s) => ({ team: [s], offsets: offsetsOf([s]) }));
  for (const { team, offsets } of teams)
    for (const legTo of [2, 3])
      for (const first of firsts)
        for (const offset of offsets) {
          const now = made(team, offset, first, legTo);
          const c = now && coverageOf({ ...project, groups: now.groups }, now.plans);
          if (!c) continue;
          const met = c.faces.flatMap((f) => f.angles.map((a) => a ?? 90));
          tried.push({
            groups: now.groups,
            seen: c.seen,
            square: met.reduce((s, a) => s + a, 0) / Math.max(1, met.length),
          });
        }
  const seen = new Uint8Array(grid.kind.length);
  const chosen: Group[] = [];
  let open = openCells(grid, seen);
  for (let n = 0; open > 0 && n < MOST_SETS; n++) {
    const next = tried.map((set) => {
      const both = seen.map((s, i) => s | (set.seen[i] as number));
      return { set, both, open: openCells(grid, both) };
    });
    const least = Math.min(...next.map((t) => t.open));
    if (!(least < open)) break;
    const near = next.filter((t) => t.open === least || (least > 0 && t.open - least <= 0.01 * open));
    const best = near.reduce((a, b) => (b.set.square < a.set.square - 0.5 ? b : a));
    seen.set(best.both);
    chosen.push(...best.set.groups);
    open = best.open;
  }
  if (!chosen.length) return null;
  const groups = chosen.map((g, i) => ({ ...g, name: String(i + 1) }));
  const coverage = coverageOf(
    { ...project, groups },
    groups.map((g) => planGroup(project, g)),
  );
  return coverage && { groups, open, coverage };
}
