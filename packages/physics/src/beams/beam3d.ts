import { canSkewBeam, firesElements, sectionOf, type Group, type Project } from '@ultrasim/core';
import { delaysOf, elementsOf, steerOf, type Beam, type GroupPlan } from './beams.ts';
import { contactDirectivity } from './fan.ts';
import { lossAt } from './field.ts';
import { atInterface, type Medium } from '../interface.ts';
import { delaysFrom } from './law.ts';
import { weightsOf } from '../pulser.ts';
import { levelBetween, standAt, surfaceOf } from '../surface.ts';
import { DEG, refract, type Wave } from '../waves.ts';

/*
 * The field of one beam in space (PHYSICS.md 5.2). The face of every element is cut into small pieces, each piece sends
 * a round wave, and each wave goes through a flat surface by its quickest way. One frequency, the middle one.
 * Places: x forwards and y across, from the reference point of the wedge, z below the surface. Pieces lie h above it.
 */

type V3 = readonly [number, number, number];
/** Small pieces of the probe face: x, y, h, area, and the number of the element that each belongs to. */
export interface Pieces {
  at: Float64Array;
  element: Int32Array;
  /** Size of one piece along the row and across it, each as a vector (x, y, h). Zero: small against the wave. */
  sides: readonly [V3, V3];
}
/** Two flat media with one surface between them. `above` null: the pieces lie on the part itself. */
export interface Layers {
  above: Medium | null;
  part: Medium;
  wave: Wave;
  /** Thickness, where the far wall is parallel: deeper places are met after reflections. null: no far wall. */
  wall: number | null;
  /** Sound leaves the wedge between these two x only. */
  foot: readonly [from: number, to: number] | null;
  loss: readonly [a1: number, a4: number] | null;
  /** The pieces send the same to all sides, because only the exit point of the probe is known. */
  plain?: boolean;
}

/**
 * Quickest way from height h to depth z, `far` to the side, through a flat surface. The unknown is tan of the angle in
 * the faster medium: the distance grows with it along a curve that bends down only, so Newton's rule cannot miss,
 * whatever it starts from.
 */
export function crossing(far: number, h: number, z: number, c1: number, c2: number, start: number): number {
  const fast = c1 > c2;
  const [a, b] = fast ? [h, z] : [z, h];
  const g = fast ? c2 / c1 : c1 / c2;
  const g2 = 1 - g * g;
  let t = start;
  for (let i = 0; i < 30; i++) {
    const r = 1 / Math.sqrt(1 + g2 * t * t);
    const step = (a * t + b * g * t * r - far) / (a + b * g * r * r * r);
    const next = Math.max(0, t - step);
    // The time is shortest here, so an error in t counts by its square only.
    if (Math.abs(next - t) < 1e-5 * (1 + t)) return next;
    t = next;
  }
  return t;
}

/** Sound of a flat piece to one side: sin(x) / x, with 2 x the phase from edge to edge. */
const sinc = (x: number) => (Math.abs(x) < 1e-4 ? 1 : Math.sin(x) / x);

/** A complex value for each slowness p from 0 to `top`, in straight lines between 2048 steps. */
export const STEPS = 2048;
function sheetOf(top: number, make: (p: number) => readonly [number, number]) {
  const t = new Float64Array(2 * (STEPS + 2));
  for (let i = 0; i <= STEPS + 1; i++) t.set(make(Math.min(i / STEPS, 1 - 1e-9) * top), 2 * i);
  return t;
}

/** What a flat wave loses at the surface and at the free wall, for each slowness along them. */
export function tablesOf({ above, part, wave, wall, plain }: Layers) {
  const c = wave === 'L' ? part.cL : part.cT;
  const c1 = above?.cL ?? c;
  const top = 1 / Math.max(c, c1);
  const through = sheetOf(top, (p) => {
    if (plain) return [1, 0];
    if (!above) return contactDirectivity(wave, Math.asin(p * c), part);
    const { amplitude } = atInterface(above, part, 'L', p);
    return wave === 'L' ? amplitude.TL : amplitude.TT;
  });
  const back = wall
    ? sheetOf(top, (p) => {
        const { amplitude } = atInterface(part, null, wave, p);
        return wave === 'L' ? amplitude.RL : amplitude.RT;
      })
    : null;
  return { c, c1, top, through, back };
}

/**
 * Size of the field at places (x, y, z after each other), for waves that are fired late by `delays` and with `weights`.
 * Over a fluid face the unit is the pressure at the face. A longitudinal wave is one number; a shear wave moves
 * sideways, in another direction for each piece, so it is added as three.
 */
export function field3d(
  { at, element, sides }: Pieces,
  layers: Layers,
  delays: ArrayLike<number>,
  weights: ArrayLike<number>,
  f: number,
  places: Float64Array,
): Float64Array {
  const { wave, wall, foot, loss, above } = layers;
  const { c, c1, top, through, back } = tablesOf(layers);
  const n = places.length / 3;
  const parts = wave === 'L' ? 1 : 3;
  const sum = new Float64Array(2 * parts * n);
  const w = 2 * Math.PI * f;
  const [[ux, uy, uh], [vx, vy, vh]] = sides;
  const flat = !ux && !uy && !uh && !vx && !vy && !vh;
  const alpha = loss ? (lossAt(loss, f) * Math.LN10) / 20 : 0;
  for (let s = 0; s < element.length; s++) {
    const e = element[s] as number;
    const weight = weights[e] as number;
    if (!weight) continue;
    const [sx, sy, h, area] = [at[4 * s], at[4 * s + 1], at[4 * s + 2], at[4 * s + 3]] as [
      number,
      number,
      number,
      number,
    ];
    const strength = (weight * area * f) / c1;
    const late = delays[e] as number;
    let t = 0.5;
    for (let i = 0; i < n; i++) {
      const dx = (places[3 * i] as number) - sx;
      const dy = (places[3 * i + 1] as number) - sy;
      const z = places[3 * i + 2] as number;
      const far = Math.sqrt(dx * dx + dy * dy);
      let time: number;
      let p: number;
      let spread: number;
      let r2: number;
      let cos2: number;
      if (above) {
        t = crossing(far, h, z, c1, c, t);
        p = (t * top) / Math.sqrt(1 + t * t);
        const cos1 = Math.sqrt(1 - p * p * c1 * c1);
        cos2 = Math.sqrt(1 - p * p * c * c);
        const r1 = h / cos1;
        r2 = z / cos2;
        if (foot) {
          const x = far > 0 ? sx + (dx / far) * r1 * p * c1 : sx;
          if (x < foot[0] || x > foot[1]) continue;
        }
        time = (h * cos1) / c1 + (z * cos2) / c + p * far;
        // Spreading in the plane of the ray and square to it (PHYSICS.md 5.2).
        const g = c / c1;
        spread = 1 / Math.sqrt((r1 + ((g * cos1 * cos1) / (cos2 * cos2)) * r2) * (r1 + g * r2));
      } else {
        r2 = Math.sqrt(far * far + z * z);
        if (r2 === 0) continue;
        p = far / r2 / c;
        cos2 = z / r2;
        time = r2 / c;
        spread = 1 / r2;
      }
      const u = (p / top) * STEPS;
      const k = Math.min(STEPS, Math.floor(u));
      const v = u - k;
      let re = (through[2 * k] as number) * (1 - v) + (through[2 * k + 2] as number) * v;
      let im = (through[2 * k + 1] as number) * (1 - v) + (through[2 * k + 3] as number) * v;
      if (back) {
        const br = (back[2 * k] as number) * (1 - v) + (back[2 * k + 2] as number) * v;
        const bi = (back[2 * k + 1] as number) * (1 - v) + (back[2 * k + 3] as number) * v;
        for (let m = Math.ceil(z / (wall as number) - 1e-9) - 1; m > 0; m--) {
          const was = re;
          re = re * br - im * bi;
          im = was * bi + im * br;
        }
      }
      let face = 1;
      if (!flat) {
        // Slowness on the side of the pieces: along the surface, and down.
        const x = far > 0 ? (p * dx) / far : 0;
        const y = far > 0 ? (p * dy) / far : 0;
        const down = Math.sqrt(Math.max(0, 1 / (c1 * c1) - p * p));
        face = sinc((w / 2) * (x * ux + y * uy - down * uh)) * sinc((w / 2) * (x * vx + y * vy - down * vh));
      }
      const size = strength * face * spread * (alpha ? Math.exp(-alpha * r2) : 1);
      const turn = w * (time + late);
      const cos = Math.cos(turn) * size;
      const sin = Math.sin(turn) * size;
      const ar = re * cos - im * sin;
      const ai = re * sin + im * cos;
      if (parts === 1) {
        sum[2 * i] = (sum[2 * i] as number) + ar;
        sum[2 * i + 1] = (sum[2 * i + 1] as number) + ai;
      } else if (far > 0) {
        const o = 6 * i;
        const x = (cos2 * dx) / far;
        const y = (cos2 * dy) / far;
        const down = -p * c;
        sum[o] = (sum[o] as number) + ar * x;
        sum[o + 1] = (sum[o + 1] as number) + ai * x;
        sum[o + 2] = (sum[o + 2] as number) + ar * y;
        sum[o + 3] = (sum[o + 3] as number) + ai * y;
        sum[o + 4] = (sum[o + 4] as number) + ar * down;
        sum[o + 5] = (sum[o + 5] as number) + ai * down;
      }
    }
  }
  return Float64Array.from({ length: n }, (_, i) => {
    let s = 0;
    for (let q = 2 * parts * i; q < 2 * parts * (i + 1); q++) s += (sum[q] as number) ** 2;
    return Math.sqrt(s);
  });
}

/** Why a group has no beam in space. */
export type Mute3 = 'clad' | 'noBeams' | 'kind' | 'noSize' | 'noDensity' | 'curve';
export interface Ask3 {
  /** Which beam of the plan, counted from 0. */
  beam: number;
  /** Depth of the level cut, metres. Deeper than the wall: after reflections, the part folded open. */
  depth: number;
}
/** A flat picture: value of column i and row j at i + j nx, in dB under its own highest value. */
export interface Map3 {
  x0: number;
  dx: number;
  nx: number;
  y0: number;
  dy: number;
  ny: number;
  dB: Float32Array;
}
export interface Beam3 {
  /** Upright cut along the beam: way from the exit point, and depth. */
  side: Map3;
  /** Level cut at the depth asked for: forwards and across, from the exit point. */
  level: Map3;
  /** The strongest place of the level cut, seen from the exit point: degrees. Skew is against the probe. */
  angle: number;
  skew: number;
  /** Size of an echo there at -6 dB, metres, along the beam and across it. null: wider than the picture. */
  along: number | null;
  across: number | null;
  asked: Ask3 & { steer: number };
  /** Largest skew, degrees, before the lobe on the other side is the stronger one. null: no rows, or no limit. */
  limit: number | null;
  wall: number | null;
  /** Elements that fire, and the small pieces they were cut into. */
  fired: number;
  pieces: number;
}

/** How deep the beam can be followed: the wall, once for each leg while the walls stay parallel. */
export function depths3(beam: Beam): { wall: number | null; most: number } {
  const deep = (i: number) => {
    const l = beam.legs[i];
    return l ? Math.abs(l.b[1] - l.a[1]) : 0;
  };
  const steep = (i: number) => {
    const l = beam.legs[i];
    return l ? Math.abs((l.b[0] - l.a[0]) / (l.b[1] - l.a[1])) : NaN;
  };
  const wall = deep(0);
  let n = 1;
  while (
    beam.legs[n]?.wave === beam.legs[0]?.wave &&
    Math.abs(deep(n) - wall) < 1e-6 &&
    Math.abs(steep(n) - steep(0)) < 1e-6
  )
    n++;
  return { wall, most: n * wall };
}

/** A probe right on the part is cut fine enough from this depth on, as in `probe.ts`. */
const NEAREST = 8e-3;

const cuts = new WeakMap<Group, Map<string, ReturnType<typeof cutPieces>>>();
/** Beams of the same elements get the very same pieces, so that they can share the rays from them. */
function piecesOf(group: Group, c1: number, first: number, last: number, side: -1 | 0 | 1) {
  let known = cuts.get(group);
  if (!known) cuts.set(group, (known = new Map()));
  const key = `${c1} ${first} ${last} ${side}`;
  let made = known.get(key);
  if (made === undefined) known.set(key, (made = cutPieces(group, c1, first, last, side)));
  return made;
}

/** One side of the probe as small pieces, and the middle of each element. side: -1 or 1 for the halves of a dual. */
function cutPieces(group: Group, c1: number, first: number, last: number, side: -1 | 0 | 1) {
  const { probe, wedge } = group;
  const row = elementsOf(group);
  if (!probe?.frequency || row.needs.length) return null;
  const lean = (wedge?.angle ?? 0) * DEG;
  const roof = side ? (wedge?.roof ?? 0) * DEG : 0;
  const away = side * Math.abs(wedge?.side ?? 0);
  const round = probe.elements === null && probe.diameter !== null;
  const rows = probe.rows ?? 1;
  const high =
    probe.rows && probe.rowPitch ? probe.rowPitch : round ? probe.diameter : (probe.elevation ?? probe.width);
  const long = row.pitch
    ? Math.max(0.2 * row.pitch, row.pitch - (probe.gap ?? 0))
    : round
      ? probe.diameter
      : (row.size ?? probe.length);
  if (!high || !long) return null;
  // So narrow that its edges are less than a quarter radian off a flat wave, from 8 mm deep in the part on.
  const near =
    NEAREST + (wedge ? Math.max(0, Math.min(...row.at.slice(first - 1, last).map(([, h]) => h))) : 0);
  const wavelength = c1 / probe.frequency;
  const most = Math.max(wavelength / 2, Math.sqrt((near * wavelength) / 3.5));
  const [nx, ny] = [Math.ceil(long / most), Math.ceil(high / most)].map((n) =>
    round ? Math.max(12, n) : n,
  ) as [number, number];
  const at: number[] = [];
  const element: number[] = [];
  const middles: [number, number, number][] = [];
  /** A place on the face: `u` along the row, `v` across it. The halves of a dual lean towards the middle. */
  const place = (x: number, h: number, u: number, v: number): [number, number, number] => [
    x + u * Math.cos(lean),
    away + v * Math.cos(roof),
    h + u * Math.sin(lean) + side * v * Math.sin(roof),
  ];
  for (let i = first; i <= last; i++) {
    const [x, h] = row.at[i - 1] as readonly [number, number];
    for (let r = 0; r < rows; r++) {
      const mid = (r - (rows - 1) / 2) * high;
      for (let a = 0; a < nx; a++)
        for (let b = 0; b < ny; b++) {
          const [u, v] = [((a + 0.5) / nx - 0.5) * long, ((b + 0.5) / ny - 0.5) * high];
          if (round && u * u + v * v > (long / 2) ** 2) continue;
          at.push(...place(x, h, u, mid + v), (long * high) / nx / ny);
          element.push(middles.length);
        }
      middles.push(place(x, h, 0, mid));
    }
  }
  return {
    pieces: {
      at: Float64Array.from(at),
      element: Int32Array.from(element),
      sides: [
        [(long / nx) * Math.cos(lean), 0, (long / nx) * Math.sin(lean)],
        [0, (high / ny) * Math.cos(roof), (side * high * Math.sin(roof)) / ny],
      ] as const,
    },
    middles,
    rows,
    roof,
  };
}

/** One side of the probe with one law: what `field3d` needs, and what the screen shows. */
export interface Half3 {
  pieces: Pieces;
  delays: Float64Array;
  weights: number[];
}
/** The probe behind one beam, x forwards from the reference point of its wedge. */
export interface Source3 {
  /** One, or the sending and the receiving half of a dual probe. */
  own: Half3[];
  layers: Omit<Layers, 'wall'>;
  f: number;
  /** Speed and angle (radians) of the beam in the part, and its electronic skew. */
  c: number;
  angle: number;
  steer: number;
  /** Where the beam enters the part. */
  exit: readonly [number, number];
  /** Time from the first firing until the middle of the beam enters the part. */
  zero: number;
  /** Elements that fire, and their rows. */
  fired: number;
  rows: number;
}

/** A crystal of which only the exit point is known: a flat face in the surface, that sends the same to all sides. */
function facePieces(group: Group, angle: number, c: number): Half3 | null {
  const { probe } = group;
  const round = probe?.diameter != null;
  const long = round ? probe.diameter : (probe?.length ?? null);
  const high = round ? probe.diameter : (probe?.elevation ?? probe?.width ?? null);
  if (!probe?.frequency || !long || !high) return null;
  const most = Math.max(c / probe.frequency / 2, Math.sqrt((NEAREST * c) / probe.frequency / 6));
  const [nx, ny] = [Math.max(12, Math.ceil(long / most)), Math.max(12, Math.ceil(high / most))];
  const cos = Math.cos(angle);
  const [at, element, delays]: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < nx; i++) {
    const u = ((i + 0.5) / nx - 0.5) * long;
    delays.push(((u + long / 2) * Math.sin(angle)) / cos / c);
    for (let j = 0; j < ny; j++) {
      const v = ((j + 0.5) / ny - 0.5) * high;
      if (round && u * u + v * v > (long / 2) ** 2) continue;
      at.push(u / cos, v, 0, (long * high) / nx / ny);
      element.push(i);
    }
  }
  return {
    pieces: {
      at: Float64Array.from(at),
      element: Int32Array.from(element),
      sides: [
        [long / nx / cos, 0, 0],
        [0, high / ny, 0],
      ],
    },
    delays: Float64Array.from(delays),
    weights: delays.map(() => 1),
  };
}

/** Is the place of the crystal known? The rule of `probe.ts`. */
const placed = (group: Group, beam: Beam) =>
  !elementsOf(group).needs.length &&
  !(group.wedge === null && group.probe?.elements === null && beam.angle !== 0);

/** The probe of one beam of the plan, with the delays that make the beam. */
export function source3(project: Project, group: Group, plan: GroupPlan, index: number): Source3 | Mute3 {
  const { probe, wedge } = group;
  const { material } = project;
  const beam = plan.beams[index];
  if (!probe?.frequency || !beam) return 'noBeams';
  if (group.kind === 'surface' || group.kind === 'tfm' || probe.kind === 'curved' || probe.kind === 'annular')
    return 'kind';
  if (!material.cL || !material.cT) return 'noBeams';
  if (material.density === null) return 'noDensity';
  const straight = beam.legs[0];
  // The model knows a level surface only: the far way of the first leg must agree with the angle of the beam.
  if (!straight) return 'noBeams';
  const surface = surfaceOf(sectionOf(project), beam.face ?? group.face);
  if (!surface || standAt(surface, beam.s).radius > 0 || !levelBetween(surface, beam.stand, beam.s))
    return 'curve';

  const f = probe.frequency;
  const { wave, c } = plan;
  const part: Medium = { rho: material.density, cL: material.cL, cT: material.cT };
  const known = placed(group, beam);
  // Shear speed and density of a wedge are never in the data sheet: a common wedge plastic (PHYSICS.md 0).
  const above: Medium | null =
    !wedge?.velocity || !known
      ? null
      : wedge.velocity < 1600
        ? { rho: 1000, cL: wedge.velocity, cT: 0 }
        : { rho: 1050, cL: wedge.velocity, cT: (wedge.velocity * 1157) / 2337 };
  const c1 = above?.cL ?? c;
  const angle = beam.angle * DEG;
  const lossOf = wave === 'L' ? [material.attL1, material.attL4] : [material.attT1, material.attT4];
  const front = wedge?.front;
  const layers: Source3['layers'] = {
    above,
    part,
    wave,
    foot: above && front != null && wedge?.length != null ? [front - wedge.length, front] : null,
    loss: lossOf.some((v) => v !== null) ? [lossOf[0] ?? 0, lossOf[1] ?? 0] : null,
    plain: !known,
  };
  if (!known) {
    const face = facePieces(group, angle, c);
    if (!face) return 'noSize';
    const n = face.delays.length;
    const zero = ((face.delays[0] as number) + (face.delays[n - 1] as number)) / 2;
    return { own: [face], layers, f, c, angle, steer: 0, exit: [0, 0], zero, fired: 1, rows: 1 };
  }
  const steer = steerOf(group) * DEG;
  const [first, last] = beam.elements ?? [1, probe.elements ?? 1];
  const two = probe.kind.startsWith('dual') && wedge?.roof != null && wedge.side != null && above;
  const halves = (two ? ([-1, 1] as const) : ([0] as const)).map((s) => piecesOf(group, c1, first, last, s));
  const one = halves[0];
  if (!one) return 'noSize';

  const [px, py] = [
    (Math.sin(angle) * Math.cos(steer)) / c,
    (Math.sin(angle) * Math.sin(steer)) / c,
  ] as const;
  const used = one.middles;
  const [a, b] = [used[0], used.at(-1)] as [[number, number, number], [number, number, number]];
  const [mx, mh] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
  /** Exit point: where the middle of the elements sends the beam into the part. */
  const inWedge = above ? refract(beam.angle, c, c1) : 0;
  if (inWedge === null) return 'noBeams';
  const under = above ? mh * Math.tan(inWedge * DEG) : 0;
  const exit = [mx + under * Math.cos(steer), under * Math.sin(steer)] as const;

  const fixed = !firesElements(group);
  const heights = fixed ? null : weightsOf(group, first, last);
  const own = halves.map((half): Half3 => {
    const { middles, rows, roof, pieces } = half as NonNullable<typeof half>;
    const times = middles.map(([x, y, h]) => {
      if (fixed) return 0;
      if (beam.focus) {
        // A probe with one row focuses along the row only.
        const [tx, ty, tz] = [
          exit[0] + beam.focus * Math.sin(angle) * Math.cos(steer) - x,
          rows > 1 ? exit[1] + beam.focus * Math.sin(angle) * Math.sin(steer) - y : 0,
          beam.focus * Math.cos(angle),
        ];
        const far = Math.hypot(tx, ty);
        if (!above) return Math.hypot(far, tz) / c;
        const t = crossing(far, h, tz, c1, c, 0.5);
        const p = t / Math.max(c, c1) / Math.sqrt(1 + t * t);
        return h * Math.sqrt(1 / c1 ** 2 - p * p) + tz * Math.sqrt(1 / c ** 2 - p * p) + p * far;
      }
      // A flat wave. Rows that lean fire together when the beam is not skewed: their lean brings the halves together.
      const lean = Math.sign(-(middles[0]?.[1] ?? 0)) * Math.sin(roof) * Math.sqrt(1 / c1 ** 2 - px * px);
      const across = rows > 1 ? lean + py : 0;
      const up = above ? Math.sqrt(Math.max(0, 1 / c1 ** 2 - px * px - across * across)) : 0;
      return h * up - px * x - across * y;
    });
    return {
      pieces,
      delays: Float64Array.from(delaysFrom(times)),
      weights: middles.map((_, i) => heights?.[Math.floor(i / rows)] ?? 1),
    };
  });
  // The middle one or two of the elements, and of their rows.
  const { rows } = one;
  const n = last - first + 1;
  const mids = (k: number) => [Math.floor((k - 1) / 2), Math.ceil((k - 1) / 2)];
  const { delays } = own[0] as Half3;
  const four = mids(n).flatMap((i) => mids(rows).map((r) => delays[i * rows + r] as number));
  const zero = four.reduce((x, y) => x + y, 0) / 4 + (above ? mh / Math.cos(inWedge * DEG) / c1 : 0);
  return { own, layers, f, c, angle, steer, exit, zero, fired: used.length, rows };
}

/**
 * Firing delays of one beam as rows of elements, seconds. A probe with one row has one. The rows of a matrix probe fire
 * at other times when the beam is skewed or focused. Where that model cannot follow, all rows fire together, and a
 * beam skewed by its rows has no delays at all: null.
 */
export function rowDelays(project: Project, group: Group, plan: GroupPlan, index: number): number[][] | null {
  const beam = plan.beams[index];
  const flat = beam ? delaysOf(project, group, beam) : null;
  if (!flat || !canSkewBeam(group)) return flat && [flat];
  const source = source3(project, group, plan, index);
  if (typeof source === 'string') return steerOf(group) ? null : [flat];
  const { delays } = source.own[0] as Half3;
  return Array.from({ length: source.rows }, (_, r) =>
    Array.from({ length: delays.length / source.rows }, (_, i) => delays[i * source.rows + r] as number),
  );
}

/** The field of one beam of the plan, sent and received, as two cuts. */
export function beam3d(project: Project, group: Group, plan: GroupPlan, ask: Ask3): Beam3 | Mute3 {
  if (project.clad) return 'clad';
  const beam = plan.beams[ask.beam];
  const source = source3(project, group, plan, ask.beam);
  if (typeof source === 'string') return source;
  if (!beam || !group.probe) return 'noBeams';
  const { own, f, c, angle, steer, exit } = source;
  const { wall, most } = depths3(beam);
  const depth = Math.max(1e-3, Math.min(most, ask.depth));
  const layers: Layers = { ...source.layers, wall };
  /** Heard after there and back: what the sender gives times what the receiver hears. */
  const echo = (places: Float64Array) => {
    const all = own.map((s) => field3d(s.pieces, layers, s.delays, s.weights, f, places));
    const [t, r] = [all[0] as Float64Array, all.at(-1) as Float64Array];
    return t.map((v, i) => v * (r[i] as number));
  };
  const mapOf = (
    grid: Omit<Map3, 'dB'>,
    place: (u: number, v: number) => readonly [number, number, number],
  ) => {
    const places = new Float64Array(3 * grid.nx * grid.ny);
    for (let j = 0; j < grid.ny; j++)
      for (let i = 0; i < grid.nx; i++)
        places.set(place(grid.x0 + i * grid.dx, grid.y0 + j * grid.dy), 3 * (i + j * grid.nx));
    const heard = echo(places);
    const high = heard.reduce((m, v) => Math.max(m, v), 0) || 1;
    return { map: { ...grid, dB: Float32Array.from(heard, (v) => 20 * Math.log10(v / high + 1e-9)) }, heard };
  };
  const grid = (x0: number, x1: number, nx: number, y0: number, y1: number, ny: number) => ({
    x0,
    dx: (x1 - x0) / (nx - 1),
    nx,
    y0,
    dy: (y1 - y0) / (ny - 1),
    ny,
  });

  const tan = Math.tan(Math.abs(angle));
  const reach = most * tan + Math.max(5e-3, 0.3 * most);
  const behind = -Math.max(5e-3, 0.3 * most);
  const side = mapOf(grid(behind, reach, 121, most / 90, most, 90), (s, z) => [
    exit[0] + s * Math.cos(steer) * Math.sign(angle || 1),
    exit[1] + s * Math.sin(steer) * Math.sign(angle || 1),
    z,
  ]).map;
  const [bx, by] = [depth * Math.tan(angle) * Math.cos(steer), depth * Math.tan(angle) * Math.sin(steer)];
  const wide = Math.max(8e-3, (0.35 * depth) / Math.cos(angle));
  const shape = grid(bx - wide, bx + wide, 81, by - wide, by + wide, 81);
  const level = mapOf(shape, (x, y) => [exit[0] + x, exit[1] + y, depth]);

  // The strongest place, finer than the grid by a parabola on each axis.
  const best = level.heard.indexOf(level.heard.reduce((m, v) => Math.max(m, v), 0));
  const [bi, bj] = [best % shape.nx, Math.floor(best / shape.nx)];
  const fine = (step: number, on: boolean) => {
    const [l, m, r] = [level.heard[best - step] ?? 0, level.heard[best] ?? 0, level.heard[best + step] ?? 0];
    const bend = l - 2 * m + r;
    return on && bend < 0 ? (l - r) / (2 * bend) : 0;
  };
  const peak = [
    shape.x0 + (bi + fine(1, bi > 0 && bi < shape.nx - 1)) * shape.dx,
    shape.y0 + (bj + fine(shape.nx, bj > 0 && bj < shape.ny - 1)) * shape.dy,
  ] as const;
  const turned = Math.abs(peak[0]) + Math.abs(peak[1]) > 1e-4 ? Math.atan2(peak[1], Math.abs(peak[0])) : 0;
  /** Width at half height along a line through the strongest place. */
  const width = (ux: number, uy: number): number | null => {
    const n = 241;
    const line = new Float64Array(3 * n);
    const room = 1.5 * wide;
    for (let i = 0; i < n; i++) {
      const s = ((2 * i) / (n - 1) - 1) * room;
      line.set([exit[0] + peak[0] + s * ux, exit[1] + peak[1] + s * uy, depth], 3 * i);
    }
    const heard = echo(line);
    const mid = (n - 1) / 2;
    const half = (heard[mid] as number) / 2;
    const end = (way: 1 | -1) => {
      for (let i = mid; i > 0 && i < n - 1; i += way) {
        const [u, v] = [heard[i] as number, heard[i + way] as number];
        if (v < half) return Math.abs(i - mid) + (u - half) / (u - v);
      }
      return null;
    };
    const [l, r] = [end(-1), end(1)];
    return l === null || r === null ? null : ((l + r) * 2 * room) / (n - 1);
  };
  // The lobe stands one wavelength / row pitch beside the beam (PHYSICS.md 4.1). The nearer to the middle is stronger.
  const nearest =
    canSkewBeam(group) && group.probe.rowPitch
      ? c / f / (2 * group.probe.rowPitch * Math.sin(Math.abs(angle)))
      : 1;
  const [cs, sn] = [Math.cos(turned), Math.sin(turned) * Math.sign(peak[0] || 1)];
  return {
    side,
    level: level.map,
    angle: Math.atan(Math.hypot(...peak) / depth) / DEG,
    skew: turned / DEG,
    along: width(cs, sn),
    across: width(-sn, cs),
    asked: { ...ask, depth, steer: steer / DEG },
    limit: nearest < 1 ? Math.asin(nearest) / DEG : null,
    wall,
    fired: source.fired,
    pieces: (own[0] as Half3).pieces.element.length,
  };
}
