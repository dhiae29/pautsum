import { CHOICES, metalAt, newFlaw, sectionOf, type Group, type Point, type Project } from '@ultrasim/core';
import {
  addFlaws,
  addWalls,
  arrayOf,
  emptyElements,
  type ElementArray,
  type ElementData,
  type Share,
} from './elements.ts';
import type { Lattice } from '../beams/fan.ts';
import type { Mute } from '../signals/probe.ts';
import { flatWaves, foundSurface, imageRows, plainSum, type Sum } from './imaging.ts';
import { elementsOf } from '../beams/beams.ts';
import { inSamples, metalMask, pixelsOf, viewOf, viewTimes, type Pixels, type View } from './tfm.ts';
import { gridLoss, middleOf, sensitivity, spotSize, waysAt, type Target, type Ways } from './tfmMaps.ts';

/** Everything a TFM picture of one group needs before the sum. Times in seconds. */
export interface TfmPlan {
  array: ElementArray;
  group: Group;
  pixels: Pixels;
  view: View;
  there: Float32Array;
  back: Float32Array;
  both: boolean;
  /** 1: the pixel is in the metal. */
  mask: Uint8Array;
  sum: Sum;
  /** Angle and height of the probe that the times count with, when it found them by itself. */
  found: { angle: number; height: number } | null;
  /** The element data must hold this time span, seconds. */
  window: readonly [number, number];
}

/** Time tables by what they depend on: the probe, part, frame and path. */
export type Known = Map<string, Float32Array>;

const withGroup = (project: Project, index: number, now: Partial<Group>): Project => ({
  ...project,
  groups: project.groups.map((g, i) => (i === index ? { ...g, ...now } : g)),
});

/** How the probe really stands, and how the instrument thinks it stands: as typed, or as it found by itself. */
function standsOf(project: Project, index: number) {
  const group = project.groups[index] as Group;
  const { wedge, probe, leanOff, heightOff, surface } = group;
  const same = { real: project, thought: project, found: null };
  if (!wedge || wedge.angle === null || wedge.height === null || !wedge.velocity) return same;
  if (!leanOff && !heightOff && surface === 'typed') return same;
  const now = { angle: wedge.angle + leanOff, height: Math.max(1e-4, wedge.height + heightOff) };
  const put = (at: { angle: number; height: number }) =>
    withGroup(project, index, { wedge: { ...wedge, ...at }, leanOff: 0, heightOff: 0 });
  const found =
    surface === 'found' && probe?.elements && probe.elements > 1 && probe.pitch
      ? foundSurface(now, {
          velocity: wedge.velocity,
          pitch: probe.pitch,
          elements: probe.elements,
          sampling: project.signal.sampling,
        })
      : null;
  return { real: put(now), thought: found ? put(found) : project, found };
}

/** The array that makes the element data: as the probe really stands, not as typed. */
export const realArray = (project: Project, index: number) => arrayOf(standsOf(project, index).real, index);

export function tfmPlan(project: Project, index: number, known: Known = new Map()): TfmPlan | Mute {
  const { real, thought, found } = standsOf(project, index);
  const array = arrayOf(real, index);
  if (typeof array === 'string') return array;
  const seen = thought === real ? array : arrayOf(thought, index);
  if (typeof seen === 'string') return seen;
  const group = project.groups[index] as Group;
  const pixels = pixelsOf(group);
  const view = viewOf(group.paths);
  // Times change with all but the gain and the paths, which are in the key of each table.
  const own1 = thought.groups[index] as Group;
  const key = JSON.stringify([
    project.part,
    project.weld,
    project.clad,
    project.material,
    { ...own1, gain: 0, paths: 0, method: 0, envelope: 0, angleFrom: 0, angleTo: 0, angleStep: 0 },
  ]);
  const own = new Map(
    [...known].filter(([k]) => k.startsWith(key)).map(([k, v]) => [k.slice(key.length), v]),
  );
  const { there, back, both } = viewTimes(seen.row, view, pixels, own);
  for (const [k, v] of own) known.set(key + k, v);
  const mask = metalMask(project, pixels);
  const sum: Sum = { ...plainSum, method: group.method, envelope: group.envelope === 'on' };
  const [start, end] = windowOf(there, back, pixels, mask, array);
  // Of a flat wave the elements fire one after the other, so the sum also reads what came before.
  let early = 0;
  if (group.method === 'pwi') {
    const c = (view.there[0] === 'L' ? project.material.cL : project.material.cT) as number;
    const { dt } = emptyElements(1, array.pulse.f0, 0, 1e-6);
    const at = elementsOf(own1).at.slice(group.first - 1, group.first - 1 + group.active);
    sum.waves = flatWaves(group, at, own1.wedge?.velocity ?? c, c, dt);
    early = dt * Math.max(0, ...sum.waves.map((d) => Math.max(...d)));
  }
  return {
    array,
    group,
    pixels,
    view,
    there,
    back,
    both,
    mask,
    sum,
    found,
    window: [Math.max(0, start - early), end],
  };
}

/** From the earliest to the latest way through the metal of the frame, with the length of the pulse on both sides. */
function windowOf(there: Float32Array, back: Float32Array, g: Pixels, mask: Uint8Array, array: ElementArray) {
  const n = array.row.count;
  const nodes = g.nodesX * g.nodesZ;
  let [first, last] = [Infinity, -Infinity];
  for (let z = 0; z < g.nodesZ; z++)
    for (let x = 0; x < g.nodesX; x++) {
      const [ix, iz] = [Math.min(g.width - 1, x * g.step), Math.min(g.height - 1, z * g.step)];
      if (!mask[iz * g.width + ix]) continue;
      const span = (t: Float32Array) => {
        let [lo, hi] = [Infinity, -Infinity];
        for (let e = 0; e < n; e++) {
          const v = t[e * nodes + z * g.nodesX + x] as number;
          if (Number.isNaN(v)) continue;
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
        return [lo, hi] as const;
      };
      const [a, b] = [span(there), span(back)];
      first = Math.min(first, a[0] + b[0]);
      last = Math.max(last, a[1] + b[1]);
    }
  const { f0, bandwidth } = array.pulse;
  // Four times the spread in time of the bell-shaped pulse, and one period.
  const pad = (4 * 2 * Math.sqrt(2 * Math.log(2))) / (2 * Math.PI * bandwidth * f0) + 1 / f0;
  return Number.isFinite(first) ? ([Math.max(0, first - pad), last + pad] as const) : ([0, 1e-6] as const);
}

/** What the element data depend on: not the frame, the pixel, the paths or the gain. */
export const dataKey = (project: Project, index: number) => {
  const { frameLeft, frameRight, frameTop, frameBottom, pixel, paths, gain, name, rectify, range, ...more } =
    project.groups[index] as Group;
  void [frameLeft, frameRight, frameTop, frameBottom, pixel, paths, gain, name, rectify, range];
  // Nor how they are added up.
  const { method, envelope, surface, angleFrom, angleTo, angleStep, ...rest } = more;
  void [method, envelope, surface, angleFrom, angleTo, angleStep];
  const { part, weld, clad, access, material, flaws, signal } = project;
  return JSON.stringify([part, weld, clad, access, material, flaws, signal, rest]);
};

/** Element data of walls and flaws, or of one share of them. */
export function elementData(
  project: Project,
  array: ElementArray,
  [start, end]: readonly [number, number],
  share: Share = [0, 1],
  progress: (share: number) => void = () => {},
): ElementData {
  const data = emptyElements(array.row.count, array.pulse.f0, start, end);
  addWalls(data, array, project, (s) => progress(0.8 * s), share);
  addFlaws(data, array, project, undefined, share);
  progress(1);
  return data;
}

/** A lattice over the frame, `most` metres apart or less. */
export function latticeIn(g: Pixels, most: number): Lattice {
  const [w, h] = [g.width * g.pixel, g.height * g.pixel];
  const [nx, nz] = [Math.max(2, Math.ceil(w / most) + 1), Math.max(2, Math.ceil(h / most) + 1)];
  return { x0: g.left, dx: w / (nx - 1), nx, z0: g.top, dz: h / (nz - 1), nz };
}

/**
 * The reference of the picture: the TFM peak of the reference hole alone, at the place in the frame where this path
 * set sees it best. 80 % of the screen is that peak (decision 72).
 */
export function referenceOf(
  given: Project,
  index: number,
  first: TfmPlan,
): { place: Point; top: number; floor: number } | null {
  // The reference is set with the probe as typed: an error of its stand comes after that.
  const { leanOff, heightOff } = first.group;
  const project = leanOff || heightOff ? withGroup(given, index, { leanOff: 0, heightOff: 0 }) : given;
  const plan = project === given ? first : tfmPlan(project, index);
  if (typeof plan === 'string') return null;
  const { array, view, pixels, group } = plan;
  const section = sectionOf(project);
  const diameter = project.signal.hole;
  const g = latticeIn(pixels, 2e-3);
  const map = sensitivity(
    array.row,
    view.there,
    view.back,
    g,
    section,
    { kind: 'hole', diameter },
    array.ears,
    array.pulse,
    array.memo,
  );
  const placeOf = (i: number): Point => [g.x0 + (i % g.nx) * g.dx, g.z0 + Math.floor(i / g.nx) * g.dz];
  // The whole hole must be in the metal, with 1 mm to spare: a hole cut by a wall is not the reference.
  const reach = diameter / 2 + 1e-3;
  const inside = (p: Point) =>
    Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4).every((a) =>
      metalAt(section, [p[0] + reach * Math.cos(a), p[1] + reach * Math.sin(a)]),
    );
  let best = -1;
  map.forEach((v, i) => (v > (map[best] ?? 0) && inside(placeOf(i)) ? (best = i) : 0));
  if (best < 0) return null;
  const place = placeOf(best);
  const hole = { ...newFlaw(project, 'hole', 'reference'), x: place[0], z: place[1], diameter };
  const alone = { ...project, flaws: [hole] };
  const room = diameter / 2 + 1.5e-3;
  const patch = {
    frameLeft: place[0] - room,
    frameRight: place[0] + room,
    frameTop: place[1] - room,
    frameBottom: place[1] + room,
    pixel: 0.1e-3,
  };
  const at = { ...alone, groups: alone.groups.map((gr, i) => (i === index ? { ...gr, ...patch } : gr)) };
  const small = tfmPlan(at, index);
  if (typeof small === 'string') return null;
  const data = emptyElements(array.row.count, array.pulse.f0, ...small.window);
  addFlaws(data, array, alone);
  const [a, b] = [inSamples(small.there, data), inSamples(small.back, data)];
  const topOf = (sum: Sum) =>
    imageRows(data, a, small.both ? a : b, small.both, small.pixels, sum).reduce(
      (m, v) => (v > m ? v : m),
      0,
    );
  if (group.method === 'pci') {
    // A picture of the phase counts from 0 to 1. What lies as far under one pair as the noise has no phase.
    const pair = topOf(plainSum) / array.row.count ** 2;
    return pair > 0 ? { place, top: PHASE, floor: pair * 10 ** (-project.signal.noise / 20) } : null;
  }
  const top = topOf(small.sum);
  return top > 0 ? { place, top, floor: 0 } : null;
}

/** PCI: 100 % of the screen is every pair in step. */
export const PHASE = 0.8;

/** Heights in per cent of the screen, NaN outside the metal. */
export function percentOf(image: Float32Array, plan: TfmPlan, top: number): Float32Array {
  const k = (80 / top) * 10 ** (plan.group.gain / 20);
  return image.map((v, i) => (plan.mask[i] ? v * k : NaN));
}

/** The maps of one TFM group: what the planner looks at before any flaw is placed. */
export interface TfmMaps {
  lattice: Lattice;
  /** How strong the target comes out, dB below the best place of this path set. NaN outside the metal. */
  sensitivity: Float32Array;
  /** Spot size at -6 dB across and in depth, metres. NaN: no sound. */
  width: Float32Array;
  height: Float32Array;
  /** Worst loss in dB for the pixel size of the group, and where. */
  grid: { loss: number; at: Point } | null;
  /** Every path set: the middle level in the weld (or the metal), dB below the best set. */
  sets: { name: string; level: number }[];
}

export function tfmMaps(
  project: Project,
  index: number,
  target: Target,
  progress: (share: number) => void = () => {},
): TfmMaps | Mute {
  const array = arrayOf(project, index);
  if (typeof array === 'string') return array;
  const group = project.groups[index] as Group;
  const pixels = pixelsOf(group);
  // The table of all sets needs less detail than the maps of the chosen one.
  const coarse = latticeIn(pixels, Math.max(2e-3, (group.frameRight - group.frameLeft) / 30));
  const g = latticeIn(pixels, Math.max(1e-3, (group.frameRight - group.frameLeft) / 60));
  const section = sectionOf(project);
  const known = new Map<string, Ways>();
  const mapOf = (name: string, on = g) => {
    const v = viewOf(name);
    return sensitivity(
      array.row,
      v.there,
      v.back,
      on,
      section,
      target,
      array.ears,
      array.pulse,
      array.memo,
      known,
    );
  };
  const names = CHOICES['group.paths'];
  const middles = names.map((name, i) => {
    progress((0.8 * i) / names.length);
    return middleOf(mapOf(name, coarse), coarse, section);
  });
  const best = Math.max(...middles);
  const sets = names.map((name, i) => ({ name, level: 20 * Math.log10((middles[i] as number) / best) }));
  const own = mapOf(group.paths);
  const top = own.reduce((m, v) => (v > m ? v : m), 0);
  const dB = own.map((v, i) => {
    const p: Point = [g.x0 + (i % g.nx) * g.dx, g.z0 + Math.floor(i / g.nx) * g.dz];
    return metalAt(section, p) ? 20 * Math.log10(v / top) : NaN;
  });
  // Spot sizes, and the grid check where the spot is smallest.
  const view = viewOf(group.paths);
  const width = new Float32Array(own.length).fill(NaN);
  const height = new Float32Array(own.length).fill(NaN);
  const sharp: { i: number; a: Ways; b: Ways; area: number }[] = [];
  for (let i = 0; i < own.length; i++) {
    if (!(own[i] as number) || (dB[i] as number) < -12) continue;
    const p: Point = [g.x0 + (i % g.nx) * g.dx, g.z0 + Math.floor(i / g.nx) * g.dz];
    const a =
      known.get(`${view.there.join('')} ${p[0]} ${p[1]}`) ?? waysAt(array.row, view.there, p, array.pulse.f0);
    const b =
      known.get(`${view.back.join('')} ${p[0]} ${p[1]}`) ?? waysAt(array.row, view.back, p, array.pulse.f0);
    const size = spotSize(a, b, array.pulse);
    if (!size) continue;
    [width[i], height[i]] = [size.width, size.height];
    sharp.push({ i, a, b, area: size.width * size.height });
  }
  progress(0.95);
  // The smallest spots lose the most between pixels.
  sharp.sort((x, y) => x.area - y.area);
  let grid: TfmMaps['grid'] = null;
  for (const { i, a, b } of sharp.slice(0, 5)) {
    const loss = gridLoss(a, b, array.pulse, group.pixel);
    if (!grid || loss > grid.loss)
      grid = { loss, at: [g.x0 + (i % g.nx) * g.dx, g.z0 + Math.floor(i / g.nx) * g.dz] };
  }
  return { lattice: g, sensitivity: dB, width, height, grid, sets };
}
