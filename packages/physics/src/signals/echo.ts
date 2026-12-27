import type { Group, Point } from '@ultrasim/core';
import { mul, sub, times, turn, type Complex } from '../complex.ts';
import type { Arrival, Fan, Scene } from '../beams/fan.ts';
import {
  acrossAt,
  arriving,
  fansOf,
  fieldAt,
  lengthsOf,
  speedAt,
  spreadAcross,
  type At,
  type Emitter,
  type Firing,
} from '../beams/field.ts';
import { filterAt, squareAt } from '../pulser.ts';
import { bondEcho, faceEcho, holeChanged, holeScatter, tipScatter, type Solid } from '../scatter.ts';
import { inClad } from '../trace.ts';
import type { Wave } from '../waves.ts';

/**
 * The signal model (PHYSICS.md 7, after Auld 1979 and Schmerr 2016). An echo is the sound the sending beam brings to a
 * place, times what that place throws back, times the sound the receiving beam would bring there. Everything is
 * relative: the same chain gives the echo of the reference hole, and heights are told against that one.
 */
export interface Pulse {
  /** Centre frequency in Hz, and width at -6 dB as a share of it. */
  f0: number;
  bandwidth: number;
  /** Pulse width and filters. Without them: a pulse of half a period, and all that comes in. */
  tune?: Pick<Group, 'pulseWidth' | 'highPass' | 'lowPass'>;
}

/** Frequencies of one echo and the share of each in the pulse: a bell curve (PHYSICS.md 7). */
export function bandOf({ f0, bandwidth, tune }: Pulse, n = 28): { f: Float64Array; share: Float64Array } {
  const sigma = (bandwidth * f0) / (2 * Math.sqrt(2 * Math.log(2)));
  const reach = Math.min(3.3 * sigma, 0.95 * f0);
  const f = Float64Array.from({ length: n }, (_, i) => f0 - reach + (2 * reach * (i + 0.5)) / n);
  const raw = f.map((v) => Math.exp(-((v - f0) ** 2) / (2 * sigma * sigma)));
  const sum = raw.reduce((a, b) => a + b, 0);
  // The sum stays that of the bell: a filter or a bad pulse width also makes the echo weaker.
  const kept = (hz: number) => (tune ? squareAt(tune.pulseWidth, hz, f0) * filterAt(tune, hz) : 1);
  return { f, share: raw.map((v, i) => (v / sum) * kept(f[i] as number)) };
}

/**
 * Enough frequencies for echoes that last `late` seconds longer than the pulse. Frequencies df apart repeat every
 * 1 / df seconds, so that must hold the pulse (about 1.2 / sigma), the late part and one period.
 */
export function bandsFor({ f0, bandwidth, tune }: Pulse, late: number, least: number): number {
  const sigma = (bandwidth * f0) / (2 * Math.sqrt(2 * Math.log(2)));
  const reach = Math.min(3.3 * sigma, 0.95 * f0);
  // A long pulse and a narrow filter make every echo longer: by the width, and about a period of the corner.
  const longer = tune
    ? tune.pulseWidth + (tune.highPass && 1 / tune.highPass) + (tune.lowPass && 1 / tune.lowPass)
    : 0;
  return Math.max(least, Math.ceil(2 * reach * (late + longer + 1.2 / sigma + 1 / f0)));
}
export const lateOf = (spots: readonly { late?: number }[]) =>
  spots.reduce((m, s) => Math.max(m, s.late ?? 0), 0);

/** One received signal, with the carrier taken out: RF = Re(value x exp(-2 pi i f0 t)). Times from `start`. */
export interface Trace {
  start: number;
  dt: number;
  re: Float64Array;
  im: Float64Array;
}
/** Samples per period of the centre frequency. */
const RATE = 4;
export const emptyTrace = ({ f0 }: Pulse, start: number, length: number): Trace => {
  const dt = 1 / (RATE * f0);
  const n = Math.max(1, Math.ceil(length / dt - 1e-6) + 1);
  return { start, dt, re: new Float64Array(n), im: new Float64Array(n) };
};

/** A straight free face, or one side of it. Waves of length of the y range it covers belong to the caller. */
export type Reflector =
  /** rough: root mean square height of the face. */
  | { kind: 'face'; a: Point; b: Point; tipA: boolean; tipB: boolean; rough?: number }
  /** Round and flat, as the end of a drilled hole. a and b: both ends of its diameter in the drawing. */
  | { kind: 'disc'; a: Point; b: Point }
  /** Side of a closed body. It throws back only what comes from outside. The outside lies to the left, from a to b. */
  | { kind: 'side'; a: Point; b: Point }
  | { kind: 'hole'; at: Point; radius: number }
  /** A small ball-shaped pore. y: its place along the part, from the middle of the flaw. */
  | { kind: 'pore'; at: Point; radius: number; y: number };

/** Piece of a reflector: a place, how far it reaches along the part, and what it throws back at each frequency. */
export interface Spot {
  p: Point;
  /** Half of its length along the part. Infinity: all along. 0: a point. */
  half: number;
  y: number;
  /** What it throws back at each frequency, for waves that arrive along a (sent) and b (the receiver as a sender). */
  back: (a: Way, b: Way, f: Float64Array) => Complex[];
  /** A piece of a flat face: its normal and size. lit: only sound against the normal is thrown back. */
  face?: { n: Point; size: number; lit: boolean; rough?: number };
  /** The last part of the echo comes this much later, seconds: the wave that creeps round a hole. */
  late?: number;
}
/** Direction in which a wave arrives. */
export type Way = Pick<At, 'dx' | 'dz'>;
/** The wave that arrives, and the one that the receiver hears: as if it were sent by it. */
export type Waves = readonly [Wave, Wave];

const dirOf = (v: Way) => [v.dx, v.dz] as const;
const speed = (m: Solid, w: Wave) => (w === 'L' ? m.cL : m.cT);

/**
 * What is left of the mirror echo of a rough face: exp(-(2 pi f q)^2 rms^2 / 2), with q the change of the slowness
 * across the face. For an echo straight back it is exp(-2 k^2 rms^2): the coherent part of
 * the Kirchhoff model for heights in a bell curve (sources in docs/VALIDATION.md, phase 15). The sound that the
 * roughness scatters to all sides is left out, so a very rough face gives more than this.
 */
export const roughLoss = (q: number, hz: number, rough: number) =>
  rough ? Math.exp(-((2 * Math.PI * hz * q * rough) ** 2) / 2) : 1;

/**
 * Kirchhoff part of a piece of face: i omega / 4 pi times the kernel (PHYSICS.md 6.2 and 7). The phase runs on along
 * the piece, and its exact sum over the piece is the sin(x) / x.
 */
export const faceSpot = (
  solid: Solid,
  [wa, wb]: Waves,
  p: Point,
  n: Point,
  size: number,
  half: number,
  rough = 0,
): Spot => ({
  p,
  half,
  y: 0,
  face: { n, size, lit: false, ...(rough && { rough }) },
  back(a, b, f) {
    const k = mul(faceEcho(solid, wa, dirOf(a), wb, dirOf(b), n), [0, size / 2]);
    const along = (v: Way, w: Wave) => (v.dz * n[0] - v.dx * n[1]) / speed(solid, w);
    const turns = (along(a, wa) + along(b, wb)) * Math.PI * size;
    const across = (v: Way, w: Wave) => (v.dx * n[0] + v.dz * n[1]) / speed(solid, w);
    const q = across(a, wa) + across(b, wb);
    return Array.from(f, (hz) => {
      const x = turns * hz;
      return times(k, (Math.abs(x) < 1e-6 ? hz : (hz * Math.sin(x)) / x) * roughLoss(q, hz, rough));
    });
  },
});

/** Angle of a direction from the face of a crack, 0 to 2 pi, turning from the face. */
const fromFace = (face: Point, x: number, z: number) => {
  const t = Math.atan2(face[0] * z - face[1] * x, face[0] * x + face[1] * z);
  return t < 0 ? t + 2 * Math.PI : t;
};

/**
 * Edge of a crack: the tip formula minus the edge the Kirchhoff sum already has, so that nothing counts twice and the
 * mirror and shadow directions stay finite (PHYSICS.md 6.4: the physical theory of diffraction).
 */
const tipSpot = (solid: Solid, [wa, wb]: Waves, p: Point, face: Point, half: number): Spot => {
  const n: Point = [-face[1], face[0]];
  const [ca, cb] = [speed(solid, wa), speed(solid, wb)];
  return {
    p,
    half,
    y: 0,
    back(a, b, f) {
      const run = (va: Point, vb: Point) =>
        (va[0] * face[0] + va[1] * face[1]) / ca + (vb[0] * face[0] + vb[1] * face[1]) / cb;
      const q = run(dirOf(a), dirOf(b));
      let [from, to] = [fromFace(face, -a.dx, -a.dz), fromFace(face, -b.dx, -b.dz)];
      // Both formulas grow without limit at the mirror and the shadow, and their difference does not. A step of
      // half a degree aside keeps the difference and loses the numbers without limit.
      if (Math.abs(q * cb) < 0.01) to += to < Math.PI ? 0.01 : -0.01;
      from = Math.min(2 * Math.PI - 1e-3, Math.max(1e-3, from));
      to = Math.min(2 * Math.PI - 1e-3, Math.max(1e-3, to));
      const way = (t: number): Point => [
        -(Math.cos(t) * face[0] - Math.sin(t) * face[1]),
        -(Math.cos(t) * face[1] + Math.sin(t) * face[0]),
      ];
      const [da, db] = [way(from), way(to)];
      // A shear wave that leaves counts its movement the other way round (case S11).
      const tip = mul(
        tipScatter(wa, from, wb, to, solid),
        times(turn(-Math.PI / 4), (wa === wb ? 1 : -1) * cb * cb),
      );
      const edge = times(faceEcho(solid, wa, da, wb, db, n), -1 / (4 * Math.PI * run(da, db)));
      const k = sub(tip, edge);
      return Array.from(f, () => k);
    },
  };
};

const memoHole = new Map<string, Complex[]>();
export const holeSpot = (solid: Solid, [wa, wb]: Waves, p: Point, radius: number, half: number): Spot => ({
  p,
  half,
  y: 0,
  // Half way round and back across, at the shear speed.
  late: ((Math.PI + 2) * radius) / solid.cT,
  back(a, b, f) {
    const same = wa === wb;
    // Same wave: the angle between both ways in. Changed: from the way on of L to the way out of T, with its sign.
    const [l, t] = wa === 'L' ? [a, b] : [b, a];
    const turned = Math.round(
      (same
        ? Math.acos(Math.max(-1, Math.min(1, a.dx * b.dx + a.dz * b.dz)))
        : Math.atan2(l.dz * t.dx - l.dx * t.dz, -l.dx * t.dx - l.dz * t.dz)) * 60,
    );
    const key = `${same ? wa : 'LT'} ${turned} ${f[0]} ${f.at(-1)} ${f.length} ${radius} ${solid.cL} ${solid.cT}`;
    let v = memoHole.get(key);
    if (!v) {
      if (memoHole.size > 5000) memoHole.clear();
      // T to L is L to T with both ways changed over: what is left of the two speeds is the same.
      const c = same ? speed(solid, wa) : solid.cT;
      v = Array.from(f, (hz) =>
        mul(
          same
            ? holeScatter(wa, turned / 60, hz, radius, solid)
            : holeChanged(turned / 60, hz, radius, solid),
          times(turn(-Math.PI / 4), (same ? 1 : -1) * c * c),
        ),
      );
      memoHole.set(key, v);
    }
    return v;
  },
});

/**
 * A ball-shaped pore by the Kirchhoff rule, for an echo: A = i k a^2 times the integral of u exp(2 i k a (1 - u)) over
 * u from 0 to 1. Far above k a = 1 it is a / 2, the mirror echo of a ball. A simple model: no creeping waves, and the
 * same in all directions. It changes no wave.
 */
const poreSpot = (solid: Solid, [wa, wb]: Waves, p: Point, radius: number, y: number): Spot => ({
  p,
  half: 0,
  y,
  back: (_a, _b, f) =>
    Array.from(f, (hz): Complex => {
      if (wa !== wb) return [0, 0];
      const c = speed(solid, wa);
      const x = ((4 * Math.PI * hz) / c) * radius;
      // Integral of u exp(-i x u) from 0 to 1 = (exp(-i x)(1 + i x) - 1) / x^2. The front of the ball lies nearer.
      const e = turn(-x);
      const whole: Complex = [(e[0] - x * e[1] - 1) / (x * x), (e[1] + x * e[0]) / (x * x)];
      return times(mul([0, x / 2], whole), c * c * radius);
    }),
});

/** Cuts a reflector into places close enough for `wave`, for an echo that comes as one wave and leaves as another. */
export function spotsOf(
  r: Reflector,
  solid: Solid,
  waves: Waves,
  f0: number,
  half: number,
  wave: Wave = waves[0],
  /** Pieces in one wave. The phase runs straight along each, so fewer are fine when all are far away. */
  per = 4,
): Spot[] {
  if (r.kind === 'hole') return [holeSpot(solid, waves, r.at, r.radius, half)];
  if (r.kind === 'pore') return [poreSpot(solid, waves, r.at, r.radius, r.y)];
  const [dx, dz] = [r.b[0] - r.a[0], r.b[1] - r.a[1]];
  const l = Math.hypot(dx, dz);
  const n = Math.max(1, Math.ceil((per * l * f0) / speed(solid, wave)));
  const t: Point = [dx / l, dz / l];
  const normal: Point = [t[1], -t[0]];
  const spots = Array.from({ length: n }, (_, i) => {
    const at = ((i + 0.5) / n) * l;
    const wide = r.kind === 'disc' ? Math.sqrt(at * (l - at)) : half;
    const spot = faceSpot(
      solid,
      waves,
      [r.a[0] + t[0] * at, r.a[1] + t[1] * at],
      normal,
      l / n,
      wide,
      r.kind === 'face' ? r.rough : 0,
    );
    if (r.kind !== 'side') return spot;
    return {
      ...spot,
      face: { n: normal, size: l / n, lit: true },
      back: (a: Way, b: Way, f: Float64Array) =>
        a.dx * normal[0] + a.dz * normal[1] < 0 ? spot.back(a, b, f) : Array.from(f, (): Complex => [0, 0]),
    };
  });
  if (r.kind === 'face') {
    if (r.tipA) spots.push(tipSpot(solid, waves, r.a, t, half));
    if (r.tipB) spots.push(tipSpot(solid, waves, r.b, [-t[0], -t[1]], half));
  }
  return spots;
}

/** A free wall of the part, as places with a weight that fades out where the drawing is cut. */
export interface Wall {
  p: Point;
  n: Point;
  size: number;
  /** Not a free wall but the bond line of a clad. n: towards the part. */
  bond?: true;
}

/** A pair of sending and receiving probe on the part, with the rays of both. */
export interface Ears {
  tx: Emitter;
  rx: Emitter;
  wave: Wave;
  legs: number;
  pulse: Pulse;
  fansTx: Fan[];
  fansRx: Fan[];
}
export function earsOf(tx: Emitter, rx: Emitter | null, wave: Wave, legs: number, pulse: Pulse): Ears {
  const waves = Array.from({ length: legs }, () => wave);
  const fansTx = fansOf(tx, waves);
  return {
    tx,
    rx: rx ?? tx,
    wave,
    legs,
    pulse,
    fansTx,
    fansRx: rx && rx.strips !== tx.strips ? fansOf(rx, waves) : fansTx,
  };
}

/** One shot: the delays of both sides. */
export interface Shot {
  tx: Firing;
  rx: Firing;
  /**
   * Dynamic depth focusing: receiving delays for a focus at each of these ways, metres. The clock is that of the
   * middle element, whose sound enters the part after `start`.
   */
  deep?: { ways: number[]; laws: Firing[]; middle: number; start: number; c: number };
}
/** The delays that count for sound from this place: those of the nearest focus. */
function deepLaw(
  { ways, middle, start, c }: NonNullable<Shot['deep']>,
  arrivals: readonly Arrival[],
): number {
  const beside = (a: Arrival) => Math.abs(a.strip.element - middle);
  const mid = arrivals.reduce((m, a) => (beside(a) < beside(m) ? a : m));
  const way = Math.max(1e-6, (mid.time - start) * c);
  const away = ways.map((w) => Math.abs(Math.log(w / way)));
  return away.indexOf(Math.min(...away));
}

/** Spread across the drawing from a round element, against that in the middle plane. */
function roundAcross(e: Emitter, Q: number, f: number, y: number): Complex {
  let sum: Complex = [0, 0];
  const middle = e.strips[Math.floor(e.strips.length / 2)] as Emitter['strips'][number];
  const m = (e.strips.length - 1) / 2;
  // Both halves of the circle are the same.
  for (let i = 0; i <= m; i++) {
    const s = e.strips[i] as Emitter['strips'][number];
    const x = (i - m) * s.width;
    const v = spreadAcross(Q, f, s.half, y, speedAt(e));
    const w = times(turn((Math.PI * f * x * x) / Q), ((i === m ? 1 : 2) * s.width) / middle.width);
    sum = [sum[0] + v[0] * w[0] - v[1] * w[1], sum[1] + v[0] * w[1] + v[1] * w[0]];
  }
  return sum;
}

export type Memo = Map<string, Complex[]>;

/**
 * Sum along the part, across the drawing: both beams times each other, over the length of the reflector. `shift`: the
 * probe stands this far beside the middle of the flaw. Kept, because every place at the same range needs the same.
 */
export function alongPart(
  { tx, rx }: Ears,
  Q: number,
  frequencies: Float64Array,
  half: number,
  y: number,
  memo: Memo,
): Complex[] {
  // Two per cent in range is far less than the sum can notice.
  const step = Math.round(Math.log(Q) / 0.02);
  const key = `${step} ${frequencies.length} ${half} ${y}`;
  const known = memo.get(key);
  if (known) return known;
  const q = Math.exp(step * 0.02);
  const size = Math.max(...tx.strips.map((s) => s.half));
  const all = Array.from(frequencies, (f) => {
    // Beyond a few side lobes, or twelve turns of the phase, the rest adds up to nothing. It fades out there.
    const reach = Math.abs(tx.side) + size + Math.min((3.5 * q) / (f * 2 * size), Math.sqrt((12 * q) / f));
    const fade = (v: number) => {
      const t = (Math.abs(v) / reach - 0.6) / 0.4;
      return t <= 0 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * t);
    };
    const at = (v: number): Complex => {
      const one = tx.round ? roundAcross(tx, q, f, v) : acrossAt(tx, size, q, f, v);
      if (rx === tx) return mul(one, one);
      return mul(one, tx.round ? roundAcross(rx, q, f, v) : acrossAt(rx, size, q, f, v));
    };
    let sum: Complex = [0, 0];
    if (half === 0) sum = at(y);
    else {
      // A reflector that reaches as far on both sides: one side, twice.
      const even = y === 0 && tx.side === 0;
      const [from, to] = [even ? 0 : Math.max(-reach, y - half), Math.min(reach, y + half)];
      if (to > from) {
        const n = Math.min(600, Math.max(12, Math.ceil(((to - from) * 6 * f * reach) / q)));
        const d = (to - from) / n;
        for (let i = 0; i < n; i++) {
          const place = from + (i + 0.5) * d;
          const v = times(at(place), (even ? 2 : 1) * d * fade(place));
          sum = [sum[0] + v[0], sum[1] + v[1]];
        }
      }
    }
    if (tx.round) {
      // The strips already hold the middle plane. In the near field that is zero in places; a floor keeps it usable.
      const m = at(0);
      const area = tx.strips.reduce((a, s) => a + 2 * s.half, 0) * Math.sqrt(speedAt(tx) / q);
      const d = m[0] * m[0] + m[1] * m[1] + (0.02 * Math.min(area, 2 * size) ** 2) ** 2;
      sum = [(sum[0] * m[0] + sum[1] * m[1]) / d, (sum[1] * m[0] - sum[0] * m[1]) / d];
    }
    return sum;
  });
  memo.set(key, all);
  return all;
}

/**
 * The same sum for a round probe in and around its near field. The sound in the middle plane passes through zero there,
 * so it says nothing about the sound beside it, and every length of strip is summed with every other one:
 * the sum over y of F_i(y) F_j(y), for each frequency.
 */
function roundPairs({ tx, rx }: Ears, f: Float64Array, Q: number, half: number, y: number, memo: Memo) {
  const step = Math.round(Math.log(Q) / 0.02);
  const key = `pairs ${step} ${f.length} ${half} ${y}`;
  const known = memo.get(key);
  if (known) return known;
  const q = Math.exp(step * 0.02);
  const [a, b] = [lengthsOf(tx.strips).halves, lengthsOf(rx.strips).halves];
  const size = Math.max(...a);
  const sums: Complex[] = [];
  for (const hz of f) {
    const reach = size + Math.min((3.5 * q) / (hz * 2 * size), Math.sqrt((12 * q) / hz));
    const even = y === 0;
    const from = half === 0 ? y : even ? 0 : Math.max(-reach, y - half);
    const to = half === 0 ? y : Math.min(reach, y + half);
    const n = half === 0 ? 1 : Math.min(200, Math.max(12, Math.ceil(((to - from) * 6 * hz * reach) / q)));
    const d = half === 0 ? 1 : (Math.max(0, to - from) / n) * (even ? 2 : 1);
    const table = new Float64Array(2 * a.length * b.length);
    for (let k = 0; k < n; k++) {
      const at = from + ((k + 0.5) / n) * (to - from);
      const t = (Math.abs(at) / reach - 0.6) / 0.4;
      const fade = t <= 0 || half === 0 ? d : t >= 1 ? 0 : d * (0.5 + 0.5 * Math.cos(Math.PI * t));
      const A = a.map((h) => spreadAcross(q, hz, h, at, speedAt(tx)));
      const B = rx === tx ? A : b.map((h) => spreadAcross(q, hz, h, at, speedAt(rx)));
      let o = 0;
      for (const u of A)
        for (const v of B) {
          table[o] = (table[o] as number) + (u[0] * v[0] - u[1] * v[1]) * fade;
          table[o + 1] = (table[o + 1] as number) + (u[0] * v[1] + u[1] * v[0]) * fade;
          o += 2;
        }
    }
    for (let o = 0; o < table.length; o += 2) sums.push([table[o] as number, table[o + 1] as number]);
  }
  memo.set(key, sums);
  return sums;
}

/** Both beams at one place, times each other and summed along the part. */
function roundNear(a: At, b: At, pairs: Complex[], n: number): Complex[] {
  const [A, B] = [a.parts, b.parts] as [NonNullable<At['parts']>, NonNullable<At['parts']>];
  const [rowsA, rowsB] = [A.re.length / n, B.re.length / n];
  return Array.from({ length: n }, (_, k): Complex => {
    let [x, y] = [0, 0];
    let o = k * rowsA * rowsB;
    for (let i = 0; i < rowsA; i++) {
      let [u, v] = [0, 0];
      for (let j = 0; j < rowsB; j++, o++) {
        const [p, q] = pairs[o] as Complex;
        const [r, s] = [B.re[j * n + k] as number, B.im[j * n + k] as number];
        u += p * r - q * s;
        v += p * s + q * r;
      }
      const [r, s] = [A.re[i * n + k] as number, A.im[i * n + k] as number];
      x += u * r - v * s;
      y += u * s + v * r;
    }
    return [x, y];
  });
}

/** Arrivals at one place: for each leg of the sender and of the receiver. */
interface Heard {
  spot: Spot;
  tx: Arrival[][];
  rx: Arrival[][];
}
const hear = (ears: Ears, spot: Spot): Heard => {
  const all = (e: Emitter, fans: Fan[]) =>
    Array.from({ length: ears.legs }, (_, leg) => arriving(e, fans, leg, spot.p));
  const tx = all(ears.tx, ears.fansTx);
  return { spot, tx, rx: ears.fansRx === ears.fansTx ? tx : all(ears.rx, ears.fansRx) };
};

/** Puts one echo into a trace: its spectrum, around its arrival time. */
export function put(
  trace: Trace,
  f0: number,
  f: Float64Array,
  re: Float64Array,
  im: Float64Array,
  time: number,
) {
  const n = f.length;
  const df = (f[1] as number) - (f[0] as number);
  // One turn of the frequency step is as far as these frequencies can tell times apart.
  const reach = 0.5 / df;
  const { start, dt } = trace;
  const first = Math.max(0, Math.ceil((time - reach - start) / dt));
  const last = Math.min(trace.re.length - 1, Math.floor((time + reach - start) / dt));
  const carrier = turn(2 * Math.PI * f0 * time);
  for (let i = first; i <= last; i++) {
    const t = start + i * dt - time;
    const a = -2 * Math.PI * ((f[0] as number) - f0) * t;
    let [c, s] = [Math.cos(a), Math.sin(a)];
    const [cd, sd] = [Math.cos(-2 * Math.PI * df * t), Math.sin(-2 * Math.PI * df * t)];
    let [x, y] = [0, 0];
    for (let k = 0; k < n; k++) {
      const [r, m] = [re[k] as number, im[k] as number];
      x += r * c - m * s;
      y += r * s + m * c;
      [c, s] = [c * cd - s * sd, s * cd + c * sd];
    }
    // Fades to nothing at both ends, so that an echo never starts with a step.
    const edge = Math.min(1, (reach - Math.abs(t)) / (0.25 * reach));
    trace.re[i] = (trace.re[i] as number) + (x * carrier[0] - y * carrier[1]) * edge;
    trace.im[i] = (trace.im[i] as number) + (x * carrier[1] + y * carrier[0]) * edge;
  }
}

/** Which pairs of legs count: sender on leg i, receiver on leg j. */
type Pairs = (i: number, j: number) => boolean;
/** A flaw in the metal throws back whatever way the sound came. */
export const anyPair: Pairs = () => true;
/**
 * Walls of the part: an echo of several walls is counted at one of them only, the middle one, or the one after the
 * middle. The sum over all walls then holds both directions of travel.
 */
export const wallPair: Pairs = (i, j) => i === j || i === j + 1;
/** The bond line throws back only what comes from the same side: on the same leg. */
const sameLeg: Pairs = (i, j) => i === j;

/** An echo is counted with the density of the part. In the clad its own density takes that place. */
const weighed = (s: Spot, { part }: Scene, { rho }: { rho: number }): Spot =>
  rho === part.rho ? s : { ...s, back: (a, b, f) => s.back(a, b, f).map((v) => times(v, rho / part.rho)) };
const metalOn = (scene: Scene, p: Point) => (scene.clad && inClad(scene.metal, p) ? scene.clad : scene.part);

/** A flaw through the bond line, as one piece in each metal. */
function inEach(r: Reflector, { metal, clad }: Scene): Reflector[] {
  if (!clad || (r.kind !== 'face' && r.kind !== 'side')) return [r];
  const deep = inClad(metal, r.a);
  if (deep === inClad(metal, r.b)) return [r];
  let [lo, hi] = [0, 1];
  const at = (t: number): Point => [r.a[0] + t * (r.b[0] - r.a[0]), r.a[1] + t * (r.b[1] - r.a[1])];
  for (let i = 0; i < 40; i++) {
    const t = (lo + hi) / 2;
    if (inClad(metal, at(t)) === deep) lo = t;
    else hi = t;
  }
  const p = at(lo);
  return r.kind === 'face'
    ? [
        { ...r, b: p, tipB: false },
        { ...r, a: p, tipA: false },
      ]
    : [
        { ...r, b: p },
        { ...r, a: p },
      ];
}

/** A piece of the bond line, struck from above or from below. */
function bondSpot(scene: Scene, wave: Wave, { p, n, size }: Wall): Spot {
  return {
    p,
    half: Infinity,
    y: 0,
    back(a, b, f) {
      const { part } = scene;
      const clad = scene.clad ?? part;
      const [from, beyond] = a.dx * n[0] + a.dz * n[1] < 0 ? [part, clad] : [clad, part];
      const k = mul(bondEcho(from, beyond, wave, dirOf(a), dirOf(b), n), [
        0,
        ((size / 2) * from.rho) / part.rho,
      ]);
      const along = (v: Way) => (v.dz * n[0] - v.dx * n[1]) / speed(from, wave);
      const turns = (along(a) + along(b)) * Math.PI * size;
      return Array.from(f, (hz) => times(k, Math.abs(turns * hz) < 1e-6 ? hz : Math.sin(turns * hz) / turns));
    },
  };
}

function addEchoes(
  ears: Ears,
  shots: readonly Shot[],
  traces: readonly Trace[],
  heard: readonly Heard[],
  pairs: Pairs,
  memo: Memo,
) {
  const { f, share } = bandOf(ears.pulse, bandsFor(ears.pulse, lateOf(heard.map((h) => h.spot)), 28));
  const n = f.length;
  const { f0 } = ears.pulse;
  const df = (f[1] as number) - (f[0] as number);
  // Echoes that come within three periods share one spectrum. That is far inside the reach of put().
  const slot = 3 / f0;
  shots.forEach((shot, b) => {
    const slots = new Map<number, { re: Float64Array; im: Float64Array }>();
    const trace = traces[b] as Trace;
    const one = ears.rx === ears.tx && shot.tx === shot.rx;
    for (const { spot, tx, rx } of heard) {
      const A = tx.map((a) => (a.length ? fieldAt(ears.tx, a, shot.tx, f) : null));
      const B = one ? A : rx.map((a) => (a.length ? fieldAt(ears.rx, a, shot.rx, f) : null));
      const fields = new Map<number, ReturnType<typeof fieldAt>>();
      const { deep } = shot;
      A.forEach((a, i) =>
        B.forEach((fixed, j) => {
          if (!a || !fixed || !pairs(i, j)) return;
          let c = fixed;
          if (deep) {
            // The sound that comes back on leg j comes to the same elements for every leg i.
            let field = fields.get(j);
            if (!field) {
              const back = rx[j] as Arrival[];
              fields.set(j, (field = fieldAt(ears.rx, back, deep.laws[deepLaw(deep, back)] as Firing, f)));
            }
            c = field ?? fixed;
          }
          const Q = 2 / (1 / a.across + 1 / c.across);
          const back = spot.back(a, c, f);
          const size = ears.tx.strips.reduce((m, s) => Math.max(m, s.half), 0);
          // Up to three near fields away. Further out the quick way is right within 0.2 dB.
          const near = ears.tx.round && Q < 3 * size * size * f0;
          const along = near
            ? roundNear(a, c, roundPairs(ears, f, Q, spot.half, spot.y, memo), n)
            : alongPart(ears, Q, f, spot.half, spot.y, memo);
          const time = a.time + c.time;
          const at = Math.round(time / slot);
          let sum = slots.get(at);
          if (!sum) slots.set(at, (sum = { re: new Float64Array(n), im: new Float64Array(n) }));
          const late = time - at * slot;
          let turned = turn(2 * Math.PI * (f[0] as number) * late);
          const next = turn(2 * Math.PI * df * late);
          for (let k = 0; k < n; k++) {
            const v = f[k] as number;
            const [ar, ai, cr, ci] = [a.re[k], a.im[k], c.re[k], c.im[k]] as [number, number, number, number];
            const u: Complex = near ? [1, 0] : [ar * cr - ai * ci, ar * ci + ai * cr];
            const all = mul(mul(u, back[k] as Complex), along[k] as Complex);
            // Two apertures and the radiation resistance leave one factor of frequency (PHYSICS.md 7).
            const g = ((share[k] as number) * v) / f0;
            sum.re[k] = (sum.re[k] as number) + (all[0] * turned[0] - all[1] * turned[1]) * g;
            sum.im[k] = (sum.im[k] as number) + (all[0] * turned[1] + all[1] * turned[0]) * g;
            turned = mul(turned, next);
          }
        }),
      );
    }
    for (const [at, { re, im }] of slots) put(trace, f0, f, re, im, at * slot);
  });
}

/** How loud a small target at one place would be, there and back: a few frequencies, only to find the highest place. */
export function loudAt(ears: Ears, shot: Shot, p: Point): number {
  const { f, share } = bandOf(ears.pulse, 7);
  const there = arriving(ears.tx, ears.fansTx, 0, p);
  const back = ears.fansRx === ears.fansTx ? there : arriving(ears.rx, ears.fansRx, 0, p);
  if (!there.length || !back.length) return 0;
  const law = shot.deep ? (shot.deep.laws[deepLaw(shot.deep, back)] as Firing) : shot.rx;
  const a = fieldAt(ears.tx, there, shot.tx, f);
  const b = back === there && law === shot.tx ? a : fieldAt(ears.rx, back, law, f);
  if (!a || !b) return 0;
  const size = ({ re, im }: At, k: number) => Math.hypot(re[k] as number, im[k] as number);
  return share.reduce((sum, s, k) => sum + s * (f[k] as number) * size(a, k) * size(b, k), 0);
}

/** Echoes of one flaw, one trace for each shot. The probe stands at the middle of the flaw along the part. */
export function flawEchoes(
  ears: Ears,
  shots: readonly Shot[],
  traces: readonly Trace[],
  reflectors: readonly Reflector[],
  /** Half the length of the flaw along the part. */
  half: number,
  memo: Memo,
) {
  const { scene } = ears.tx;
  const heard = reflectors
    .flatMap((r) => inEach(r, scene))
    .flatMap((r) => {
      const at: Point = 'at' in r ? r.at : [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2];
      const solid = metalOn(scene, at);
      return spotsOf(r, solid, [ears.wave, ears.wave], ears.pulse.f0, half).map((s) =>
        weighed(s, scene, solid),
      );
    })
    .map((s) => hear(ears, s));
  addEchoes(ears, shots, traces, heard, anyPair, memo);
}

/** Echoes of the walls of the part. Places that a beam hardly reaches are left out for that beam. */
export function wallEchoes(
  ears: Ears,
  shots: readonly Shot[],
  traces: readonly Trace[],
  walls: readonly Wall[],
  memo: Memo,
) {
  const { scene } = ears.tx;
  const heard = walls.map((w) => {
    if (w.bond) return hear(ears, bondSpot(scene, ears.wave, w));
    const solid = metalOn(scene, w.p);
    const spot = faceSpot(solid, [ears.wave, ears.wave], w.p, w.n, w.size, Infinity);
    return hear(ears, weighed(spot, scene, solid));
  });
  const middle = Float64Array.of(ears.pulse.f0);
  shots.forEach((shot, b) => {
    const strength = heard.map(({ tx, rx }) => {
      const top = (e: Emitter, sides: Arrival[][], firing: Firing) =>
        Math.max(
          ...sides.map((a) => {
            const v = a.length ? fieldAt(e, a, firing, middle) : null;
            return v ? Math.hypot(v.re[0] as number, v.im[0] as number) / Math.sqrt(v.across) : 0;
          }),
        );
      const a = top(ears.tx, tx, shot.tx);
      return rx === tx ? a * a : a * top(ears.rx, rx, shot.rx);
    });
    // Told against the free walls alone: the bond line must not change which of them count.
    const least = 1e-3 * Math.max(...strength.filter((_, i) => !walls[i]?.bond));
    const loud = (bond: boolean) =>
      heard.filter((_, i) => (strength[i] as number) > least && !!walls[i]?.bond === bond);
    addEchoes(ears, [shot], [traces[b] as Trace], loud(false), wallPair, memo);
    const bond = loud(true);
    if (bond.length) addEchoes(ears, [shot], [traces[b] as Trace], bond, sameLeg, memo);
  });
}
/** Height of the envelope at each sample. */
export const envelope = ({ re, im }: Trace): Float64Array => re.map((v, i) => Math.hypot(v, im[i] as number));
/** The wave itself at each sample time. */
export const wiggle = ({ re, im, start, dt }: Trace, f0: number): Float64Array =>
  re.map((v, i) => {
    const a = 2 * Math.PI * f0 * (start + i * dt);
    return v * Math.cos(a) + (im[i] as number) * Math.sin(a);
  });

/** A piece of a flat plane square to the beam: its middle, size and half its length along the part. */
export interface Patch {
  p: Point;
  size: number;
  half: number;
  y: number;
}
/**
 * Sound that goes through a plane between two probes that face each other. By reciprocity what arrives is a sum over
 * any plane between them, the same sum as for a mirror there and a receiver on the near side. So each piece of a flaw
 * takes away what it covers of it (Kirchhoff shadow, the rule of Babinet). n: square to the plane.
 */
export function throughEchoes(
  ears: Ears,
  shots: readonly Shot[],
  traces: readonly Trace[],
  patches: readonly Patch[],
  n: Point,
  memo: Memo,
) {
  const solid = ears.tx.scene.part;
  const heard = patches.map(({ p, size, half, y }) => {
    const mirror = faceSpot(solid, [ears.wave, ears.wave], p, n, size, half);
    return hear(ears, {
      p,
      half,
      y,
      back(a, b, f) {
        const s = 2 * (b.dx * n[0] + b.dz * n[1]);
        return mirror.back(a, { dx: b.dx - s * n[0], dz: b.dz - s * n[1] }, f);
      },
    });
  });
  addEchoes(ears, shots, traces, heard, anyPair, memo);
}
