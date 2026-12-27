import type { Point } from '@ultrasim/core';
import { layered, root } from '../paths.ts';
import type { Stand } from '../surface.ts';
import { DEG } from '../waves.ts';

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];

/** Where the beam goes in the part: to a point, or as a flat wave in a direction. */
export type Aim = { to: Point } | { along: Point };

/**
 * Shortest time from an element through a surface of any shape, between the places lo and hi on it. The time is least
 * where it stops changing, and that is Snell's law (PHYSICS.md 4.2). For a flat wave only differences mean something.
 */
export function throughSurface(
  stand: (s: number) => Stand,
  from: Point,
  aim: Aim,
  c1: number,
  c2: number,
  lo: number,
  hi: number,
): { time: number; s: number } {
  const slope = (s: number) => {
    const { p, ahead } = stand(s);
    const a = minus(p, from);
    const b = 'to' in aim ? minus(aim.to, p) : aim.along;
    return dot(a, ahead) / (Math.hypot(...a) * c1) - dot(b, ahead) / (Math.hypot(...b) * c2);
  };
  const s = root((v) => slope(v) * c1, lo, hi);
  const { p } = stand(s);
  const rest = 'to' in aim ? Math.hypot(...minus(aim.to, p)) : -dot(p, aim.along);
  return { time: Math.hypot(...minus(p, from)) / c1 + rest / c2, s };
}

/** An element in the plane of the probe: forwards along the part, and height above it. */
export type Element = readonly [x: number, h: number];

/**
 * Firing delays, seconds: the element with the longest way fires first (PHYSICS.md 4.1 and 4.2). Flat part.
 * `focus` null: a flat wave at `angle`. Otherwise a point, forwards and below the surface.
 */
export function flatDelays(
  elements: readonly Element[],
  angle: number,
  focus: Element | null,
  c1: number,
  c2: number,
): number[] {
  const sin = Math.sin(angle * DEG);
  const times = elements.map(([x, h]) => {
    if (focus)
      return h > 1e-9
        ? layered(
            [
              [h, c1],
              [focus[1], c2],
            ],
            focus[0] - x,
          ).time
        : Math.hypot(focus[0] - x, focus[1]) / c2;
    // p x + q h: the phase of the flat wave that leaves the surface at `angle`.
    const p = sin / c2;
    return h * Math.sqrt(Math.max(0, 1 / (c1 * c1) - p * p)) - p * x;
  });
  return delaysFrom(times);
}

export const delaysFrom = (times: number[]) => {
  const last = Math.max(...times);
  return times.map((t) => last - t);
};
