import { DEG } from './waves.ts';

/** Two probes the same distance from the middle. pcs: between their exit points, metres. c: longitudinal speed. */
export interface Pair {
  pcs: number;
  c: number;
}

/** PHYSICS.md 8 (Charlesworth and Temple). All times without wedge and cable. */
export const pcsFor = (depth: number, angle: number) => 2 * depth * Math.tan(angle * DEG);
export const crossingDepth = (pcs: number, angle: number) => pcs / 2 / Math.tan(angle * DEG);
export const lateralTime = ({ pcs, c }: Pair) => pcs / c;
/** Echo of a point at this depth, `off` metres from the middle. */
export const tipTime = ({ pcs, c }: Pair, depth: number, off = 0) =>
  (Math.hypot(pcs / 2 + off, depth) + Math.hypot(pcs / 2 - off, depth)) / c;
/** Depth that the instrument shows for a time: it takes the echo to be in the middle. */
export const depthAt = ({ pcs, c }: Pair, time: number) =>
  Math.sqrt(Math.max(0, ((c * time) / 2) ** 2 - (pcs / 2) ** 2));

/**
 * Where echoes hide, in the middle between the probes. An echo is clear when it starts one pulse after the lateral
 * wave, and ends before the back wall echo starts. From the surface down to `near`, and from `far` to the back wall.
 */
export function deadZones(pair: Pair, wall: number, pulse: number) {
  return {
    near: depthAt(pair, lateralTime(pair) + pulse),
    far: depthAt(pair, tipTime(pair, wall) - pulse),
  };
}
