import {
  arcOf,
  distance,
  isPair,
  sectionOf,
  type Drop,
  type Edge,
  type Group,
  type Hint,
  type Indication as Kept,
  type Point,
  type Project,
} from '@ultrasim/core';
import type { Beam, GroupPlan } from '../beams/beams.ts';
import { halfDrop, gatesOf, heights, placeOn, readGate, signalAt, type Scans, type Screen } from './views.ts';

/** One echo of the scan with its size as an inspector reads it. */
export interface Found extends Omit<Kept, 'name' | 'group'> {
  beam: number;
  place: number;
  path: number;
}

const MOST = 40;

/** Shortest way from a point to an edge. */
export function awayFrom(e: Edge, [x, z]: Point): number {
  if (e.bulge) {
    const { c, r, start, sweep } = arcOf(e);
    const turn = Math.sign(sweep) * (Math.atan2(z - c[1], x - c[0]) - start);
    const on = ((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) <= Math.abs(sweep);
    return on ? Math.abs(distance(c, [x, z]) - r) : Math.min(distance(e.a, [x, z]), distance(e.b, [x, z]));
  }
  const [dx, dz] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
  const t = Math.max(0, Math.min(1, ((x - e.a[0]) * dx + (z - e.a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - e.a[0] - t * dx, z - e.a[1] - t * dz);
}

const nearest = (edges: readonly Edge[], p: Point) => Math.min(Infinity, ...edges.map((e) => awayFrom(e, p)));

/** Half of the depth between two probes that a sound path of a pair belongs to. */
const depthOfPair = (group: Group, plan: GroupPlan, path: number) => {
  const first = plan.beams[0]?.legs[0];
  const half = group.pcs / 2;
  if (!first || path < half) return null;
  return first.a[1] + (Math.sign(first.b[1] - first.a[1]) || 1) * Math.sqrt(path * path - half * half);
};

/**
 * Finds the echoes in gate A over the whole scan: places and beams over the gate that touch each other are one
 * indication. Sizes by the drop, 6 or 12 dB, from its highest echo.
 */
export function indicationsOf(
  project: Project,
  group: Group,
  plan: GroupPlan,
  screen: Screen,
  { top }: Pick<Scans, 'top'>,
  drop: Drop,
): Found[] {
  const { beams, dt, c } = screen.signals;
  const places = top.length / beams;
  const { step } = project.signal;
  const section = sectionOf(project);
  const loops = [...section.solids, ...section.welds].flat();
  const surfaces = loops.filter((e) => e.role !== 'fusion' && e.role !== 'side');
  const fusion = loops.filter((e) => e.role === 'fusion');
  const pair = isPair(group.kind);
  // Through-transmission: a flaw is a loss there, not an echo.
  if (group.kind === 'tandem' || group.kind === 'through') return [];
  if (group.kind !== 'zonal' && !(group.gateATo > group.gateAFrom)) return [];

  const seen = new Uint8Array(top.length);
  const found: Found[] = [];
  const order = Array.from(top.keys())
    .filter((i) => (top[i] as number) >= group.gateALevel)
    .sort((a, b) => (top[b] as number) - (top[a] as number));
  for (const i of order) {
    if (seen[i]) continue;
    // Everything over the gate that hangs together with this highest echo.
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const k = stack.pop() as number;
      const [p, b] = [Math.floor(k / beams), k % beams];
      for (let q = Math.max(0, p - 1); q <= Math.min(places - 1, p + 1); q++)
        for (let d = Math.max(0, b - 1); d <= Math.min(beams - 1, b + 1); d++) {
          const n = q * beams + d;
          if (seen[n] || (top[n] as number) < group.gateALevel) continue;
          seen[n] = 1;
          stack.push(n);
        }
    }
    if (found.length === MOST) break;
    const [place, beam] = [Math.floor(i / beams), i % beams];
    const peakIn = (b: number) => {
      const h = heights(signalAt(screen, b, place));
      const gate = gatesOf(group, plan.beams[b], h, dt, c).find((g) => g.name === 'A');
      return gate ? readGate(gate, h, dt, c) : null;
    };
    const peak = peakIn(beam);
    if (!peak) continue;
    const spot = pair ? null : placeOn(plan.beams[beam] as Beam, peak.path);
    const z = pair ? depthOfPair(group, plan, peak.path) : (spot?.z ?? null);
    if (z === null) continue;
    const line = Array.from({ length: places }, (_, p) => top[p * beams + beam] as number);
    const size = halfDrop(line, step, group.gateALevel, drop, place);

    // Beams on both sides of the best one, as long as they stay over the drop.
    const least = peak.height * 10 ** (-drop / 20);
    const depths: number[] = [];
    if (!pair && beams > 1)
      for (const way of [-1, 1])
        for (let b = beam; b >= 0 && b < beams; b += way) {
          const r = peakIn(b);
          const at = r && r.height >= least ? placeOn(plan.beams[b] as Beam, r.path) : null;
          if (!at || at.leg !== spot?.leg) break;
          depths.push(at.z);
        }
    const reach: [number, number] | null = depths.length ? [Math.min(...depths), Math.max(...depths)] : null;
    const x = spot?.x ?? null;
    const away =
      x === null ? null : Math.min(...(reach ?? [z]).concat(z).map((d) => nearest(surfaces, [x, d])));
    found.push({
      beam,
      place,
      angle: (plan.beams[beam] as Beam).angle,
      drop,
      height: peak.height,
      path: peak.path,
      x,
      z,
      along: size ? (size.from + size.to) / 2 : (place - (places - 1) / 2) * step,
      length: size?.length ?? null,
      depths: reach,
      ligament: away,
      hint: hintOf(x === null ? null : [x, z]),
    });

    function hintOf(at: Point | null): Hint {
      // Weld shape gives an echo all along the scan; a flaw has an end.
      if (!size) return 'shape';
      const long = size.length > 10e-3;
      if (!at) return long ? 'inside' : 'point';
      const near = (role: Edge['role'][], room: number) =>
        nearest(
          loops.filter((e) => role.includes(e.role)),
          at,
        ) < room;
      if (near(['root'], 2.5e-3)) return 'root';
      if (nearest(surfaces, at) < 2e-3) return 'surface';
      if (nearest(fusion, at) < 1.5e-3) return 'fusion';
      const { x1, x2 } = section.focus ?? { x1: -Infinity, x2: Infinity };
      if (!fusion.length || at[0] < x1 || at[0] > x2) return 'plate';
      return long ? 'inside' : 'point';
    }
  }
  return found;
}

/**
 * Diameter of the flat round reflector, square to the beam, that would give this echo: small flat reflectors give
 * echoes that grow with their area (sources: docs/VALIDATION.md, phase 16). `against`: dB over the echo of
 * a reflector of diameter `known` at the same distance.
 */
export const equalDisc = (against: number, known: number) => known * 10 ** (against / 40);

/**
 * The curve that a point draws in a TOFD scan along the weld, as half the sound path: the probes stand `half` to each
 * side of it, and `along` before or behind it.
 */
export const pointCurve = (half: number, depth: number, along: number) => Math.hypot(half, depth, along);
/** The same for a parallel scan, across the weld: both probes stand `across` beside the point. */
export const passCurve = (half: number, depth: number, across: number) =>
  (Math.hypot(half + across, depth) + Math.hypot(half - across, depth)) / 2;
