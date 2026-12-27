import {
  arcOf,
  flawShape,
  canSkewBeam,
  focusesDeep,
  halfLength,
  type FlawShape,
  hasTwo,
  inSeen,
  scansBeam,
  isPair,
  seenBy,
  sectionOf,
  type Edge,
  type Flaw,
  type Group,
  type Point,
  type Project,
  type Section,
  OPEN_ACCESS,
} from '@ultrasim/core';
import { source3, type Source3 } from '../beams/beam3d.ts';
import { planGroup, planOnBlock, skewOf, steerOf, type Beam, type GroupPlan } from '../beams/beams.ts';
import {
  anyPair,
  alongPart,
  earsOf,
  emptyTrace,
  faceSpot,
  flawEchoes,
  loudAt,
  spotsOf,
  throughEchoes,
  wallEchoes,
  wallPair,
  type Ears,
  type Memo,
  type Patch,
  type Pulse,
  type Reflector,
  type Shot,
  type Trace,
  type Wall,
} from './echo.ts';
import { echoes3, type Ears3, type Spot3, type Stand3 } from './echo3d.ts';
import { lateralEcho } from './lateral.ts';
import { stationsOf, type Filled, type Mute, type Station } from './probe.ts';
import { levelBetween, nearestTo, standAt, surfaceOf, type Surface } from '../surface.ts';
import { DEG } from '../waves.ts';

/** Echoes of one thing for all beams: beam after beam, each `samples` long, carrier taken out. */
export interface Sheet {
  re: Float32Array;
  im: Float32Array;
}

/** Everything that does not change when gain, gates or the place along the weld change. */
export interface GroupSignals {
  /** Seconds between samples. Sample 0 is when the sound enters the part. */
  dt: number;
  samples: number;
  beams: number;
  f0: number;
  /** Speed for the sound path: path = c t / 2. */
  c: number;
  walls: Sheet;
  flaws: {
    sheet: Sheet;
    /** Height when the probe stands beside the middle of the flaw, for each place of the scan: pairs re, im. */
    along: Float32Array;
    /** Scan the way of the beam: the echoes are others at each place. */
    each?: Sheet[];
  }[];
  /** Height of the reference hole along the path of each beam. */
  hole: Float32Array;
  /** Height of the reference hole at the reference path in the middle beam: 80 % of the screen. */
  reference: number;
  /** The reference is the flat round reflector of DGS, not the side-drilled hole. */
  disc: boolean;
  filled: Filled[];
  /** The lateral wave needs a flat surface between the probes. */
  lateral: 'none' | 'flat' | 'interrupted';
}

const reach = (b: Beam) => b.legs.reduce((sum, l) => sum + l.length, 0);

/** How long to listen, in metres of sound path there and back together. */
export const listen = (group: Group, plan: GroupPlan): number => {
  // Never less than the first moments of the screen; Checks says when the range is too short.
  if (group.range > 0) return 2 * Math.max(group.range, (isPair(group.kind) ? group.pcs / 2 : 0) + 5e-3);
  if (group.kind === 'tofd' || group.kind === 'pitch-catch') {
    const depth = Math.max(
      ...plan.beams.flatMap((b) => b.legs.map((l) => Math.abs(l.b[1] - b.entry[1]))),
      5e-3,
    );
    return 2 * Math.hypot(group.pcs / 2, depth) * 1.35 + 5e-3;
  }
  if (group.kind === 'through') return reach(plan.beams[0] as Beam) * 1.5 + 5e-3;
  if (group.kind === 'tandem') return plan.beams.reduce((sum, b) => sum + reach(b), 0) * 1.15;
  return 2 * Math.min(2, Math.max(...plan.beams.map(reach)) * 1.1 + 5e-3);
};

/** The walls of the part near the probes, cut into places. Where the drawing is cut off they fade out. */
export function wallsOf(section: Section, from: readonly Point[], far: number, step: number): Wall[] {
  const free = [...section.solids.flat(), ...section.welds.flat()].filter((e) => e.role !== 'fusion');
  const cutEnds = free.filter((e) => e.role === 'side').flatMap((e) => [e.a, e.b]);
  const walls: Wall[] = [];
  const add = (p: Point, n: Point, size: number, bond: boolean) => {
    if (from.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > far)) return;
    const edge = Math.min(1, ...cutEnds.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) / 15e-3));
    const rim = Math.min(
      1,
      Math.max(...from.map((q) => far - Math.hypot(p[0] - q[0], p[1] - q[1]))) / (0.15 * far),
    );
    const soft = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);
    walls.push({ p, n, size: size * soft(edge) * soft(rim), ...(bond && { bond }) });
  };
  const along = (e: Edge, bond = false) => {
    if (e.role === 'side') return;
    if (e.bulge === 0) {
      const [dx, dz] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      const l = Math.hypot(dx, dz);
      const n = Math.ceil(l / step);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        add([e.a[0] + t * dx, e.a[1] + t * dz], [dz / l, -dx / l], l / n, bond);
      }
      return;
    }
    const { c, r, start, sweep } = arcOf(e);
    const n = Math.ceil((Math.abs(sweep) * r) / step);
    for (let i = 0; i < n; i++) {
      const t = start + ((i + 0.5) / n) * sweep;
      const out: Point = [Math.cos(t), Math.sin(t)];
      add([c[0] + r * out[0], c[1] + r * out[1]], out, (Math.abs(sweep) * r) / n, bond);
    }
  };
  for (const e of free) along(e);
  for (const e of section.bond ?? []) along(e, true);
  return walls;
}

type Row = Omit<Extract<FlawShape, { kind: 'faces' }>, 'kind'>;

/** What a flaw is for the echo chain. half: half its length along the weld. */
export function reflectorsOf(section: Section, flaw: Flaw): { parts: Reflector[]; half: number } | null {
  const shape = flawShape(section, flaw);
  if (!shape) return null;
  const half = halfLength(flaw);
  const rough = flaw.roughness || undefined;
  const row = ({ points, openStart, openEnd }: Row): Reflector[] =>
    points.slice(1).map((b, i) => ({
      kind: 'face',
      a: points[i] as Point,
      b,
      tipA: i === 0 && !openStart,
      tipB: i === points.length - 2 && !openEnd,
      ...(rough && { rough }),
    }));
  switch (shape.kind) {
    case 'circle':
      return { parts: [{ kind: 'hole', at: shape.at, radius: shape.radius }], half };
    case 'disc':
      return { parts: [{ kind: 'disc', a: shape.a, b: shape.b }], half };
    case 'pores':
      return {
        parts: shape.pores.map(({ at, y }): Reflector => ({ kind: 'pore', at, radius: shape.radius, y })),
        half,
      };
    case 'body':
      return {
        parts: shape.points.map((a, i) => ({
          kind: 'side',
          a,
          b: shape.points[(i + 1) % shape.points.length] as Point,
        })),
        half,
      };
    case 'faces':
      return { parts: row(shape), half };
    case 'tree':
      return { parts: shape.rows.flatMap(row), half };
    // Flat on to the drawing: a beam in this plane passes along it.
    case 'sheet':
      return { parts: [], half };
  }
}

const none = (n: number): Sheet => ({ re: new Float32Array(n), im: new Float32Array(n) });

/** Puts the trace of one beam in its place, with sample 0 at the moment the sound enters the part. */
const keep = (sheet: Sheet, beam: number, samples: number, { re, im }: Trace) => {
  sheet.re.set(re, beam * samples);
  sheet.im.set(im, beam * samples);
};

/** Beams whose echoes are summed in space, with their numbers in the plan. They send from the same elements. */
type Space = Omit<Ears3, 'pulse' | 'legs'> & { sources: Source3[]; beams: number[] };

/** Thickness of the part under a beam, where the far wall is level with the surface as far as the beam goes. */
function levelWall(section: Section, group: Group, beam: Beam): number | null {
  const other = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
  const [here, there] = [surfaceOf(section, group.face), surfaceOf(section, other[group.face])];
  if (!here || !there) return null;
  const at = standAt(here, beam.s);
  const on = (p: Point) => nearestTo(there, p);
  const ends = beam.legs.flatMap((l) => [on(l.a), on(l.b)]);
  const under = standAt(there, on(at.p));
  if (under.radius > 0 || Math.abs(under.ahead[0] * at.into[0] + under.ahead[1] * at.into[1]) > 1e-4)
    return null;
  if (!levelBetween(there, Math.min(...ends), Math.max(...ends))) return null;
  const deep = (under.p[0] - at.p[0]) * at.into[0] + (under.p[1] - at.p[1]) * at.into[1];
  return deep > 1e-4 ? deep : null;
}

/**
 * The beams of a group that needs echoes in space: its probe is turned, or has rows. null: the quick way in the plane
 * of the drawing is right for it. A word: this set-up is turned and cannot be followed.
 */
function spaceOf(project: Project, group: Group, plan: GroupPlan): Space[] | Mute | null {
  const turned = skewOf(group) !== 0 || steerOf(group) !== 0;
  // A matrix probe on a clad part keeps its beam in the plane (planGroup), where the bond line is known.
  if ((!turned && !canSkewBeam(group)) || group.kind === 'surface' || project.clad) return null;
  if (focusesDeep(group) || scansBeam(group)) return 'skew';
  const section = sectionOf(project);
  const surface = surfaceOf(section, group.face);
  const made: Space[] = [];
  for (const [i, beam] of plan.beams.entries()) {
    const source = source3(project, group, plan, i);
    const wall = levelWall(section, group, beam);
    // Without a level far wall the legs after the first one would be missing.
    const bent = source === 'curve' || !surface || (wall === null && beam.legs.length > 1);
    if (bent) return turned ? 'skew' : null;
    if (typeof source === 'string') return source as Mute;
    const { p, ahead, into } = standAt(surface, beam.stand);
    const last = made.at(-1);
    if (
      last &&
      !plan.moves &&
      last.wall === wall &&
      last.sources[0]?.own[0]?.pieces === source.own[0]?.pieces
    ) {
      last.sources.push(source);
      last.beams.push(i);
    } else
      made.push({
        sources: [source],
        beams: [i],
        wall,
        stand: { p, ahead, into, way: beam.way, skew: skewOf(group) * DEG, y: 0 },
      });
  }
  // The place of the scan is where the middle beam enters the part, also when the probe stands turned.
  const middle = made.flatMap((m) => m.sources)[plan.beams.length >> 1];
  for (const { stand, sources } of made)
    stand.y = -((plan.moves ? sources[0] : middle)?.exit[0] ?? 0) * Math.sin(stand.skew);
  return made.length ? made : 'noBeams';
}

/** What a flaw is for the sum in space. A crack across the weld counts here too: a turned beam sees it. */
function spots3Of(
  section: Section,
  flaw: Flaw,
  solid: Parameters<typeof spotsOf>[1],
  wave: Group['wave'],
  f0: number,
) {
  const shape = flawShape(section, flaw);
  if (shape?.kind === 'sheet') {
    const [a, b, , d] = shape.points as [Point, Point, Point, Point];
    const step = (wave === 'L' ? solid.cL : solid.cT) / f0 / 2.5;
    const [wide, high] = [b[0] - a[0], d[1] - a[1]];
    const [nx, nz] = [Math.ceil(wide / step), Math.ceil(high / step)];
    const flat = [wide / nx, high / nz] as const;
    return Array.from({ length: nx * nz }, (_, i): Spot3 => ({
      p: [a[0] + ((i % nx) + 0.5) * flat[0], a[1] + (Math.floor(i / nx) + 0.5) * flat[1]],
      half: 0,
      y: 0,
      back: () => [],
      face: { n: [0, 0], size: 0, lit: false, ...(flaw.roughness && { rough: flaw.roughness }) },
      flat,
    }));
  }
  const made = reflectorsOf(section, flaw);
  return made
    ? made.parts.flatMap((r): Spot3[] => spotsOf(r, solid, [wave, wave], f0, made.half, wave, 2.5))
    : [];
}

/**
 * A level wall sends a slanting beam away from the probe, so only its ends count: where the weld begins, or a step. The
 * rest is left out, and fades out over 8 mm, many waves long, so that the cut itself sends nothing back.
 */
function nearBends(walls: Wall[], angle: number, { ahead }: Stand3): Wall[] {
  if (angle < 20) return walls;
  const level = ({ n }: Wall) => Math.abs(n[0] * ahead[0] + n[1] * ahead[1]) < 1e-3;
  const bends = walls.filter((w) => !level(w));
  const FADE = 8e-3;
  return walls.flatMap((w) => {
    if (!level(w)) return [w];
    const away = bends.reduce((m, v) => Math.min(m, Math.hypot(v.p[0] - w.p[0], v.p[1] - w.p[1])), Infinity);
    return away < FADE ? [{ ...w, size: w.size * (0.5 + 0.5 * Math.cos((Math.PI * away) / FADE)) }] : [];
  });
}

/** A very thick, very wide flat block: the reference hole lies in it at any depth. */
const blockOf = (project: Project): Project =>
  ({
    ...project,
    clad: null,
    access: OPEN_ACCESS,
    part: { kind: 'plate', thickness: 3, width: 12 },
    weld: {
      kind: 'square',
      rootGap: 0,
      capHeight: 0,
      rootHeight: 0,
      hiLo: 0,
      haz: 0,
    },
  }) as Project;

/** A side-drilled hole in a thick flat block of the same material. `path`: from the surface to the hole, one way. */
export interface HoleAt {
  path: number;
  radius: number;
  /** Not a hole but the flat end of one, square to the beam: the reflector of DGS. */
  flat?: boolean;
  /** At this place exactly: so far along the surface from the middle of the beam, at the same depth. */
  aside?: number;
}
/** Is the reference of this group a flat round reflector? Pairs of probes do not look at one straight on. */
export const isDgs = ({ signal }: Project, { kind }: Group) => signal.correction === 'dgs' && !hasTwo(kind);

/**
 * Highest echo of each hole in each beam: heights[beam][hole]. The hole is moved across the beam to where its echo is
 * highest, as an inspector moves the probe. For pairs it lies half way between the probes; a flat one on the axis.
 * `only`: one beam; the others stay empty.
 */
export function holesOn(
  project: Project,
  group: Group,
  c: number,
  holes: readonly HoleAt[],
  only?: number,
): number[][] | Mute {
  const block = blockOf(project);
  // The same probe on the block. One place is enough for a probe that moves.
  const still: Group = {
    ...inSeen(group),
    face: 'top',
    skew: 0,
    steer: 0,
    travel: 0,
    side: 'before',
    offset: 0,
  };
  // Tandem: the reference is what one of its probes hears alone.
  if (still.kind === 'tandem') still.kind = 'conventional';
  // The reference is worked out by the same rule as the echoes.
  const inSpace =
    still.kind !== 'zonal' && !hasTwo(still.kind) && spaceOf(project, group, planGroup(project, group));
  const blockPlan =
    still.kind === 'zonal'
      ? planOnBlock(block, still, planGroup(project, group).beams)
      : planGroup(block, still);
  const made = stationsOf(block, still, blockPlan);
  if (typeof made === 'string') return made;
  const pair = isPair(still.kind);
  const least = pair ? group.pcs / 2 : 0;
  const memo: Memo = new Map();
  const heights: number[][] = [];
  if (Array.isArray(inSpace)) {
    for (const [i, beam] of blockPlan.beams.entries()) {
      const source = source3(block, still, blockPlan, i);
      if (typeof source === 'string') return 'noBeams';
      const { p, ahead, into } = standAt(surfaceOf(sectionOf(block), 'top') as Surface, beam.stand);
      const stand: Stand3 = { p, ahead, into, way: beam.way, skew: 0, y: 0 };
      const ears: Ears3 = { sources: [source], stand, wall: null, legs: 1, pulse: made.pulse };
      heights.push(
        only !== undefined && only !== i
          ? []
          : holes.map((hole) =>
              highestOf(hole, false, (across) => {
                const spots = spotsOf(
                  targetOf(beam, hole, 0, across),
                  source.layers.part,
                  [still.wave, still.wave],
                  source.f,
                  Infinity,
                );
                const from = 2 * source.zero + (2 * hole.path) / c - 4e-6;
                const t = echoes3(ears, spots, [0], anyPair, [from], 8e-6)[0]?.[0];
                return t ? Math.max(...t.re.map((v, k) => Math.hypot(v, t.im[k] as number))) : 0;
              }),
            ),
      );
    }
    return heights;
  }
  for (const { tx, rx, shots, zero } of made.stations) {
    const ears = earsOf(tx, rx, group.wave, 1, made.pulse);
    shots.forEach((shot, i) => {
      if (only !== undefined && only !== heights.length) {
        heights.push([]);
        return;
      }
      const beam = blockPlan.beams[heights.length] as Beam;
      heights.push(
        holes.map((hole) =>
          highestOf(
            hole,
            pair,
            (across) => {
              const { path } = hole;
              const target = targetOf(beam, hole, least, across);
              const time = (2 * path) / c;
              const local = emptyTrace(made.pulse, (zero[i] as number) + time - 4e-6, 8e-6);
              flawEchoes(ears, [shot], [local], [target], Infinity, memo);
              return Math.max(...local.re.map((v, k) => Math.hypot(v, local.im[k] as number)));
            },
            (across) => {
              const t = targetOf(beam, hole, least, across);
              return t.kind === 'hole' ? loudAt(ears, shot, t.at) : 0;
            },
          ),
        ),
      );
    });
  }
  return heights;
}

/**
 * Climbs on `loud` from the middle of the beam to the highest place and gives the echo there. The top is that of a
 * parabola through three places.
 */
function highestOf(
  { path, flat, aside }: HoleAt,
  pair: boolean,
  height: (across: number) => number,
  loud = height,
): number {
  const middle = pair || flat || aside !== undefined ? 0 : loud(0);
  if (!middle) return height(0);
  const step = Math.max(0.5e-3, path / 40);
  const sides = [loud(-step), loud(step)] as const;
  const way = sides[1] > sides[0] ? 1 : -1;
  let [before, top, after, at] = [Math.min(...sides), middle, Math.max(...sides), 0];
  while (after > top && at < 7) [before, top, after] = [top, after, loud(way * (++at + 1) * step)];
  const bend = before - 2 * top + after;
  const beside = bend < 0 ? Math.max(-0.5, Math.min(0.5, (before - after) / (2 * bend))) : 0;
  return height(way * (at + beside) * step);
}

/** A reference reflector in a beam, `across` metres beside its middle at the same sound path. */
function targetOf(beam: Beam, { path, radius, flat, aside = 0 }: HoleAt, least = 0, across = 0): Reflector {
  const { a, b } = beam.legs[0] as Beam['legs'][number];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const way = flat ? path : path + radius;
  const at: Point = least
    ? [0, Math.sqrt(path * path - least * least)]
    : [a[0] + dx * way + dz * across + aside, a[1] + dz * way - dx * across];
  return flat
    ? {
        kind: 'disc',
        a: [at[0] + dz * radius, at[1] - dx * radius],
        b: [at[0] - dz * radius, at[1] + dx * radius],
      }
    : { kind: 'hole', at, radius };
}

/** Heights of the reference hole, lying in the middle of each beam at several places along its path. */
function holeCurves(project: Project, group: Group, plan: GroupPlan, dt: number, samples: number) {
  const curve = new Float32Array(plan.beams.length * samples);
  const { c } = plan;
  // The reference must not change with the range on the screen.
  const far = Math.max((samples * dt * c) / 2, listen({ ...group, range: 0 }, plan) / 2);
  // A pair looks at its middle: there the path alone gives the depth. Nothing comes before the way straight across.
  const least = isPair(group.kind) ? group.pcs / 2 : 0;
  const deepest = Math.sqrt(Math.max(1e-4, far * far - least * least));
  const paths = Array.from({ length: 9 }, (_, i) =>
    Math.hypot(least, Math.max(3e-3, deepest * ((i + 0.6) / 8.6) ** 1.6)),
  );
  const flat = isDgs(project, group);
  const radius = (flat ? project.signal.disc : project.signal.hole) / 2;
  const heights = holesOn(
    project,
    group,
    c,
    paths.map((path) => ({ path, radius, flat })),
  );
  if (typeof heights === 'string') return { curve, at: () => 0 };
  /** Height for one beam at one path. Between two places it is a straight line in dB. */
  const at = (beam: number, path: number) => {
    const h = heights[Math.min(beam, heights.length - 1)] as number[];
    let i = paths.findIndex((p) => p > path) - 1;
    if (i === -2) i = paths.length - 2;
    i = Math.max(0, i);
    const [p, q] = [paths[i] as number, paths[i + 1] as number];
    const t = Math.max(0, Math.min(1, (path - p) / (q - p)));
    return (h[i] as number) ** (1 - t) * (h[i + 1] as number) ** t;
  };
  for (let b = 0; b < plan.beams.length; b++)
    for (let k = 0; k < samples; k++) curve[b * samples + k] = at(b, (k * dt * c) / 2);
  return { curve, at };
}

/** The part of the work that stays the same while only flaws, gates or gain change. */
export interface Ready {
  /** Two projects with the same key give the same walls and the same reference. */
  key: string;
  plan: GroupPlan;
  pulse: Pulse;
  base: Omit<GroupSignals, 'flaws' | 'reference'>;
  /** Height of the reference hole for a beam at a sound path. */
  hole: (beam: number, path: number) => number;
  /** The beams, when their echoes are summed in space. */
  space: Space[] | null;
  stations: { ears: Ears; station: Station }[];
  memo: Memo;
  /** Flaws worked out before. */
  known: Map<string, Sheet[]>;
}

/** Everything in the project that the walls and the reference depend on. */
export function readyKey(project: Project, index: number): string {
  const { part, weld, clad, material, signal } = project;
  const group = Object.entries(project.groups[index] as Group).filter(
    ([k]) => !/^(gain|gate|name|rectify|lateral)/.test(k),
  );
  const disc = signal.correction === 'dgs' && signal.disc;
  return JSON.stringify([part, weld, clad, material, signal.hole, disc, group]);
}

/** Walls, lateral wave and reference hole of one group. A word instead: there are no signals, and this is why. */
export function prepareGroup(
  whole: Project,
  index: number,
  progress: (share: number) => void = () => {},
): Ready | Mute {
  const [project, group] = lookOf(whole, index);
  const plan = planGroup(project, group);
  const space = spaceOf(project, group, plan);
  if (typeof space === 'string') return space;
  const made = stationsOf(project, space ? { ...group, skew: 0, steer: 0 } : group, plan);
  if (typeof made === 'string') return made;
  const { stations, pulse, filled } = made;
  const section = sectionOf(project);
  const { c } = plan;
  const first = emptyTrace(pulse, 0, listen(group, plan) / c);
  const samples = first.re.length;
  const { dt } = first;
  const oneWay = group.kind === 'tofd' || group.kind === 'pitch-catch';
  const through = group.kind === 'through';
  const beams = oneWay || through || group.kind === 'tandem' ? 1 : plan.beams.length;
  const legs = oneWay || through ? 1 : group.kind === 'tandem' ? 2 : group.legTo;
  const walls = none(beams * samples);
  const memo: Memo = new Map();
  let lateral: GroupSignals['lateral'] = 'none';
  let [done, share] = [0, 0];
  for (const one of space ?? []) {
    const [source] = one.sources as [Source3];
    const far = ((samples * dt * c) / 2) * 1.1;
    const { wave } = group;
    const own = one.beams.map((b) => plan.beams[b] as Beam);
    const steep = Math.min(...own.map((b) => Math.abs(b.angle)));
    const entries = own.map((b) => b.entry);
    const cut = wallsOf(section, entries, far, c / pulse.f0 / 2.5);
    const spots = nearBends(cut, steep, one.stand).map((w) =>
      faceSpot(source.layers.part, [wave, wave], w.p, w.n, w.size, Infinity),
    );
    const starts = one.sources.map((s) => 2 * s.zero);
    echoes3({ ...one, legs, pulse }, spots, [0], wallPair, starts, (samples - 1) * dt, (part) => {
      const now = (0.7 * (done + part)) / (space as Space[]).length;
      // Not more often than the screen can show.
      if (now - share > 0.01) progress((share = now));
    }).forEach(([trace], i) => trace && keep(walls, one.beams[i] as number, samples, trace));
    done++;
  }
  const heard = (space ? [] : stations).map((station, n) => {
    const { tx, rx, shots, beams: own } = station;
    const ears = earsOf(tx, rx, group.wave, legs, pulse);
    const entries = own.map((b) => (plan.beams[b] as Beam).entry);
    if (rx && plan.beams[1]) entries.push(plan.beams[1].entry);
    const traces = tracesOf(station, pulse, samples, dt);
    const far = ((samples * dt * c) / 2) * 1.1;
    if (through) {
      const { patches, n } = planeOf(plan, c / pulse.f0 / 3);
      throughEchoes(ears, shots, traces, patches, n, memo);
    } else wallEchoes(ears, shots, traces, wallsOf(section, entries, far, c / pulse.f0 / 3), memo);
    if (group.kind === 'tofd') {
      const surface = surfaceOf(section, group.face);
      const [a, b] = plan.beams as [Beam, Beam];
      lateral = surface && levelBetween(surface, a.s, b.s) ? 'flat' : 'interrupted';
      lateralEcho(ears, shots[0] as Shot, traces[0] as Trace);
    }
    traces.forEach((trace, i) => keep(walls, own[i] as number, samples, trace));
    progress((n + 1) / (stations.length + 1));
    return { ears, station };
  });
  const { curve, at } = through ? level(walls, samples) : holeCurves(project, group, plan, dt, samples);
  return {
    key: readyKey(whole, index),
    plan,
    pulse,
    base: {
      dt,
      samples,
      beams,
      f0: pulse.f0,
      c,
      walls,
      hole: curve.slice(0, beams * samples),
      disc: isDgs(project, group),
      filled: space ? [...filled, 'space'] : filled,
      lateral,
    },
    hole: at,
    space,
    stations: heard,
    memo,
    known: new Map(),
  };
}

/** A group and the section it looks at: across the weld, or along it. */
export const lookOf = (project: Project, index: number): [Project, Group] => {
  const group = project.groups[index] as Group;
  return [seenBy(project, group), inSeen(group)];
};

/** Through-transmission: without a flaw the signal stands at the reference height, wherever it is read. */
function level(walls: Sheet, samples: number) {
  const h = peakOf(walls, samples)?.h ?? 1;
  return { curve: new Float32Array(walls.re.length).fill(h), at: () => h };
}

/** Pieces of the plane half way between two probes, square to the beam, wide enough for all of it. */
function planeOf(plan: GroupPlan, step: number): { patches: Patch[]; n: Point } {
  const beam = plan.beams[0] as Beam;
  const { a, b, length } = beam.legs[0] as Beam['legs'][number];
  const n: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const wide = 1.5 * (beam.size ?? 0.01) + 4 * Math.sqrt(length * plan.wavelength);
  const count = 2 * Math.ceil(wide / step);
  const patches = Array.from({ length: count }, (_, i): Patch => {
    const t = ((i + 0.5) / count - 0.5) * 2 * wide;
    // The rim fades out, so that it sends no edge wave of its own.
    const soft = Math.min(1, (1 - Math.abs(t) / wide) / 0.4);
    return {
      p: [middle[0] - n[1] * t, middle[1] + n[0] * t],
      size: ((2 * wide) / count) * (0.5 - 0.5 * Math.cos(Math.PI * soft)),
      half: Infinity,
      y: 0,
    };
  });
  return { patches, n };
}

/** What a flaw covers of the beam, as pieces that take sound away. Parts behind each other cover once. */
function shadowsOf(
  plan: GroupPlan,
  { parts, half }: { parts: Reflector[]; half: number },
  step: number,
): [Patch[], Point] {
  const { a, b, length } = (plan.beams[0] as Beam).legs[0] as Beam['legs'][number];
  const n: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  /** Along the plane, and along the beam. */
  const on = ([x, z]: Point) =>
    [(z - a[1]) * n[0] - (x - a[0]) * n[1], (x - a[0]) * n[0] + (z - a[1]) * n[1]] as const;
  const covers = parts.map((r) => {
    if (r.kind === 'hole' || r.kind === 'pore') {
      const [t, d] = on(r.at);
      // A ball covers as much as a square of the same area.
      const own = r.kind === 'pore' ? (Math.sqrt(Math.PI) / 2) * r.radius : r.radius;
      return {
        from: t - own,
        to: t + own,
        deep: d,
        half: r.kind === 'pore' ? own : half,
        y: r.kind === 'pore' ? r.y : 0,
      };
    }
    const [[t1, d1], [t2, d2]] = [on(r.a), on(r.b)];
    return {
      from: Math.min(t1, t2),
      to: Math.max(t1, t2),
      deep: (d1 + d2) / 2,
      half: r.kind === 'disc' ? (Math.PI / 8) * Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) : half,
      y: 0,
    };
  });
  const merged: typeof covers = [];
  for (const c of covers.sort((p, q) => p.y - q.y || p.from - q.from)) {
    const last = merged.at(-1);
    if (last && last.y === c.y && c.from <= last.to) last.to = Math.max(last.to, c.to);
    else merged.push(c);
  }
  const patches = merged.flatMap((m) => {
    const count = Math.max(1, Math.ceil((m.to - m.from) / step));
    const size = (m.to - m.from) / count;
    if (size < 1e-9) return [];
    return Array.from({ length: count }, (_, i): Patch => {
      const t = m.from + (i + 0.5) * size;
      return {
        p: [a[0] - n[1] * t + n[0] * m.deep, a[1] + n[0] * t + n[1] * m.deep],
        size: -size,
        half: m.half,
        y: m.y,
      };
    });
  });
  return [patches, n];
}

/** A reflector moved across the part. */
const shifted = (r: Reflector, by: number): Reflector => {
  const to = ([x, z]: Point): Point => [x + by, z];
  return 'at' in r ? { ...r, at: to(r.at) } : { ...r, a: to(r.a), b: to(r.b) };
};

/** Empty traces, one for each beam. Each beam has its own moment when the sound enters the part. */
const tracesOf = ({ zero }: Station, pulse: Pulse, samples: number, dt: number) =>
  zero.map((z) => emptyTrace(pulse, z, (samples - 1) * dt));

/** Works out all echoes of one group. A word instead: there are none, and this is why. */
export function groupSignals(
  whole: Project,
  index: number,
  ready: Ready | Mute = prepareGroup(whole, index),
  progress: (share: number) => void = () => {},
): GroupSignals | Mute {
  if (typeof ready === 'string') return ready;
  const { plan, pulse, base, stations, memo, known, space } = ready;
  const { dt, samples, beams, c } = base;
  const [project, group] = lookOf(whole, index);
  const section = sectionOf(project);
  const { length, step } = project.signal;
  const places = placesOf(project);
  if (known.size > 60) known.clear();

  /** Echoes of a flaw for all beams, with the probe moved by this much the way its beam points. */
  const sheetOf = (shape: { parts: Reflector[]; half: number } | null, by: number): Sheet => {
    const sheet = none(beams * samples);
    if (shape)
      for (const { ears, station } of stations) {
        const traces = tracesOf(station, pulse, samples, dt);
        const parts = by ? shape.parts.map((r) => shifted(r, -by)) : shape.parts;
        if (group.kind === 'through')
          throughEchoes(ears, station.shots, traces, ...shadowsOf(plan, shape, c / pulse.f0 / 3), memo);
        else flawEchoes(ears, station.shots, traces, parts, shape.half, memo);
        for (const [i, trace] of traces.entries()) keep(sheet, station.beams[i] as number, samples, trace);
      }
    return sheet;
  };
  const moving = scansBeam(whole.groups[index] as Group);
  const placeAt = (k: number) => -length / 2 + k * step;
  const legs = group.legTo;
  const flaws = project.flaws.map((flaw, n) => {
    if (space) return besideSpace(flaw, space, (part) => progress((n + part) / project.flaws.length));
    const key = JSON.stringify([{ ...flaw, name: '', y: 0 }, moving && [length, step]]);
    let sheets = known.get(key);
    if (!sheets) {
      const shape = reflectorsOf(section, flaw);
      sheets = moving
        ? Array.from({ length: places }, (_, k) => sheetOf(shape, placeAt(k)))
        : [sheetOf(shape, 0)];
      known.set(key, sheets);
    }
    const sheet = sheets[moving ? (places - 1) >> 1 : 0] as Sheet;
    return moving
      ? { sheet, along: passing(flaw, sheets), each: sheets }
      : { sheet, along: besideOf(flaw, sheet, (k) => flaw.y - placeAt(k)) };
  });

  /** In space every place of the scan has echoes of its own. Places where nothing comes back share one empty sheet. */
  function besideSpace(flaw: Flaw, beamsOf: readonly Space[], onPart: (share: number) => void) {
    const key = JSON.stringify(['space', { ...flaw, name: '' }, length, step]);
    let sheets = known.get(key);
    if (!sheets) {
      const empty = none(beams * samples);
      const made = Array.from({ length: places }, () => empty);
      const centres = made.map((_, k) => flaw.y - placeAt(k));
      const { part } = (beamsOf[0]?.sources[0] as Source3).layers;
      const spots = spots3Of(section, flaw, part, group.wave, pulse.f0);
      let shown = 0;
      for (const [n, one] of beamsOf.entries()) {
        const starts = one.sources.map((s) => 2 * s.zero);
        const tell = (part: number) => {
          const now = (n + part) / beamsOf.length;
          if (now - shown > 0.01) onPart((shown = now));
        };
        echoes3({ ...one, legs, pulse }, spots, centres, anyPair, starts, (samples - 1) * dt, tell).forEach(
          (traces, i) =>
            traces.forEach((trace, k) => {
              if (!trace) return;
              if (made[k] === empty) made[k] = none(beams * samples);
              keep(made[k] as Sheet, one.beams[i] as number, samples, trace);
            }),
        );
      }
      known.set(key, (sheets = made));
    }
    const all = sheets;
    const heights = new Map(all.map((s) => [s, 0]));
    for (const s of heights.keys()) heights.set(s, peakOf(s, samples)?.h ?? 0);
    const sheet = all.reduce((a, s) => ((heights.get(s) as number) > (heights.get(a) as number) ? s : a));
    const along = new Float32Array(2 * places);
    all.forEach((s, k) => (along[2 * k] = heights.get(s) ? 1 : 0));
    return { sheet, along, each: all };
  }

  /** The scan line lies over the middle of the part: a flaw beside it is weaker at every place of the scan. */
  function passing(flaw: Flaw, sheets: readonly Sheet[]) {
    const best = sheets.reduce(
      (top, sheet) => {
        const h = peakOf(sheet, samples)?.h ?? 0;
        return h > top.h ? { h, sheet } : top;
      },
      { h: 0, sheet: sheets[0] as Sheet },
    );
    return besideOf(flaw, best.sheet, () => flaw.y);
  }

  /** Beside the flaw its echo gets weaker in the same way for every beam that looks at it from the same range. */
  function besideOf(flaw: Flaw, sheet: Sheet, beside: (place: number) => number) {
    const along = new Float32Array(2 * places);
    const peak = peakOf(sheet, samples);
    const { ears } = (ready as Ready).stations[0] as Ready['stations'][number];
    if (!peak) return along;
    const wedge = ears.tx.scene.wedge;
    const inWedge = wedge ? (plan.beams[peak.beam] as Beam).wedgePath * wedge.cL : 0;
    const way = (peak.sample * dt * c * c) / 2 + inWedge;
    // A disc is as long as a strip with the same area: pi / 4 of its diameter.
    const half = flaw.kind === 'disc' ? (Math.PI / 8) * flaw.diameter : halfLength(flaw);
    const at = (y: number) =>
      alongPart(ears, way, Float64Array.of(pulse.f0), half, y, memo)[0] as readonly [number, number];
    const [x, z] = at(0);
    const d = x * x + z * z || 1;
    for (let k = 0; k < places; k++) {
      const [u, v] = at(beside(k));
      along[2 * k] = (u * x + v * z) / d;
      along[2 * k + 1] = (v * x - u * z) / d;
    }
    return along;
  }

  // Both probes of a pair look at the place where their beams cross: there the reference hole lies.
  const [a, b] = plan.beams;
  const path =
    isPair(group.kind) && a && b
      ? Math.hypot(a.entry[0] - b.entry[0], a.entry[1] - b.entry[1]) / 2 / Math.sin(a.angle * DEG)
      : project.signal.path;
  return { ...base, flaws, reference: ready.hole(Math.floor((beams - 1) / 2), path) || 1 };
}

/** Number of places of the scan along the weld. The middle one is 0. */
export const placesOf = ({ signal: { length, step } }: Project) => Math.floor(length / step + 1e-9) + 1;

const peakOf = ({ re, im }: Sheet, samples: number) => {
  let best = { h: 0, beam: 0, sample: 0 };
  for (let i = 0; i < re.length; i++) {
    const h = Math.hypot(re[i] as number, im[i] as number);
    if (h > best.h) best = { h, beam: Math.floor(i / samples), sample: i % samples };
  }
  return best.h > 0 ? best : null;
};
