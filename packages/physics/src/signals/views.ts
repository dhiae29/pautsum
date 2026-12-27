import { isPair, seeded, type Drop, type Group, type Project } from '@ultrasim/core';
import type { Beam, GroupPlan } from '../beams/beams.ts';
import { piecesOf, pointOn } from '../trace.ts';
import { placesOf, type GroupSignals } from './signals.ts';

/**
 * What an instrument does with the echoes: gain, TCG, noise and gates. All heights are in per cent of the screen. The
 * reference hole stands at 80 % with gain 0.
 */
export const REFERENCE = 80;
/** TCG never adds more than this, dB. Behind it there is only noise. */
const MOST_TCG = 40;

export interface Screen {
  signals: GroupSignals;
  /** Height on the screen for a height of 1 in the signals. */
  scale: number;
  /** For each sample of each beam: scale with gain and TCG. */
  gain: Float32Array;
  /** Noise before gain, pairs re, im, long enough to start at many places. */
  noise: Float32Array;
  /** Height of the noise for each sample of each beam. */
  grain: Float32Array;
  /** What is left of the sound at each place of the scan, there and back. */
  contact: Float32Array;
  /** The mean of all places, taken off every signal: what is the same everywhere goes. Up to the back wall. */
  mean?: Signal;
}

const NOISE_LENGTH = 16384;
let noiseTable: Float32Array | null = null;
/**
 * Noise with the width of a pulse and a mean square of 1: many small echoes with random place and height add up to a
 * bell-shaped spread of values (speckle). Always the same numbers.
 */
function noiseOf(): Float32Array {
  if (noiseTable) return noiseTable;
  const random = seeded(5);
  const raw = Float32Array.from({ length: 2 * NOISE_LENGTH }, () => {
    const u = Math.max(1e-9, random());
    return Math.sqrt(-Math.log(u)) * Math.cos(2 * Math.PI * random());
  });
  const out = new Float32Array(raw.length);
  // Five samples wide: about the length of a pulse with 4 samples in a period.
  const shape = [0.2, 0.7, 1, 0.7, 0.2];
  const power = Math.sqrt(shape.reduce((s, v) => s + v * v, 0));
  for (let i = 0; i < raw.length; i++)
    shape.forEach((v, k) => {
      out[i] = (out[i] as number) + (v / power) * (raw[(i + 2 * k) % raw.length] as number);
    });
  return (noiseTable = out);
}

export function screenOf(project: Project, group: Group, signals: GroupSignals): Screen {
  const { hole, reference, samples, beams, dt, c } = signals;
  const scale = REFERENCE / reference;
  const { correction, transfer, surfaceLoss, path } = project.signal;
  // The part is weaker than the block, and the transfer correction makes up for it.
  const db = 10 ** ((group.gain + transfer - surfaceLoss) / 20);
  const most = 10 ** (MOST_TCG / 20);
  const tcg = correction === 'tcg';
  // ACG: each beam gets one gain, which brings the reference hole at the reference path to the same height.
  const there = Math.min(samples - 1, Math.max(0, Math.round((2 * path) / c / dt)));
  const ofBeam = (b: number) =>
    correction === 'acg'
      ? Math.min(most, reference / Math.max(hole[b * samples + there] as number, reference / most))
      : 1;
  const gain = new Float32Array(hole.length);
  const grain = new Float32Array(hole.length);
  const level = 10 ** (-project.signal.noise / 20);
  const at = path;
  for (let b = 0; b < beams; b++) {
    const acg = ofBeam(b);
    for (let k = 0; k < samples; k++) {
      const i = b * samples + k;
      const h = hole[i] as number;
      gain[i] = scale * db * (tcg ? Math.min(most, reference / Math.max(h, reference / most)) : acg);
      // Echoes of a long hole fall by the square root of the path less than those of a grain, and the number of
      // grains in the pulse grows with the width of the beam, with the path.
      // The echo of a flat reflector falls by the whole path less, the one of a grain in the beam as before.
      const far = (k * dt * c) / 2 / at;
      grain[i] = level * h * (signals.disc ? far : Math.sqrt(far));
    }
  }
  const screen: Screen = { signals, scale, gain, noise: noiseOf(), grain, contact: contactOf(project) };
  if (group.kind === 'tofd' && group.lateral === 'removed') screen.mean = meanOf(screen, project, group);
  return screen;
}

/** What is left of the sound at each place, for the places where the contact is lost. */
export function contactOf(project: Project): Float32Array {
  const { lost, lostFrom, lostTo, length, step } = project.signal;
  return Float32Array.from({ length: placesOf(project) }, (_, k) => {
    const y = -length / 2 + k * step;
    return lost > 0 && y >= lostFrom - 1e-9 && y <= lostTo + 1e-9 ? 10 ** (-lost / 20) : 1;
  });
}

/** Mean signal of the whole scan. It ends two waves before the back wall, which stays as it is. */
function meanOf(screen: Screen, project: Project, group: Group): Signal {
  const { samples, dt, c, f0 } = screen.signals;
  const places = placesOf(project);
  const [re, im] = [new Float32Array(samples), new Float32Array(samples)];
  const wall = 'thickness' in project.part ? project.part.thickness : Infinity;
  const end = Math.min(samples, ((2 * Math.hypot(group.pcs / 2, wall)) / c - 2 / f0) / dt);
  for (let p = 0; p < places; p++) {
    const s = signalAt(screen, 0, p);
    for (let k = 0; k < end; k++) {
      re[k] = (re[k] as number) + (s.re[k] as number) / places;
      im[k] = (im[k] as number) + (s.im[k] as number) / places;
    }
  }
  return { re, im };
}

/** One signal on the screen, carrier taken out, at one place of the scan. null as the place: all flaws in the middle. */
export function signalAt(
  { signals, gain, noise, grain, contact, mean }: Screen,
  beam: number,
  place: number,
) {
  const { samples, walls, flaws } = signals;
  const from = beam * samples;
  const re = new Float32Array(samples);
  const im = new Float32Array(samples);
  re.set(walls.re.subarray(from, from + samples));
  im.set(walls.im.subarray(from, from + samples));
  for (const { sheet: still, along, each } of flaws) {
    const sheet = each?.[place] ?? still;
    const [u, v] = [along[2 * place] as number, along[2 * place + 1] as number];
    if (Math.abs(u) + Math.abs(v) < 1e-5) continue;
    for (let k = 0; k < samples; k++) {
      const [x, y] = [sheet.re[from + k] as number, sheet.im[from + k] as number];
      re[k] = (re[k] as number) + x * u - y * v;
      im[k] = (im[k] as number) + x * v + y * u;
    }
  }
  // Two neighbour beams see nearly the same grains, two neighbour places too.
  const start = (b: number, p: number) =>
    (((b * 977 + p * 3571) % NOISE_LENGTH) + NOISE_LENGTH) % NOISE_LENGTH;
  const starts = [
    start(beam, place),
    start(beam + 1, place),
    start(beam, place + 1),
    start(beam + 1, place + 1),
  ];
  for (const s of starts)
    for (let k = 0; k < samples; k++) {
      const g = (grain[from + k] as number) / 2;
      const i = 2 * ((s + k) % NOISE_LENGTH);
      re[k] = (re[k] as number) + g * (noise[i] as number);
      im[k] = (im[k] as number) + g * (noise[i + 1] as number);
    }
  for (let k = 0; k < samples; k++) {
    const a = (gain[from + k] as number) * (contact[place] ?? 1);
    re[k] = (re[k] as number) * a;
    im[k] = (im[k] as number) * a;
    if (!mean) continue;
    re[k] = (re[k] as number) - (mean.re[k] as number);
    im[k] = (im[k] as number) - (mean.im[k] as number);
  }
  return { re, im };
}

export interface Signal {
  re: Float32Array;
  im: Float32Array;
}
export function heights({ re, im }: Signal): Float32Array {
  const out = new Float32Array(re.length);
  // Math.hypot is many times slower, and these numbers are never near its limits.
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt((re[i] as number) ** 2 + (im[i] as number) ** 2);
  return out;
}
/** The wave itself at a time, from the two parts without carrier. Between two samples it is a straight line. */
export function waveAt({ re, im }: Signal, f0: number, dt: number, time: number): number {
  const at = time / dt;
  const i = Math.floor(at);
  if (i < 0 || i + 1 >= re.length) return 0;
  const u = at - i;
  const x = (re[i] as number) * (1 - u) + (re[i + 1] as number) * u;
  const y = (im[i] as number) * (1 - u) + (im[i + 1] as number) * u;
  const a = 2 * Math.PI * f0 * time;
  return x * Math.cos(a) + y * Math.sin(a);
}

export type GateName = 'I' | 'A' | 'B';
export interface Gate {
  name: GateName;
  /** Along the sound path, metres. */
  from: number;
  to: number;
  level: number;
}
export interface Reading {
  gate: GateName;
  /** Highest point in the gate, per cent of the screen. */
  height: number;
  /** Is it over the gate? */
  over: boolean;
  path: number;
}

const gateOf = (g: Group, name: GateName): Gate => ({
  name,
  from: g[`gate${name}From`],
  to: g[`gate${name}To`],
  level: g[`gate${name}Level`],
});

/**
 * The gates of one signal. A beam of a zonal scan has one gate, round its own zone. When gate I is on and finds an
 * echo, A and B count from where that echo first reaches the level of gate I. Without an echo in I they stay where they are, counted from the surface.
 */
export function gatesOf(
  given: Group,
  beam: Pick<Beam, 'zone'> | undefined,
  height: ArrayLike<number>,
  dt: number,
  c: number,
): Gate[] {
  const zone = beam?.zone;
  const group = zone
    ? {
        ...given,
        gateAFrom: Math.max(0, zone.path - given.zoneGate),
        gateATo: zone.path + given.zoneGate,
        gateBTo: 0,
        gateITo: 0,
      }
    : given;
  const [i, a, b] = [gateOf(group, 'I'), gateOf(group, 'A'), gateOf(group, 'B')];
  const on = (g: Gate) => g.to > g.from;
  let shift = 0;
  if (on(i)) {
    for (let k = Math.ceil((2 * i.from) / c / dt); k < height.length && (k * dt * c) / 2 <= i.to; k++)
      if ((height[k] as number) >= i.level) {
        shift = (k * dt * c) / 2;
        break;
      }
  }
  return [i, ...[a, b].map((g) => ({ ...g, from: g.from + shift, to: g.to + shift }))].filter(on);
}

/** Highest point inside a gate. Between samples it follows a parabola through three of them. */
export function readGate(gate: Gate, height: ArrayLike<number>, dt: number, c: number): Reading | null {
  const first = Math.max(0, Math.ceil((2 * gate.from) / c / dt));
  const last = Math.min(height.length - 1, Math.floor((2 * gate.to) / c / dt));
  let at = -1;
  for (let k = first; k <= last; k++) if (at < 0 || (height[k] as number) > (height[at] as number)) at = k;
  if (at < 0) return null;
  let top = height[at] as number;
  let k = at;
  if (at > first && at < last) {
    const [l, r] = [height[at - 1] as number, height[at + 1] as number];
    const bend = l - 2 * top + r;
    if (bend < 0) {
      const move = (l - r) / (2 * bend);
      k += move;
      top -= ((l - r) * move) / 4;
    }
  }
  return { gate: gate.name, height: top, over: top >= gate.level, path: (k * dt * c) / 2 };
}

/** Where a beam is after this sound path: the place, its leg, and its depth below the scan surface. */
export function placeOn(beam: Beam, path: number): { x: number; z: number; leg: number } | null {
  let left = path;
  for (const [i, leg] of beam.legs.entries()) {
    const l = piecesOf(leg).reduce((sum, { a, b }) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    if (left <= l || i === beam.legs.length - 1) {
      if (left > l * 1.02 + 1e-3) return null;
      const [x, z] = pointOn(leg, left / l);
      return { x, z, leg: i };
    }
    left -= l;
  }
  return null;
}

/** Highest points of a whole scan, for each place along the weld, place after place. */
export interface Scans {
  /** C-scan: in gate A, for each beam. */
  top: Float32Array;
  /** Strip chart: way of that echo against the zone of the beam, metres. NaN: under the gate. null: no zones. */
  shift: Float32Array | null;
  /** D-scan: at each depth, over all beams. */
  side: Float32Array;
  depths: { from: number; to: number; rows: number };
  /** Wall map: depth of the first echo in gate A, for each beam. NaN: no echo. null: no straight beams. */
  wall: Float32Array | null;
  /** End view: each beam at each sample, the highest of all places. */
  end: Float32Array;
}

/**
 * C-scan and D-scan together, because working out the signals takes nearly all of the time. In the D-scan the height
 * between two neighbour beams follows a straight line, or there would be stripes where no beam passes.
 */
export function scansOf(screen: Screen, group: Group, plan: GroupPlan, places: number, rows: number): Scans {
  const { beams, samples, dt, c } = screen.signals;
  const ends = plan.beams.flatMap((b) => b.legs.flatMap((l) => [l.a[1], l.b[1]]));
  const [from, to] = [Math.min(...ends), Math.max(...ends)];
  const row = new Float32Array(beams * samples).fill(NaN);
  const leg = new Uint8Array(beams * samples);
  for (let b = 0; b < beams; b++)
    for (let k = 0; k < samples; k++) {
      const at = placeOn(plan.beams[b] as Beam, (k * dt * c) / 2);
      if (!at) continue;
      row[b * samples + k] = ((at.z - from) / (to - from)) * rows;
      leg[b * samples + k] = at.leg;
    }
  const top = new Float32Array(places * beams);
  const shift = plan.beams[0]?.zone ? new Float32Array(places * beams).fill(NaN) : null;
  const wall = mapsWall(group, plan) ? new Float32Array(places * beams).fill(NaN) : null;
  const side = new Float32Array(places * rows);
  const end = new Float32Array(beams * samples);
  for (let p = 0; p < places; p++) {
    const put = (r: number, h: number) => {
      if (r >= 0 && r < rows && h > (side[p * rows + r] as number)) side[p * rows + r] = h;
    };
    let last: Float32Array | null = null;
    for (let b = 0; b < beams; b++) {
      const now = heights(signalAt(screen, b, p));
      const gate = gatesOf(group, plan.beams[b], now, dt, c).find((g) => g.name === 'A');
      const read = gate && readGate(gate, now, dt, c);
      top[p * beams + b] = read?.height ?? 0;
      const beam = plan.beams[b] as Beam;
      if (shift && beam.zone && read?.over) shift[p * beams + b] = read.path - beam.zone.path;
      const first = wall && gate ? firstInGate(gate, now, dt, c) : null;
      const at = first && placeOn(beam, first.path);
      if (wall && at) wall[p * beams + b] = Math.abs(at.z - beam.entry[1]);
      for (let k = 0; k < samples; k++) {
        const i = b * samples + k;
        const [r, h] = [row[i] as number, now[k] as number];
        if (h > (end[i] as number)) end[i] = h;
        put(Math.floor(r), h);
        if (!last || leg[i] !== leg[i - samples]) continue;
        const [r0, h0] = [row[i - samples] as number, last[k] as number];
        const [low, high] = [Math.floor(Math.min(r, r0)) + 1, Math.floor(Math.max(r, r0))];
        for (let j = low; j < high; j++) put(j, h0 + ((j + 0.5 - r0) / (r - r0)) * (h - h0));
      }
      last = now;
    }
  }
  return { top, shift, side, wall, end, depths: { from, to, rows } };
}

/**
 * Length by the 6 dB drop: the probe moves along the weld, and the ends are where the highest echo has fallen to half,
 * or by the 12 dB drop, to a quarter. `line`: the height at each place. `top`: the place of the echo, else the highest. null: there is no echo over the least height, or it does not fall on both sides.
 */
export function halfDrop(
  line: ArrayLike<number>,
  step: number,
  least: number,
  drop: Drop = 6,
  top = highestOf(line),
) {
  const most = line[top] as number;
  if (!(most >= least)) return null;
  const half = most / (drop === 6 ? 2 : 4);
  // The last place on each side that is still over it. Waves on top of the flaw do not end it, but where the echo
  // falls to half of that again the flaw is over, and what comes after that is another one.
  const last = (way: 1 | -1) => {
    let end = top;
    for (let i = top; (line[i] as number) >= half / 2; i += way) if ((line[i] as number) >= half) end = i;
    return end;
  };
  const [a, b] = [last(-1), last(1)];
  if (a === 0 || b === line.length - 1) return null;
  const cross = (inside: number, outside: number) => {
    const [x, y] = [line[inside] as number, line[outside] as number];
    return inside + ((x - half) / (x - y)) * (outside - inside);
  };
  const middle = (line.length - 1) / 2;
  const [from, to] = [(cross(a, a - 1) - middle) * step, (cross(b, b + 1) - middle) * step];
  return { from, to, length: to - from, height: most, at: (top - middle) * step };
}

function highestOf(line: ArrayLike<number>): number {
  let top = 0;
  for (let i = 1; i < line.length; i++) if ((line[i] as number) > (line[top] as number)) top = i;
  return top;
}

/** Beams this steep still give the wall right down, degrees. */
const STRAIGHT = 5;
/** Do all beams of this group look straight down, so that an echo gives the wall under the probe? */
export const mapsWall = (group: Group, plan: GroupPlan) =>
  !isPair(group.kind) &&
  !['tandem', 'through', 'surface'].includes(group.kind) &&
  group.kind !== 'tfm' &&
  plan.beams.length > 0 &&
  plan.beams.every((b) => Math.abs(b.angle) <= STRAIGHT);

/** The first echo in a gate that reaches its level: its top, not where it begins, so its height does not move it. */
export function firstInGate(gate: Gate, height: ArrayLike<number>, dt: number, c: number): Reading | null {
  const last = Math.min(height.length - 1, Math.floor((2 * gate.to) / c / dt));
  let k = Math.max(0, Math.ceil((2 * gate.from) / c / dt));
  while (k <= last && !((height[k] as number) >= gate.level)) k++;
  if (k > last) return null;
  while (k < last && (height[k + 1] as number) > (height[k] as number)) k++;
  const path = (i: number) => ((i * dt * c) / 2) * (1 + 1e-9);
  return readGate({ ...gate, from: path(k - 1) * (1 - 2e-9), to: path(k + 1) }, height, dt, c);
}

export interface Wall {
  /** Smallest wall and where: beam and place. */
  least: { wall: number; beam: number; place: number } | null;
  /** Largest wall. */
  most: number;
  /** Share of the places with an echo that lie under the limit. */
  under: number;
  /** Share of all places without an echo. */
  silent: number;
}
export function wallNumbers(wall: Float32Array, beams: number, limit: number): Wall {
  let [least, most, under, heard]: [Wall['least'], number, number, number] = [null, 0, 0, 0];
  wall.forEach((v, i) => {
    if (Number.isNaN(v)) return;
    heard++;
    if (v < limit) under++;
    if (v > most) most = v;
    if (!least || v < least.wall) least = { wall: v, beam: i % beams, place: Math.floor(i / beams) };
  });
  return { least, most, under: heard ? under / heard : 0, silent: 1 - heard / (wall.length || 1) };
}
