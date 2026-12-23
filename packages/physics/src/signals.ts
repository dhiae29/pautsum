import {
  arcOf,
  flawShape,
  halfLength,
  type FlawShape,
  isPair,
  sectionOf,
  type Edge,
  type Flaw,
  type Group,
  type Point,
  type Project,
  type Section,
  OPEN_ACCESS,
} from '@ultrasim/core';
import { planGroup, type Beam, type GroupPlan } from './beams.ts';
import {
  alongPart,
  earsOf,
  emptyTrace,
  flawEchoes,
  wallEchoes,
  type Ears,
  type Memo,
  type Pulse,
  type Reflector,
  type Shot,
  type Trace,
  type Wall,
} from './echo.ts';
import { lateralEcho } from './lateral.ts';
import { stationsOf, type Filled, type Mute, type Station } from './probe.ts';
import { levelBetween, surfaceOf } from './surface.ts';
import { DEG } from './waves.ts';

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
  if (group.kind === 'tandem') return plan.beams.reduce((sum, b) => sum + reach(b), 0) * 1.15;
  return 2 * Math.min(2, Math.max(...plan.beams.map(reach)) * 1.1 + 5e-3);
};

/** The walls of the part near the probes, cut into places. Where the drawing is cut off they fade out. */
export function wallsOf(section: Section, from: readonly Point[], far: number, step: number): Wall[] {
  const free = [...section.solids.flat(), ...section.welds.flat()].filter((e) => e.role !== 'fusion');
  const cutEnds = free.filter((e) => e.role === 'side').flatMap((e) => [e.a, e.b]);
  const walls: Wall[] = [];
  const add = (p: Point, n: Point, size: number) => {
    if (from.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > far)) return;
    const edge = Math.min(1, ...cutEnds.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) / 15e-3));
    const rim = Math.min(
      1,
      Math.max(...from.map((q) => far - Math.hypot(p[0] - q[0], p[1] - q[1]))) / (0.15 * far),
    );
    const soft = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);
    walls.push({ p, n, size: size * soft(edge) * soft(rim) });
  };
  const along = (e: Edge) => {
    if (e.role === 'side') return;
    if (e.bulge === 0) {
      const [dx, dz] = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      const l = Math.hypot(dx, dz);
      const n = Math.ceil(l / step);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        add([e.a[0] + t * dx, e.a[1] + t * dz], [dz / l, -dx / l], l / n);
      }
      return;
    }
    const { c, r, start, sweep } = arcOf(e);
    const n = Math.ceil((Math.abs(sweep) * r) / step);
    for (let i = 0; i < n; i++) {
      const t = start + ((i + 0.5) / n) * sweep;
      const out: Point = [Math.cos(t), Math.sin(t)];
      add([c[0] + r * out[0], c[1] + r * out[1]], out, (Math.abs(sweep) * r) / n);
    }
  };
  free.forEach(along);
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

/** A very thick, very wide flat block: the reference hole lies in it at any depth. */
const blockOf = (project: Project): Project =>
  ({
    ...project,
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
}
/** Is the reference of this group a flat round reflector? Pairs of probes do not look at one straight on. */
export const isDgs = ({ signal }: Project, { kind }: Group) =>
  signal.correction === 'dgs' && !isPair(kind) && kind !== 'tandem';

/**
 * Highest echo of each hole, lying in the middle of each beam: heights[beam][hole]. For pairs the hole lies half way
 * between the probes. `only`: one beam; the others stay empty.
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
  const still: Group = { ...group, face: 'top', skew: 0, travel: 0, side: 'before', offset: 0 };
  // Tandem: the reference is what one of its probes hears alone.
  if (still.kind === 'tandem') still.kind = 'conventional';
  const blockPlan = planGroup(block, still);
  const made = stationsOf(block, still, blockPlan);
  if (typeof made === 'string') return made;
  const pair = isPair(still.kind);
  const least = pair ? group.pcs / 2 : 0;
  const memo: Memo = new Map();
  const heights: number[][] = [];
  for (const { tx, rx, shots, zero } of made.stations) {
    const ears = earsOf(tx, rx, group.wave, 1, made.pulse);
    shots.forEach((shot, i) => {
      if (only !== undefined && only !== heights.length) {
        heights.push([]);
        return;
      }
      const beam = blockPlan.beams[heights.length] as Beam;
      const [a, b] = [(beam.legs[0] as Beam['legs'][number]).a, (beam.legs[0] as Beam['legs'][number]).b];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      heights.push(
        holes.map(({ path, radius, flat }) => {
          const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
          const way = flat ? path : path + radius;
          const at: Point = pair
            ? [0, Math.sqrt(path * path - least * least)]
            : [a[0] + dx * way, a[1] + dz * way];
          const target: Reflector = flat
            ? {
                kind: 'disc',
                a: [at[0] + dz * radius, at[1] - dx * radius],
                b: [at[0] - dz * radius, at[1] + dx * radius],
              }
            : { kind: 'hole', at, radius };
          const time = (2 * path) / c;
          const local = emptyTrace(made.pulse, (zero[i] as number) + time - 4e-6, 8e-6);
          flawEchoes(ears, [shot], [local], [target], Infinity, memo);
          return Math.max(...local.re.map((v, k) => Math.hypot(v, local.im[k] as number)));
        }),
      );
    });
  }
  return heights;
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
  stations: { ears: Ears; station: Station }[];
  memo: Memo;
  /** Flaws worked out before. */
  known: Map<string, Sheet>;
}

/** Everything in the project that the walls and the reference depend on. */
export function readyKey(project: Project, index: number): string {
  const { part, weld, material, signal } = project;
  const group = Object.entries(project.groups[index] as Group).filter(
    ([k]) => !/^(gain|gate|name|rectify)/.test(k),
  );
  const disc = signal.correction === 'dgs' && signal.disc;
  return JSON.stringify([part, weld, material, signal.hole, disc, group]);
}

/** Walls, lateral wave and reference hole of one group. A word instead: there are no signals, and this is why. */
export function prepareGroup(
  project: Project,
  index: number,
  progress: (share: number) => void = () => {},
): Ready | Mute {
  const group = project.groups[index] as Group;
  const plan = planGroup(project, group);
  const made = stationsOf(project, group, plan);
  if (typeof made === 'string') return made;
  const { stations, pulse, filled } = made;
  const section = sectionOf(project);
  const { c } = plan;
  const first = emptyTrace(pulse, 0, listen(group, plan) / c);
  const samples = first.re.length;
  const { dt } = first;
  const oneWay = group.kind === 'tofd' || group.kind === 'pitch-catch';
  const beams = oneWay || group.kind === 'tandem' ? 1 : plan.beams.length;
  const legs = oneWay ? 1 : group.kind === 'tandem' ? 2 : group.legTo;
  const walls = none(beams * samples);
  const memo: Memo = new Map();
  let lateral: GroupSignals['lateral'] = 'none';
  const heard = stations.map((station, n) => {
    const { tx, rx, shots, beams: own } = station;
    const ears = earsOf(tx, rx, group.wave, legs, pulse);
    const entries = own.map((b) => (plan.beams[b] as Beam).entry);
    if (rx && plan.beams[1]) entries.push(plan.beams[1].entry);
    const traces = tracesOf(station, pulse, samples, dt);
    const far = ((samples * dt * c) / 2) * 1.1;
    wallEchoes(ears, shots, traces, wallsOf(section, entries, far, c / pulse.f0 / 3), memo);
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
  const { curve, at } = holeCurves(project, group, plan, dt, samples);
  return {
    key: readyKey(project, index),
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
      filled,
      lateral,
    },
    hole: at,
    stations: heard,
    memo,
    known: new Map(),
  };
}

/** Empty traces, one for each beam. Each beam has its own moment when the sound enters the part. */
const tracesOf = ({ zero }: Station, pulse: Pulse, samples: number, dt: number) =>
  zero.map((z) => emptyTrace(pulse, z, (samples - 1) * dt));

/** Works out all echoes of one group. A word instead: there are none, and this is why. */
export function groupSignals(
  project: Project,
  index: number,
  ready: Ready | Mute = prepareGroup(project, index),
): GroupSignals | Mute {
  if (typeof ready === 'string') return ready;
  const { plan, pulse, base, stations, memo, known } = ready;
  const { dt, samples, beams, c } = base;
  const group = project.groups[index] as Group;
  const section = sectionOf(project);
  const { length, step } = project.signal;
  const places = placesOf(project);
  if (known.size > 60) known.clear();

  const flaws = project.flaws.map((flaw) => {
    const key = JSON.stringify({ ...flaw, name: '', y: 0 });
    let sheet = known.get(key);
    if (!sheet) {
      sheet = none(beams * samples);
      const shape = reflectorsOf(section, flaw);
      if (shape)
        for (const { ears, station } of stations) {
          const traces = tracesOf(station, pulse, samples, dt);
          flawEchoes(ears, station.shots, traces, shape.parts, shape.half, memo);
          for (const [i, trace] of traces.entries()) keep(sheet, station.beams[i] as number, samples, trace);
        }
      known.set(key, sheet);
    }
    return { sheet, along: besideOf(flaw, sheet) };
  });

  /** Beside the flaw its echo gets weaker in the same way for every beam that looks at it from the same range. */
  function besideOf(flaw: Flaw, sheet: Sheet) {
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
      const [u, v] = at(flaw.y - (-length / 2 + k * step));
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
