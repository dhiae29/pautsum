import {
  needsFlat,
  isPair,
  arcOf,
  fusedOf,
  pointsOf,
  sectionOf,
  type Edge,
  type Group,
  type Point,
  type Project,
  type Section,
} from '@ultrasim/core';
import { raysBetween, type Beam, type GroupPlan } from './beams.ts';
import { nearestTo, standAt, surfaceOf } from '../surface.ts';
import { deadZones } from '../tofd.ts';
import { piecesOf, pointOn, type Leg } from '../trace.ts';
import { DEG, pulseLength } from '../waves.ts';

/** Cells over the weld and its heat-affected zone. */
export interface Grid {
  x0: number;
  z0: number;
  step: number;
  nx: number;
  nz: number;
  /** 0: outside. 1: weld. 2: heat-affected zone. */
  kind: Uint8Array;
}

const CELL = 0.25e-3;
const MOST_CELLS = 300_000;
const memo = new WeakMap<Section, Grid | null>();

/** Runs over the cells with their middle in a closed outline (even-odd rule). */
function fill(g: Grid, outline: readonly Point[], each: (cell: number) => void) {
  let [low, high] = [Infinity, -Infinity];
  for (const [, z] of outline) [low, high] = [Math.min(low, z), Math.max(high, z)];
  const from = Math.max(0, Math.ceil((low - g.z0) / g.step - 0.5));
  const to = Math.min(g.nz - 1, Math.floor((high - g.z0) / g.step - 0.5));
  for (let j = from; j <= to; j++) {
    const z = g.z0 + (j + 0.5) * g.step;
    const cuts: number[] = [];
    for (let i = 0, k = outline.length - 1; i < outline.length; k = i++) {
      const [ax, az] = outline[k] as Point;
      const [bx, bz] = outline[i] as Point;
      if (az > z !== bz > z) cuts.push(ax + ((z - az) / (bz - az)) * (bx - ax));
    }
    cuts.sort((a, b) => a - b);
    for (let c = 0; c + 1 < cuts.length; c += 2) {
      const a = Math.max(0, Math.ceil(((cuts[c] as number) - g.x0) / g.step - 0.5));
      const b = Math.min(g.nx - 1, Math.ceil(((cuts[c + 1] as number) - g.x0) / g.step - 0.5) - 1);
      for (let i = a; i <= b; i++) each(j * g.nx + i);
    }
  }
}

export function gridOf(section: Section): Grid | null {
  const known = memo.get(section);
  if (known !== undefined) return known;
  let grid: Grid | null = null;
  if (section.welds.length) {
    const points = [...section.welds, ...section.hazAreas, section.repair ?? []].flatMap(pointsOf);
    const xs = points.map(([x]) => x);
    const zs = points.map(([, z]) => z);
    const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
    const [w, h] = [Math.max(...xs) - x0, Math.max(...zs) - z0];
    const step = Math.max(CELL, Math.sqrt((w * h) / MOST_CELLS));
    const [nx, nz] = [Math.ceil(w / step), Math.ceil(h / step)];
    grid = { x0, z0, step, nx, nz, kind: new Uint8Array(nx * nz) };
    const { kind } = grid;
    const solid = new Uint8Array(nx * nz);
    for (const loop of section.solids) fill(grid, pointsOf(loop), (i) => (solid[i] = 1));
    for (const loop of section.hazAreas) fill(grid, pointsOf(loop), (i) => solid[i] && (kind[i] = 2));
    for (const loop of section.welds) fill(grid, pointsOf(loop), (i) => (kind[i] = 1));
    if (section.repair) fill(grid, pointsOf(section.repair), (i) => solid[i] && (kind[i] = 1));
  }
  memo.set(section, grid);
  return grid;
}

/**
 * Width of the beam for an echo at -6 dB, metres, at a distance in the part: 0.886 w s / W, twice the half angle of
 * PHYSICS.md 3.1 for a straight aperture. Without a focus it is taken never smaller than at the near field end, where
 * this gives 0.22 W. With a focus the cone from the aperture to the focus counts too. The way in the wedge is left out,
 * which makes the width smaller: gaps show early, not late. An estimate, until the beam itself is worked out.
 */
export function beamWidth(beam: Beam, s: number, wavelength: number): number | null {
  const { size, focus } = beam;
  if (!size) return null;
  const far = (0.886 * wavelength * s) / size;
  return Math.max(far, focus ? size * Math.abs(1 - s / focus) : 0.22 * size);
}

/** Place of a beam after a way s through the part. null: it has ended. */
function at(legs: readonly Leg[], s: number): Point | null {
  let left = s;
  for (const leg of legs) {
    if (left <= leg.length) return pointOn(leg, left / leg.length);
    left -= leg.length;
  }
  return null;
}

/** A place on a fusion face and the smallest angle between a beam and the line square to it. */
export interface FaceResult {
  /** Both ends of the face, on the drawing. */
  a: Point;
  b: Point;
  /** For each equal piece of the face, degrees. null: no beam arrives. */
  angles: (number | null)[];
}

export interface Coverage {
  grid: Grid;
  /** For each cell: 1 when at least one group sees it. */
  seen: Uint8Array;
  weld: number;
  haz: number | null;
  faces: FaceResult[];
  /** Groups that were not counted, and why. */
  skipped: {
    group: number;
    why: 'oneBeam' | 'oneZone' | 'noPulse' | 'tfm' | 'along' | 'through' | 'surface' | 'zonal';
  }[];
}

/** Rules that are not applied, to find out why a place was not reached (missed.ts). */
export interface Loose {
  allLegs?: true;
  /** Beams may lie further apart than one beam is wide. */
  apart?: true;
  deadZones?: true;
}

/** Distance between neighbouring rays in the metal, and pieces of a fusion face. */
const FINE = 1e-3;

/**
 * What the beams sweep. Between two neighbouring beams everything counts, as long as they are not further apart than
 * one beam is wide. Outside the first and the last beam nothing counts. Pairs: what both cones see, less the dead zones.
 */
export function coverageOf(
  project: Project,
  plans: readonly GroupPlan[],
  loose: Loose = {},
): Coverage | null {
  const section = sectionOf(project);
  const grid = gridOf(section);
  if (!grid) return null;
  const seen = new Uint8Array(grid.kind.length);
  const see = (i: number) => void (seen[i] = 1);
  const skipped: Coverage['skipped'] = [];
  const fused = fusedOf(section);
  const faces = fused.map((edge): FaceResult => {
    const n = Math.max(1, Math.round(lengthOf(edge) / FINE));
    return { a: edge.a, b: edge.b, angles: Array.from({ length: n }, () => null) };
  });

  plans.forEach((plan, index) => {
    const group = project.groups[index] as Group;
    const { beams } = plan;
    // TFM has no beams: its sensitivity map shows what it sees.
    if (group.kind === 'tfm') return void skipped.push({ group: index, why: 'tfm' });
    if (!beams.length) return;
    if (needsFlat(group)) return void skipped.push({ group: index, why: 'along' });
    if (group.kind === 'zonal') return void skipped.push({ group: index, why: 'zonal' });
    if (group.kind === 'through') return void skipped.push({ group: index, why: 'through' });
    if (group.kind === 'surface') return void skipped.push({ group: index, why: 'surface' });
    if (isPair(group.kind)) {
      if (!seePair(project, group, plan, grid, see, loose.deadZones))
        skipped.push({ group: index, why: 'noPulse' });
      return;
    }
    if (group.kind === 'tandem') return void skipped.push({ group: index, why: 'oneZone' });
    if (beams.length === 1) skipped.push({ group: index, why: 'oneBeam' });
    const legs = { from: loose.allLegs ? 0 : group.legFrom - 1, to: group.legTo - 1 };
    if (beams.length === 1) return meetFaces([(beams[0] as Beam).legs], () => true, legs, fused, faces);
    for (let i = 0; i + 1 < beams.length; i++) {
      const [a, b] = [beams[i] as Beam, beams[i + 1] as Beam];
      if (b.afterGap) continue;
      const reach = Math.max(sum(a.legs), sum(b.legs));
      const apart = Math.abs(a.s - b.s) + Math.abs(a.angle - b.angle) * DEG * reach;
      const rays = raysBetween(project, group, a, b, Math.min(200, Math.max(1, Math.ceil(apart / FINE))));
      const close = (s: number) => {
        const [p, q] = [at(a.legs, s), at(b.legs, s)];
        const wide = Math.min(
          beamWidth(a, s, plan.wavelength) ?? Infinity,
          beamWidth(b, s, plan.wavelength) ?? Infinity,
        );
        // Where one beam has ended there is nothing to compare: the rays in between have their own ends.
        return loose.apart || !p || !q || Math.hypot(p[0] - q[0], p[1] - q[1]) <= wide;
      };
      for (let k = 0; k + 1 < rays.length; k++)
        for (let l = legs.from; l <= legs.to; l++)
          sweep(rays[k] as Leg[], rays[k + 1] as Leg[], l, close, grid, see);
      meetFaces(rays, close, legs, fused, faces);
    }
  });

  const all = [0, 0, 0];
  const good = [0, 0, 0];
  grid.kind.forEach((k, i) => {
    (all[k] as number)++;
    if (seen[i]) (good[k] as number)++;
  });
  return {
    grid,
    seen,
    weld: (good[1] as number) / (all[1] as number),
    haz: all[2] ? (good[2] as number) / all[2] : null,
    faces,
    skipped,
  };
}

const sum = (legs: readonly Leg[]) => legs.reduce((s, l) => s + l.length, 0);
const lengthOf = (e: Edge) => {
  const arc = e.bulge === 0 ? null : arcOf(e);
  return arc ? Math.abs(arc.sweep) * arc.r : Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
};

const PIECES = 12;
function sweep(
  one: Leg[],
  two: Leg[],
  l: number,
  close: (s: number) => boolean,
  grid: Grid,
  see: (i: number) => void,
) {
  const [a, b] = [one[l], two[l]];
  if (!a || !b) return;
  const before = (sum(one.slice(0, l)) + sum(two.slice(0, l))) / 2;
  const long = (a.length + b.length) / 2;
  const strip = (from: number, to: number) => {
    // A way that bends at the clad is filled in short pieces.
    const n = a.via || b.via ? PIECES : 1;
    const at = (i: number) => from + ((to - from) * i) / n;
    for (let i = 0; to > from && i < n; i++) {
      const [s, e] = [at(i), at(i + 1)];
      fill(grid, [pointOn(a, s), pointOn(a, e), pointOn(b, e), pointOn(b, s)], see);
    }
  };
  const good = (t: number) => close(before + t * long);
  let from = 0;
  let was = good(0);
  for (let i = 1; i <= PIECES; i++) {
    const now = good(i / PIECES);
    if (now !== was) {
      let [lo, hi] = [(i - 1) / PIECES, i / PIECES];
      for (let k = 0; k < 8; k++) {
        const mid = (lo + hi) / 2;
        if (good(mid) === was) lo = mid;
        else hi = mid;
      }
      if (was) strip(from, lo);
      from = lo;
      was = now;
    }
  }
  if (was) strip(from, 1);
}

/** Where a leg crosses a face: share of the way, share of the face, angle from the line square to it. */
function cross(leg: Leg, edge: Edge): ReturnType<typeof crossLine> {
  const pieces = piecesOf(leg);
  const long = pieces.map(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]));
  const whole = long.reduce((sum, l) => sum + l, 0);
  let before = 0;
  return pieces.flatMap((piece, i) => {
    const l = long[i] as number;
    const hits = crossLine(piece, edge).map((h) => ({ ...h, s: (before + h.s * l) / whole }));
    before += l;
    return hits;
  });
}

function crossLine(leg: Pick<Leg, 'a' | 'b'>, edge: Edge): { s: number; t: number; angle: number }[] {
  const [dx, dz] = [leg.b[0] - leg.a[0], leg.b[1] - leg.a[1]];
  const l = Math.hypot(dx, dz);
  const arc = edge.bulge === 0 ? null : arcOf(edge);
  const tilt = (nx: number, nz: number) =>
    Math.acos(Math.min(1, Math.abs(dx * nx + dz * nz) / (l * Math.hypot(nx, nz)))) / DEG;
  const [ex, ez] = [edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]];
  if (!arc) {
    const det = ex * dz - ez * dx;
    if (det === 0) return [];
    const [wx, wz] = [edge.a[0] - leg.a[0], edge.a[1] - leg.a[1]];
    const s = (ex * wz - ez * wx) / det;
    const t = (wz * dx - wx * dz) / det;
    return s >= 0 && s <= 1 && t >= 0 && t <= 1 ? [{ s, t, angle: tilt(-ez, ex) }] : [];
  }
  const [wx, wz] = [leg.a[0] - arc.c[0], leg.a[1] - arc.c[1]];
  const b = (wx * dx + wz * dz) / (l * l);
  const root = b * b - (wx * wx + wz * wz - arc.r * arc.r) / (l * l);
  if (root < 0) return [];
  return [-b - Math.sqrt(root), -b + Math.sqrt(root)].flatMap((s) => {
    const [nx, nz] = [wx + s * dx, wz + s * dz];
    let turn = (Math.atan2(nz, nx) - arc.start) * Math.sign(arc.sweep);
    turn -= 2 * Math.PI * Math.floor(turn / (2 * Math.PI));
    const t = turn / Math.abs(arc.sweep);
    return s >= 0 && s <= 1 && t <= 1 ? [{ s, t, angle: tilt(nx, nz) }] : [];
  });
}

/** The smallest angle on every piece of every fusion face. Between two rays that both arrive the angle runs evenly. */
function meetFaces(
  rays: Leg[][],
  close: (s: number) => boolean,
  legs: { from: number; to: number },
  fused: Edge[],
  faces: FaceResult[],
) {
  fused.forEach((edge, f) => {
    const { angles } = faces[f] as FaceResult;
    const n = angles.length;
    const keep = (i: number, angle: number) => {
      const old = angles[i];
      if (old == null || angle < old) angles[i] = angle;
    };
    for (let l = legs.from; l <= legs.to; l++) {
      let last: { t: number; angle: number }[] = [];
      for (const ray of rays) {
        const leg = ray[l];
        const before = sum(ray.slice(0, l));
        const now = leg ? cross(leg, edge).filter(({ s }) => close(before + s * leg.length)) : [];
        now.forEach((hit, k) => {
          const i = Math.min(n - 1, Math.floor(hit.t * n));
          keep(i, hit.angle);
          const old = last[k];
          if (!old || last.length !== now.length) return;
          const j = Math.min(n - 1, Math.floor(old.t * n));
          for (let m = Math.min(i, j) + 1; m < Math.max(i, j); m++)
            keep(m, old.angle + ((hit.angle - old.angle) * (m - j)) / (i - j));
        });
        last = now;
      }
    }
  });
}

/** What both probes of a pair see. false: the pulse is not known, so the dead zones are not either. */
function seePair(
  project: Project,
  group: Group,
  plan: GroupPlan,
  grid: Grid,
  see: (i: number) => void,
  noZones?: true,
): boolean {
  const { cone, beams, c } = plan;
  const [one, two] = beams;
  const section = sectionOf(project);
  const surface = surfaceOf(section, group.face);
  if (!cone || !one || !two || !surface) return false;
  const middle: Point = [(one.entry[0] + two.entry[0]) / 2, (one.entry[1] + two.entry[1]) / 2];
  const { into } = standAt(surface, (one.s + two.s) / 2);
  const deep = ([x, z]: Point) => (x - middle[0]) * into[0] + (z - middle[1]) * into[1];
  let [low, high] = [0, Infinity];
  if (group.kind === 'tofd' && !noZones) {
    const { frequency, bandwidth } = group.probe ?? {};
    if (!frequency || !bandwidth) return false;
    const other = surfaceOf(section, OPPOSITE[group.face]);
    const wall = other && deep(standAt(other, nearestTo(other, middle)).p);
    const pcs = Math.hypot(two.entry[0] - one.entry[0], two.entry[1] - one.entry[1]);
    const zones = deadZones({ pcs, c }, wall ?? Infinity, pulseLength(frequency, bandwidth));
    low = zones.near;
    if (wall) high = zones.far;
  }
  const angleAt = (beam: Beam, way: 1 | -1) => {
    const { ahead, into: down } = standAt(surface, beam.s);
    const [ex, ez] = beam.entry;
    return (x: number, z: number) =>
      Math.atan2(way * ((x - ex) * ahead[0] + (z - ez) * ahead[1]), (x - ex) * down[0] + (z - ez) * down[1]) /
      DEG;
  };
  const [first, second] = [angleAt(one, 1), angleAt(two, -1)];
  const inside = (angle: number) => angle >= cone.low && angle <= cone.high;
  for (let i = 0; i < grid.kind.length; i++) {
    const x = grid.x0 + ((i % grid.nx) + 0.5) * grid.step;
    const z = grid.z0 + (Math.floor(i / grid.nx) + 0.5) * grid.step;
    const depth = deep([x, z]);
    if (depth > low && depth < high && inside(first(x, z)) && inside(second(x, z))) see(i);
  }
  return true;
}

const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
