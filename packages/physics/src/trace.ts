import { arcOf, fusedOf, type Edge, type Point, type Project, type Role, type Section } from '@ultrasim/core';
import { atInterface } from './interface.ts';
import { DEG, type Wave } from './waves.ts';

/** An edge prepared for many rays. */
export interface Fast {
  role: Role;
  /** Place in the list of edges. */
  index: number;
  ax: number;
  az: number;
  dx: number;
  dz: number;
  /** Arcs only: centre, radius, start, sweep. r = 0: a line. */
  cx: number;
  cz: number;
  r: number;
  start: number;
  sweep: number;
}

export interface Metal {
  /** Edges that throw sound back. */
  free: Fast[];
  /** Where weld and plate are one. Sound passes; a lack of fusion would lie here. */
  fused: Edge[];
  /** Between the part and its clad. Empty: no clad. */
  bond: Fast[];
}

const memo = new WeakMap<Section, Metal>();
export function metalOf(section: Section): Metal {
  let metal = memo.get(section);
  if (!metal) {
    const free = [...section.solids.flat(), ...section.welds.flat()].filter((e) => e.role !== 'fusion');
    metal = { free: free.map(fast), fused: fusedOf(section), bond: (section.bond ?? []).map(fast) };
    memo.set(section, metal);
  }
  return metal;
}

/** Does a place lie in the clad? Below the bond line, or inside it when it is round. */
export function inClad({ bond }: Pick<Metal, 'bond'>, [x, z]: Point): boolean {
  const [e] = bond;
  return !!e && (e.r === 0 ? z > e.az : Math.hypot(x - e.cx, z - e.cz) < e.r);
}

const fast = (e: Edge, index: number): Fast => {
  const arc = e.bulge === 0 ? null : arcOf(e);
  return {
    role: e.role,
    index,
    ax: e.a[0],
    az: e.a[1],
    dx: e.b[0] - e.a[0],
    dz: e.b[1] - e.a[1],
    cx: arc?.c[0] ?? 0,
    cz: arc?.c[1] ?? 0,
    r: arc?.r ?? 0,
    start: arc?.start ?? 0,
    sweep: arc?.sweep ?? 0,
  };
};

export interface Leg {
  a: Point;
  b: Point;
  wave: Wave;
  /** Real length. With a turned probe it is longer than on the drawing. */
  length: number;
  /** Angle to the surface that ends this leg, degrees from its normal. */
  angle: number;
  end: Role;
  /** Where it crosses the bond line and bends a little. */
  via?: Point[];
  /** The wall at its end is the clad. */
  clad?: true;
}

/** The straight pieces of a leg. */
export function piecesOf({ a, b, via = [] }: Pick<Leg, 'a' | 'b' | 'via'>): { a: Point; b: Point }[] {
  const all = [a, ...via, b];
  return all.slice(1).map((to, i) => ({ a: all[i] as Point, b: to }));
}

/** The place after a share of the leg, 0 to 1. A little more than 1 runs on past its end. */
export function pointOn(leg: Pick<Leg, 'a' | 'b' | 'via'>, share: number): Point {
  const pieces = piecesOf(leg).map((p) => ({ ...p, l: Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) }));
  let left = share * pieces.reduce((sum, p) => sum + p.l, 0);
  let i = 0;
  while (i + 1 < pieces.length && left > (pieces[i] as { l: number }).l)
    left -= (pieces[i++] as { l: number }).l;
  const { a, b, l } = pieces[i] as (typeof pieces)[number];
  const t = l && left / l;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The speeds at the wall that ends a leg. */
export const speedsAt = ({ material, clad }: Pick<Project, 'material' | 'clad'>, leg: Pick<Leg, 'clad'>) =>
  leg.clad && clad ? clad : material;

export interface Ray {
  from: Point;
  /** Direction in the plane of the drawing, length 1. */
  dir: Point;
  wave: Wave;
  cL: number;
  cT: number;
  /** Slowness out of the drawing. It stays the same on every leg, because the part is the same all along. */
  across?: number;
  legs: number;
  /** Wave of each leg. Left out: the same on all. */
  waves?: readonly Wave[];
  /** Speeds of the clad, when the part has one. */
  clad?: { cL: number; cT: number } | null;
}

const NEAR = 1e-7;

/** Nearest place where the ray meets an edge: distance and normal of the edge there. */
export function meet(free: Fast[], x: number, z: number, dx: number, dz: number) {
  let best = Infinity;
  let hit: Fast | null = null;
  for (const e of free) {
    if (e.r === 0) {
      const det = e.dx * dz - e.dz * dx;
      if (det === 0) continue;
      const wx = e.ax - x;
      const wz = e.az - z;
      const s = (e.dx * wz - e.dz * wx) / det;
      if (s <= NEAR || s >= best) continue;
      const t = (wz * dx - wx * dz) / det;
      if (t >= -1e-9 && t <= 1 + 1e-9) [best, hit] = [s, e];
      continue;
    }
    const wx = x - e.cx;
    const wz = z - e.cz;
    const b = wx * dx + wz * dz;
    const root = b * b - (wx * wx + wz * wz - e.r * e.r);
    if (root < 0) continue;
    const q = Math.sqrt(root);
    for (const s of [-b - q, -b + q]) {
      if (s <= NEAR || s >= best) continue;
      let turn = (Math.atan2(wz + s * dz, wx + s * dx) - e.start) * Math.sign(e.sweep);
      turn -= 2 * Math.PI * Math.floor(turn / (2 * Math.PI));
      if (turn <= Math.abs(e.sweep) + 1e-9 || turn >= 2 * Math.PI - 1e-9) [best, hit] = [s, e];
    }
  }
  if (!hit) return null;
  const px = x + best * dx;
  const pz = z + best * dz;
  const [nx, nz] = hit.r === 0 ? [-hit.dz, hit.dx] : [px - hit.cx, pz - hit.cz];
  const n = Math.hypot(nx, nz);
  return { s: best, p: [px, pz] as Point, nx: nx / n, nz: nz / n, role: hit.role, index: hit.index };
}

/**
 * Follows a ray from wall to wall. At each wall the slowness along the wall stays the same, for the same wave and for
 * the other one (Snell's law, PHYSICS.md 1). A ray that reaches the cut end of the drawn piece stops there. At the bond
 * line of a clad it goes on as the same wave, bent by the same law.
 */
export function trace(metal: Metal, ray: Ray): Leg[] {
  const { free, bond } = metal;
  const { across = 0, clad } = ray;
  let deep = !!clad && inClad(metal, ray.from);
  const speed = (w: Wave) => (deep && clad ? clad : ray)[w === 'L' ? 'cL' : 'cT'];
  const legs: Leg[] = [];
  let [x, z] = ray.from;
  let [dx, dz] = ray.dir;
  for (let i = 0; i < ray.legs; i++) {
    const wave = ray.waves?.[i] ?? ray.wave;
    const start: Point = [x, z];
    const via: Point[] = [];
    let before = 0;
    let c = speed(wave);
    let flat = Math.sqrt(1 / (c * c) - across * across);
    let hit = meet(free, x, z, dx, dz);
    for (let line = clad && meet(bond, x, z, dx, dz); hit && line && line.s < hit.s;) {
      before += line.s / (flat * c);
      deep = !deep;
      const along = flat * (dx * -line.nz + dz * line.nx);
      c = speed(wave);
      flat = Math.sqrt(1 / (c * c) - across * across);
      const on = Math.sign(dx * line.nx + dz * line.nz) * Math.sqrt(flat * flat - along * along);
      // Past the critical angle nothing goes on.
      if (!on) return legs;
      via.push(line.p);
      [x, z] = line.p;
      dx = (along * -line.nz + on * line.nx) / flat;
      dz = (along * line.nx + on * line.nz) / flat;
      hit = meet(free, x, z, dx, dz);
      line = meet(bond, x, z, dx, dz);
    }
    if (!hit) return legs;
    const straight = flat * (dx * hit.nx + dz * hit.nz);
    legs.push({
      a: start,
      b: hit.p,
      wave,
      length: before + hit.s / (flat * c),
      angle: Math.acos(Math.min(1, Math.abs(straight) * c)) / DEG,
      end: hit.role,
      ...(via.length && { via }),
      ...(deep && { clad: true as const }),
    });
    if (hit.role === 'side' || i + 1 === ray.legs) return legs;
    const next = ray.waves?.[i + 1] ?? ray.wave;
    const out = speed(next);
    // Along the wall, and back from it.
    const along = flat * (dx * -hit.nz + dz * hit.nx);
    const q2 = 1 / (out * out) - across * across - along * along;
    if (!(q2 > 0)) return legs;
    const back = -Math.sign(straight) * Math.sqrt(q2);
    const s = Math.hypot(along, back);
    [x, z] = hit.p;
    dx = (along * -hit.nz + back * hit.nx) / s;
    dz = (along * hit.nx + back * hit.nz) / s;
  }
  return legs;
}

/** Share of the energy that stays the same wave when it comes back from a free wall, 0 to 1 (PHYSICS.md 2.3). */
export function keptShare(wave: Wave, angle: number, cL: number, cT: number): number {
  const c = wave === 'L' ? cL : cT;
  const { energy } = atInterface({ rho: 1, cL, cT }, null, wave, Math.sin(Math.min(angle, 89.99) * DEG) / c);
  return wave === 'L' ? energy.RL : energy.RT;
}
