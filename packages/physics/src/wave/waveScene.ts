import { boxOf, flawShape, metalAt, sectionOf, type Point, type Project, type Section } from '@ultrasim/core';
import { planGroup } from '../beams/beams.ts';
import type { Pulse } from '../signals/echo.ts';
import type { Mute } from '../signals/probe.ts';
import { lookOf } from '../signals/signals.ts';
import { WAVE_DT, type Wave2D, type WaveGrid } from './wave.ts';
import type { Wave } from '../waves.ts';

/** How a full-wave run is set up. */
export interface WaveAsk {
  /** false: preview, 10 points per shear wavelength; true: exact, 15. */
  exact: boolean;
  /** false: no GPU, so a smaller area. */
  gpu: boolean;
  /** Which beam of the group; the middle one when left out. */
  beam?: number;
}

/** A project as a full-wave grid, with the probe as a load on the surface. Lengths in metres, times in seconds. */
export interface WaveScene {
  grid: WaveGrid;
  /** Size of one cell and length of one step. */
  h: number;
  dt: number;
  /** Middle of the top left cell in the drawing. */
  origin: Point;
  /** Cells under the probe: where, when they start, how hard. */
  load: { k: Int32Array; delay: Float32Array; weight: Float32Array };
  pulse: Pulse;
  steps: number;
  /** Steps between two pictures. */
  every: number;
  points: number;
  angle: number;
  wave: Wave;
  /** The area is smaller than the full one, for lack of a GPU. */
  small: boolean;
  /** Names of flaws smaller than two cells: the grid does not see them well. */
  tooSmall: string[];
}

/** Area width and depth: GPU preview, GPU exact (ARCHITECTURE.md, full wave), and the smaller ones without a GPU. */
const AREA = {
  gpu: { preview: [60e-3, 40e-3], exact: [100e-3, 50e-3] },
  cpu: { preview: [30e-3, 25e-3], exact: [50e-3, 30e-3] },
} as const;
/** Cells of absorbing edge on each side, and empty rows between it and the surface. */
const EDGE = 10;
const AIR = 4;
const PICTURES = 300;

export function waveScene(whole: Project, index: number, ask: WaveAsk): WaveScene | Mute {
  if (!whole.groups[index]) return 'noBeams';
  const [project, group] = lookOf(whole, index);
  const { material } = project;
  if (project.clad) return 'clad';
  if (!group.probe?.frequency || !material.cL || material.cT === null) return 'noBeams';
  if (material.density === null) return 'noDensity';
  const plan = planGroup(project, group);
  const beam = plan.beams[ask.beam ?? Math.floor(plan.beams.length / 2)];
  const leg = beam?.legs[0];
  if (!beam || !leg) return 'noBeams';
  if (beam.size === null) return 'noSize';
  const pulse: Pulse = { f0: group.probe.frequency, bandwidth: group.probe.bandwidth ?? 0.6 };
  const points = ask.exact ? 15 : 10;
  const h = material.cT / pulse.f0 / points;
  const [width, depth] = AREA[ask.gpu ? 'gpu' : 'cpu'][ask.exact ? 'exact' : 'preview'];
  const nx = Math.round(width / h);
  const nz = Math.round(depth / h);
  const len = Math.hypot(leg.b[0] - leg.a[0], leg.b[1] - leg.a[1]);
  const dir: Point = [(leg.b[0] - leg.a[0]) / len, (leg.b[1] - leg.a[1]) / len];
  const { entry } = beam;
  const top = (EDGE + AIR) * h;
  const section = sectionOf(project);
  // Metal behind the face of the probe, as the upper plate of a lap joint: shown as far as the depth leaves room.
  const box = boxOf(section.solids.flat());
  const [behind, ahead] =
    dir[1] >= 0 ? [entry[1] - box.z1, box.z2 - entry[1]] : [box.z2 - entry[1], entry[1] - box.z1];
  const back = top + Math.max(0, Math.min(behind, depth - 2 * top - ahead));
  const origin: Point = [
    entry[0] - (dir[0] >= 0 ? 0.2 : 0.8) * width,
    dir[1] >= 0 ? entry[1] - back : entry[1] + back - depth,
  ];
  const cells = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) cells[j * nx + i] = metalAt(section, centre(origin, h, i, j)) ? 1 : 0;
  cutContacts(section, cells, nx, origin, h);
  const tooSmall = cutFlaws(project, section, cells, nx, nz, origin, h);
  const footprint = beam.size / Math.cos(beam.angle * (Math.PI / 180));
  const load = loadOf(cells, nx, nz, origin, h, entry, dir, footprint, plan.c);
  const dt = (WAVE_DT * h) / material.cL;
  // Long enough for the beam to cross the area and come back part of the way.
  const steps = Math.ceil((1.5 * Math.hypot(width, depth)) / plan.c / dt);
  return {
    grid: {
      nx,
      nz,
      cells,
      media: [{ rho: material.density, cL: material.cL, cT: material.cT }],
      edge: EDGE,
      f0: (pulse.f0 * h) / material.cL,
    },
    h,
    dt,
    origin,
    load,
    pulse,
    steps,
    every: Math.max(1, Math.round(steps / PICTURES)),
    points,
    angle: beam.angle,
    wave: plan.wave,
    small: !ask.gpu,
    tooSmall,
  };
}

const centre = (origin: Point, h: number, i: number, j: number): Point => [
  origin[0] + i * h,
  origin[1] + j * h,
];

/**
 * Plates that touch without weld metal between them, as under a fillet: the grid would take them as one piece. An empty
 * line of cells keeps them apart, so that sound is thrown back there as in the other models (decision 106).
 */
function cutContacts(section: Section, cells: Uint8Array, nx: number, origin: Point, h: number) {
  for (const { a, b, role } of section.solids.flat()) {
    if (role !== 'face') continue;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ox, oz] = [(-(b[1] - a[1]) / l) * h, ((b[0] - a[0]) / l) * h];
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // Air on one side: an outer face, or a gap that the grid sees by itself.
    if (![1, -1].every((way) => metalAt(section, [middle[0] + way * ox, middle[1] + way * oz]))) continue;
    for (let k = 0; k < cells.length; k++)
      if (cells[k] && toSegment(centre(origin, h, k % nx, Math.floor(k / nx)), a, b) <= 0.71 * h)
        cells[k] = 0;
  }
}

/** Flaws become empty cells: holes and pores as discs, cracks and faces as a slot one cell wide (PHYSICS.md 10). */
function cutFlaws(
  project: Project,
  section: Section,
  cells: Uint8Array,
  nx: number,
  nz: number,
  origin: Point,
  h: number,
): string[] {
  const tooSmall: string[] = [];
  const empty = (inside: (p: Point) => boolean, box: [Point, Point]) => {
    const [i0, j0] = [Math.floor((box[0][0] - origin[0]) / h), Math.floor((box[0][1] - origin[1]) / h)];
    const [i1, j1] = [Math.ceil((box[1][0] - origin[0]) / h), Math.ceil((box[1][1] - origin[1]) / h)];
    for (let j = Math.max(0, j0); j <= Math.min(nz - 1, j1); j++)
      for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++)
        if (inside(centre(origin, h, i, j))) cells[j * nx + i] = 0;
  };
  const disc = (at: Point, r: number) =>
    empty(
      (p) => Math.hypot(p[0] - at[0], p[1] - at[1]) <= Math.max(r, h / 2),
      [
        [at[0] - r - h, at[1] - r - h],
        [at[0] + r + h, at[1] + r + h],
      ],
    );
  // 0.71 h: cells that touch only at a corner still close the slot.
  const slot = (a: Point, b: Point) =>
    empty(
      (p) => toSegment(p, a, b) <= 0.71 * h,
      [
        [Math.min(a[0], b[0]) - h, Math.min(a[1], b[1]) - h],
        [Math.max(a[0], b[0]) + h, Math.max(a[1], b[1]) + h],
      ],
    );
  for (const flaw of project.flaws) {
    const shape = flawShape(section, flaw);
    if (!shape) continue;
    const small = (size: number) => size < 2 * h && tooSmall.push(flaw.name);
    switch (shape.kind) {
      case 'circle':
        small(2 * shape.radius);
        disc(shape.at, shape.radius);
        break;
      case 'pores':
        small(2 * shape.radius);
        for (const pore of shape.pores) disc(pore.at, shape.radius);
        break;
      case 'disc':
        slot(shape.a, shape.b);
        break;
      case 'faces':
        shape.points.slice(1).forEach((b, n) => slot(shape.points[n] as Point, b));
        break;
      case 'tree':
        for (const { points } of shape.rows) points.slice(1).forEach((b, n) => slot(points[n] as Point, b));
        break;
      // It lies in the plane of the picture, where a 2D wave has nothing to hit.
      case 'sheet':
        break;
      case 'body': {
        const xs = shape.points.map((p) => p[0]);
        const zs = shape.points.map((p) => p[1]);
        empty(
          (p) => inPolygon(p, shape.points),
          [
            [Math.min(...xs), Math.min(...zs)],
            [Math.max(...xs), Math.max(...zs)],
          ],
        );
        break;
      }
    }
  }
  return tooSmall;
}

function toSegment(p: Point, a: Point, b: Point): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}

function inPolygon([x, z]: Point, points: Point[]): boolean {
  let inside = false;
  points.forEach(([x1, z1], n) => {
    const [x2, z2] = points[(n + 1) % points.length] as Point;
    if (z1 > z !== z2 > z && x < x1 + ((z - z1) * (x2 - x1)) / (z2 - z1)) inside = !inside;
  });
  return inside;
}

/**
 * The probe pushes on the surface cells under its footprint, each later by its distance along the beam over the
 * speed. So the push runs along the surface at c / sin(angle), and sends the beam into the part at that angle
 * (Snell). A liquid couplant passes only pressure, so the push is normal to the surface. Weights: a Hann window.
 */
function loadOf(
  cells: Uint8Array,
  nx: number,
  nz: number,
  origin: Point,
  h: number,
  entry: Point,
  dir: Point,
  footprint: number,
  c: number,
): WaveScene['load'] {
  const half = Math.max(footprint / 2, h);
  const found: [number, number, number][] = [];
  // The face the probe stands on: empty above it when the beam goes down, below it when it goes up.
  const down = dir[1] >= 0;
  const out = down ? -nx : nx;
  for (let i = 0; i < nx; i++) {
    // Under a thin plate another one can begin, as in a lap joint: only the face nearest to the probe is pushed.
    let j = -1;
    const away = (row: number) => Math.abs(origin[1] + row * h - entry[1]);
    for (let row = 1; row < nz - 1; row++) {
      const at = row * nx + i;
      if (cells[at] && !cells[at + out] && (j < 0 || away(row) < away(j))) j = row;
    }
    if (j < 0) continue;
    const k = j * nx + i;
    const p = centre(origin, h, i, j);
    const r = Math.hypot(p[0] - entry[0], p[1] - entry[1]);
    if (r > half) continue;
    const along = (p[0] - entry[0]) * dir[0] + (p[1] - entry[1]) * dir[1];
    // vz half a cell inside the metal.
    found.push([down ? k : k - nx, along / c, Math.cos((Math.PI * r) / (2 * half)) ** 2]);
  }
  const first = Math.min(...found.map((f) => f[1]));
  return {
    k: Int32Array.from(found, (f) => f[0]),
    delay: Float32Array.from(found, (f) => f[1] - first),
    weight: Float32Array.from(found, (f) => f[2]),
  };
}

/**
 * The push of the probe at the step the solver is at: a bell-shaped pulse, its -6 dB width the bandwidth
 * (PHYSICS.md 7, as echo.ts). Added to vz as a force, in the units of the solver.
 */
export function drive(scene: WaveScene, wave: Wave2D) {
  const { f0, bandwidth } = scene.pulse;
  const sigma = (2 * Math.sqrt(2 * Math.log(2))) / (2 * Math.PI * bandwidth * f0);
  const t = wave.steps * scene.dt - 4 * sigma;
  const { k, delay, weight } = scene.load;
  for (let n = 0; n < k.length; n++) {
    const u = t - (delay[n] as number);
    if (Math.abs(u) > 4 * sigma) continue;
    const at = k[n] as number;
    const push = (weight[n] as number) * Math.exp(-((u / sigma) ** 2) / 2) * Math.cos(2 * Math.PI * f0 * u);
    wave.vz[at] = (wave.vz[at] as number) + wave.dt * (wave.bz[at] as number) * push;
  }
}

/** What a picture shows: the speed of the metal, or only its L part (divergence) or T part (curl). */
export type WaveField = 'speed' | 'L' | 'T';

/** One picture, one value per cell, second-order differences. */
export function pictureOf(wave: Wave2D, field: WaveField, out = new Float32Array(wave.nx * wave.nz)) {
  const { nx, nz, vx, vz } = wave;
  const g = (a: Float32Array, k: number) => a[k] as number;
  for (let j = 1; j < nz - 1; j++)
    for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++)
      out[k] =
        field === 'speed'
          ? Math.sqrt(g(vx, k) * g(vx, k) + g(vz, k) * g(vz, k))
          : field === 'L'
            ? g(vx, k + 1) - g(vx, k) + g(vz, k) - g(vz, k - nx)
            : g(vx, k + nx) - g(vx, k) - g(vz, k) + g(vz, k - 1);
  return out;
}

/** A piece of a scene round the middle of the push, at most `size` cells a side. The GPU check runs on it. */
export function cropScene(scene: WaveScene, size: number): WaveScene {
  const { nx, nz, cells } = scene.grid;
  const { k, delay, weight } = scene.load;
  const middle = k[weight.indexOf(Math.max(...weight))] ?? 0;
  const [w, d] = [Math.min(nx, size), Math.min(nz, size)];
  const i0 = Math.max(0, Math.min(nx - w, (middle % nx) - (w >> 1)));
  const j0 = Math.max(0, Math.min(nz - d, Math.floor(middle / nx) - (d >> 2)));
  const part = new Uint8Array(w * d);
  for (let j = 0; j < d; j++) part.set(cells.subarray((j0 + j) * nx + i0, (j0 + j) * nx + i0 + w), j * w);
  const kept: number[] = [];
  k.forEach((at, m) => {
    const [i, j] = [(at % nx) - i0, Math.floor(at / nx) - j0];
    if (i >= 0 && i < w && j >= 0 && j < d) kept.push(m);
  });
  return {
    ...scene,
    grid: { ...scene.grid, nx: w, nz: d, cells: part },
    origin: [scene.origin[0] + i0 * scene.h, scene.origin[1] + j0 * scene.h],
    load: {
      k: Int32Array.from(
        kept,
        (m) => ((k[m] as number) % nx) - i0 + (Math.floor((k[m] as number) / nx) - j0) * w,
      ),
      delay: Float32Array.from(kept, (m) => delay[m] as number),
      weight: Float32Array.from(kept, (m) => weight[m] as number),
    },
  };
}
