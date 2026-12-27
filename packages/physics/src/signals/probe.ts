import { firesElements, focusesDeep, hasTwo, sectionOf, type Group, type Project } from '@ultrasim/core';
import {
  delaysOf,
  elementsOf,
  place,
  steerOf,
  type Beam,
  type Frame,
  type GroupPlan,
  type Row,
} from '../beams/beams.ts';
import type { Pulse, Shot } from './echo.ts';
import type { Scene, Strip } from '../beams/fan.ts';
import { cut, type Emitter, type Firing } from '../beams/field.ts';
import type { Medium } from '../interface.ts';
import { weightsOf } from '../pulser.ts';
import { standAt, surfaceOf, type Surface } from '../surface.ts';
import { metalOf } from '../trace.ts';
import { DEG } from '../waves.ts';

/** Why a group has beams but no signals. */
export type Mute = 'clad' | 'skew' | 'noDensity' | 'noSize' | 'kind' | 'noBeams';
/** What was filled in or left out to get signals. The screen says so. */
export type Filled =
  /** No bandwidth in the record: 60 %. */
  | 'bandwidth'
  /** Shear speed and density of the wedge: those of a common wedge plastic. */
  | 'wedge'
  /** Only the exit point is known: the probe is taken as a flat face there. */
  | 'exitPoint'
  /** A dual probe without roof angle or distance from the middle: taken as one probe. */
  | 'dual'
  /** No loss numbers: the part takes nothing away. */
  | 'loss'
  /** Echoes summed in space, with the limits of that model (echo3d.ts). */
  | 'space'
  /** The clad is taken as even metal without grain, bonded all over. */
  | 'clad';

/** Beams that use the same probe position. */
export interface Station {
  tx: Emitter;
  /** null: the same probe receives. */
  rx: Emitter | null;
  shots: Shot[];
  /** For each shot: the beam it belongs to (its number in the plan), and the time from firing to the surface and back. */
  beams: number[];
  zero: number[];
}
export interface Stations {
  stations: Station[];
  pulse: Pulse;
  filled: Filled[];
}

/** Shear speed and density of a wedge are never in the data sheet. Cross-linked polystyrene (PHYSICS.md 0). */
const PLASTIC = { ratio: 1157 / 2337, rho: 1050 };
const WATER = 1600;
/** A probe right on the part is cut fine enough for flaws from this depth on. Nearer than that is its dead zone. */
const NEAREST = 8e-3;

const BANDWIDTH = 0.6;

export function stationsOf(project: Project, group: Group, plan: GroupPlan): Stations | Mute {
  const { probe, wedge } = group;
  const { material } = project;
  if (!probe?.frequency || (!plan.beams.length && !plan.stand)) return 'noBeams';
  // Beside the plane of the drawing the echoes are summed in space (echo3d.ts).
  if ((group.skew !== 0 && !hasTwo(group.kind)) || steerOf(group) !== 0) return 'skew';
  if (group.kind === 'surface') return 'kind';
  if (probe.kind === 'curved' || probe.kind === 'annular') return 'kind';
  if (!material.cL || material.cT === null) return 'noBeams';
  if (material.density === null) return 'noDensity';
  const filled = new Set<Filled>();
  if (probe.bandwidth === null) filled.add('bandwidth');
  const { pulseWidth, highPass, lowPass } = group;
  const pulse: Pulse = { f0: probe.frequency, bandwidth: probe.bandwidth ?? BANDWIDTH };
  if (pulseWidth || highPass || lowPass) pulse.tune = { pulseWidth, highPass, lowPass };

  const section = sectionOf(project);
  const surface = surfaceOf(section, group.face) as Surface;
  const part: Medium = { rho: material.density, cL: material.cL, cT: material.cT };
  const clad: Medium | null = project.clad && {
    rho: project.clad.density,
    cL: project.clad.cL,
    cT: project.clad.cT,
  };
  if (clad) filled.add('clad');
  const row = elementsOf(group);
  const known = row.needs.length === 0 && !(wedge === null && probe.elements === null && group.angle !== 0);
  let plastic: Medium | null = null;
  if (wedge?.velocity && known) {
    const fluid = wedge.velocity < WATER;
    plastic = fluid
      ? { rho: 1000, cL: wedge.velocity, cT: 0 }
      : { rho: PLASTIC.rho, cL: wedge.velocity, cT: wedge.velocity * PLASTIC.ratio };
    if (!fluid) filled.add('wedge');
  }
  if (!known) filled.add('exitPoint');
  const round = probe.elements === null && probe.diameter !== null;
  const across =
    probe.elevation ?? (probe.rows && probe.rowPitch ? probe.rows * probe.rowPitch : probe.width);
  const half = (round ? (probe.diameter as number) : (across ?? 0)) / 2;
  if (half === 0) return 'noSize';
  const along = round ? probe.diameter : (row.size ?? probe.length);
  if (!along) return 'noSize';

  const { attL1, attL4, attT1, attT4 } = material;
  const given = { L: attL1 !== null || attL4 !== null, T: attT1 !== null || attT4 !== null };
  // TFM hears both waves.
  const all = group.kind === 'tfm' ? given.L && given.T : given[group.wave];
  if (!all) filled.add('loss');
  const loss =
    given.L || given.T
      ? { L: [attL1 ?? 0, attL4 ?? 0] as const, T: [attT1 ?? 0, attT4 ?? 0] as const }
      : null;

  const dual = probe.kind.startsWith('dual');
  const leaning = dual && wedge?.roof != null && wedge.side != null && plastic;
  if (dual && !leaning) filled.add('dual');

  /** The probe with its reference point at a place. */
  const emitter = (beam: Pick<Beam, 'stand' | 'way' | 'face'>): Emitter => {
    const on = beam.face ? (surfaceOf(section, beam.face) as Surface) : surface;
    const stand = standAt(on, beam.stand);
    const frame: Frame = { surface: on, s: beam.stand, way: beam.way, skew: 0, stand };
    const { wedge: w } = group;
    const scene: Scene = {
      metal: metalOf(section),
      part,
      clad,
      wedge: plastic,
      into: stand.into,
      foot:
        plastic && w?.front != null
          ? foot(
              frame,
              w.front,
              w.length != null ? w.front - w.length : Math.min(...row.at.map(([x]) => x)) - half,
            )
          : null,
      plain: !known,
    };
    return {
      scene,
      strips: known
        ? stripsOf(frame, row, along, half, round, pulse, plastic, part, group)
        : exitStrips(on, beam as Beam, along, half, round, pulse, plan.c),
      round,
      side: 0,
      slant: 0,
      loss,
    };
  };
  const sides = (e: Emitter): [Emitter, Emitter | null] => {
    if (!leaning || !plastic) return [e, null];
    const side = Math.abs(wedge?.side ?? 0);
    const slant = Math.sin((wedge?.roof ?? 0) * DEG) / plastic.cL;
    return [
      { ...e, round: false, side: -side, slant },
      { ...e, round: false, side, slant: -slant },
    ];
  };

  const count = known ? row.at.length : 0;
  const firing = (beam: Beam, e: Emitter): { fire: Firing; zero: number } => {
    const c1 = plastic?.cL ?? plan.c;
    if (!known) {
      const n = e.strips.length;
      // The strips lie along the surface. A flat front leaves them when each fires as the front passes.
      const sin = Math.sin(beam.angle * DEG) / plan.c;
      const delays = Float64Array.from(e.strips, (s) => {
        const stand = standAt(beam.face ? (surfaceOf(section, beam.face) as Surface) : surface, beam.s);
        const x = (s.p[0] - stand.p[0]) * stand.ahead[0] + (s.p[1] - stand.p[1]) * stand.ahead[1];
        return beam.way * x * sin;
      });
      return { fire: { delays, weights: new Float64Array(n).fill(1) }, zero: 0 };
    }
    const delays = new Float64Array(count);
    const weights = new Float64Array(count);
    const [first, last] = beam.elements ?? [1, count];
    const own = firesElements(group) ? delaysOf(project, group, beam) : null;
    const heights = firesElements(group) ? weightsOf(group, first, last) : null;
    for (let i = first; i <= last; i++) {
      weights[i - 1] = heights?.[i - first] ?? 1;
      delays[i - 1] = own?.[i - first] ?? 0;
    }
    const n = last - first;
    const middle =
      ((delays[first - 1 + Math.floor(n / 2)] as number) + (delays[first - 1 + Math.ceil(n / 2)] as number)) /
      2;
    return { fire: { delays, weights }, zero: middle + beam.wedgePath / c1 };
  };

  /** Receiving delays for a focus at many ways along the beam. The middle element keeps its delay, so times stay. */
  const deepOf = (beam: Beam, fire: Firing): Shot['deep'] | null => {
    const [first, last] = beam.elements ?? [1, count];
    const mid = (d: ArrayLike<number>) => {
      const n = last - first;
      return ((d[first - 1 + Math.floor(n / 2)] as number) + (d[first - 1 + Math.ceil(n / 2)] as number)) / 2;
    };
    const far = beam.legs.reduce((sum, l) => sum + l.length, 0) * 1.1;
    const ways: number[] = [];
    for (let w = 3e-3; w < far * 1.15; w *= 1.15) ways.push(w);
    const laws = ways.map((focus): Firing => {
      const own = delaysOf(project, group, { ...beam, focus });
      const delays = new Float64Array(count);
      own?.forEach((d, i) => (delays[first - 1 + i] = d));
      const shift = mid(fire.delays) - mid(delays);
      for (let i = first - 1; i < last; i++) delays[i] = (delays[i] as number) + shift;
      return { delays, weights: fire.weights };
    });
    return {
      ways,
      laws,
      middle: (first + last) / 2 - 1,
      start: beam.wedgePath / (plastic?.cL ?? plan.c),
      c: plan.c,
    };
  };

  const stations: Station[] = [];
  if (plan.stand) {
    const [tx, rx] = sides(emitter(plan.stand));
    stations.push({ tx, rx, shots: [], beams: [], zero: [] });
  } else if (hasTwo(group.kind)) {
    const [a, b] = plan.beams;
    if (!a || !b) return 'noBeams';
    const [tx, rx] = [emitter(a), emitter(b)];
    const [one, two] = [firing(a, tx), firing(b, rx)];
    stations.push({
      tx,
      rx,
      shots: [{ tx: one.fire, rx: two.fire }],
      beams: [0],
      zero: [one.zero + two.zero],
    });
  } else {
    plan.beams.forEach((beam, i) => {
      let at = stations.at(-1);
      if (!at || plan.moves) {
        const [tx, rx] = sides(emitter(beam));
        stations.push((at = { tx, rx, shots: [], beams: [], zero: [] }));
      }
      const { fire, zero } = firing(beam, at.tx);
      const deep = focusesDeep(group) && known ? deepOf(beam, fire) : null;
      at.shots.push({ tx: fire, rx: fire, ...(deep && { deep }) });
      at.beams.push(i);
      at.zero.push(2 * zero);
    });
  }
  return { stations, pulse, filled: [...filled] };
}

function foot(frame: Frame, front: number, back: number): NonNullable<Scene['foot']> {
  const { p, ahead } = frame.stand;
  const ends = [frame.way * front, frame.way * back];
  return { p, ahead, from: Math.min(...ends), to: Math.max(...ends) };
}

function stripsOf(
  frame: Frame,
  row: Row,
  length: number,
  half: number,
  round: boolean,
  { f0 }: Pulse,
  wedge: Medium | null,
  part: Medium,
  group: Group,
): Strip[] {
  const wavelength = (wedge?.cL ?? part.cT) / f0;
  const lean = wedge ? (group.wedge?.angle ?? 0) * DEG : 0;
  const origin = place(frame, [0, 0]);
  const way = (x: number, h: number) => {
    const p = place(frame, [x, h]);
    return [p[0] - origin[0], p[1] - origin[1]] as const;
  };
  const along = way(Math.cos(lean), Math.sin(lean));
  const out = way(Math.sin(lean), -Math.cos(lean));
  const width = row.pitch ? Math.max(0.2 * row.pitch, row.pitch - (group.probe?.gap ?? 0)) : length;
  return row.at.flatMap((e, i) =>
    cut(
      width,
      half,
      place(frame, e),
      along,
      out,
      i,
      round,
      wavelength,
      wedge ? Math.max(0, e[1] - (width / 2) * Math.sin(lean)) : NEAREST,
    ),
  );
}

/** Only the exit point is known: a flat face on the surface, as wide as the probe is seen along its beam. */
function exitStrips(
  surface: Surface,
  beam: Beam,
  size: number,
  half: number,
  round: boolean,
  { f0 }: Pulse,
  c: number,
): Strip[] {
  const cos = Math.cos(beam.angle * DEG);
  const sin = Math.sin(beam.angle * DEG) * beam.way;
  const { ahead, into } = standAt(surface, beam.s);
  const out = [cos * into[0] + sin * ahead[0], cos * into[1] + sin * ahead[1]] as const;
  const n = Math.max(12, Math.ceil((size * 2 * f0) / c));
  return Array.from({ length: n }, (_, i) => {
    const at = ((i + 0.5) / n - 0.5) * size;
    return {
      p: [beam.entry[0] + (at / cos) * ahead[0], beam.entry[1] + (at / cos) * ahead[1]] as const,
      out,
      width: size / n,
      half: round ? Math.sqrt(Math.max(0, (size / 2) ** 2 - at * at)) : half,
      element: i,
    };
  });
}
