import type { CalibrationBlock } from '@ultrasim/core';
import { DEG } from './waves.ts';

/** Something on a block with a known sound path: the way from the surface to it, one way, metres. */
export interface KnownPath {
  kind: 'hole' | 'radius' | 'back' | 'lateral';
  /** Place in the list of holes. */
  index: number;
  path: number;
  /** Of a side-drilled hole, else 0. */
  radius: number;
}

/** What an instrument needs to know before it shows the right path, height and place. */
export interface Setting {
  /** Speed of sound in the part, m/s. */
  speed: number;
  /** Time in the wedge there and back, s. */
  delay: number;
  /** Against the gain that puts the reference hole at 80 % of the screen, dB. */
  gain: number;
  /** Encoder steps for one metre. */
  steps: number;
}

/**
 * Side-drilled holes that a beam at this angle meets on its first leg, and the radius or back wall when it meets them
 * squarely. The probe moves until the beam points at the middle of the hole, so the path ends one radius before it.
 * Plane geometry: flat s = d / cos a; curved, by the law of cosines, s = R cos a - sqrt((R - d)^2 - (R sin a)^2).
 */
export function targetsOf(block: CalibrationBlock, degrees: number): KnownPath[] {
  const { length, thickness } = block;
  if (length === null || thickness === null) return [];
  const a = Math.abs(degrees) * DEG;
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  const R = block.kind === 'curved' ? block.radius : null;
  if (block.kind === 'curved' && R === null) return [];
  const found = block.holes.flatMap((h, index): KnownPath[] => {
    if (h.depth === null || h.diameter === null || h.position === null) return [];
    const radius = h.diameter / 2;
    let path = h.depth / cos;
    let ahead = h.depth * Math.tan(a);
    if (R !== null) {
      const q = R - h.depth;
      if (R * sin >= q) return [];
      path = R * cos - Math.sqrt(q * q - (R * sin) ** 2);
      ahead = R * (Math.asin((R * sin) / q) - a);
    }
    // From one side or the other the beam must enter through the scan surface.
    return Math.abs(Math.abs(h.position) - ahead) < length / 2
      ? [{ kind: 'hole', index, path: path - radius, radius }]
      : [];
  });
  // From the middle of the arc every beam meets it squarely, as long as it does not meet the back wall first.
  if (block.kind === 'radius' && block.radius !== null && block.radius * cos <= thickness + 1e-9)
    found.push({ kind: 'radius', index: 0, path: block.radius, radius: 0 });
  if (a < 0.5 * DEG) found.push({ kind: 'back', index: 0, path: thickness, radius: 0 });
  return found.sort((x, y) => x.path - y.path);
}

/** TOFD on a flat block: the lateral wave and the back wall, each as half of its whole way. */
export function tofdTargets(block: CalibrationBlock, pcs: number): KnownPath[] {
  const { kind, length, thickness } = block;
  if (kind !== 'flat' || length === null || thickness === null || pcs >= length) return [];
  return [
    { kind: 'lateral', index: 0, path: pcs / 2, radius: 0 },
    { kind: 'back', index: 0, path: Math.hypot(pcs / 2, thickness), radius: 0 },
  ];
}

/** The path that an instrument shows. The echo comes when it comes; the instrument turns the time into a path. */
export const shownPath = (path: number, truth: Setting, set: Setting) =>
  ((truth.delay + (2 * path) / truth.speed - set.delay) * set.speed) / 2;

/** Speed from two known paths. A wrong delay moves both readings by the same amount, so it falls out. */
export const speedFrom = (
  known: readonly [number, number],
  shown: readonly [number, number],
  speed: number,
) => (speed * (known[1] - known[0])) / (shown[1] - shown[0]);

/** Delay from one known path, once the speed is right. */
export const delayFrom = (known: number, shown: number, set: Setting) =>
  set.delay + (2 * (shown - known)) / set.speed;

/** Height on the screen, 0.8 = 80 %, of a hole whose echo is `ratio` times that of the reference hole. */
export const shownHeight = (ratio: number, set: Setting) => 0.8 * ratio * 10 ** (set.gain / 20);

/** Gain to add to bring an echo to 80 % of the screen, dB. */
export const gainFor = (height: number) => 20 * Math.log10(0.8 / height);

/** The instrument divides the steps it counts by its setting. */
export const shownWay = (way: number, truth: Setting, set: Setting) => (way * truth.steps) / set.steps;
export const stepsFrom = (way: number, shown: number, set: Setting) => (set.steps * shown) / way;

/** A setting with a mistake in every number, to be found with the block. `chance`: four numbers from 0 to 1. */
export function mistaken(truth: Setting, chance: readonly [number, number, number, number]): Setting {
  // Never so small that it cannot be seen: from the first to the second number, up or down.
  const off = (i: number, least: number, most: number) => {
    const c = chance[i] as number;
    return c < 0.5 ? -(least + 2 * c * (most - least)) : least + (2 * c - 1) * (most - least);
  };
  const late = off(1, 0.3e-6, 1e-6);
  return {
    speed: truth.speed * (1 + off(0, 0.02, 0.06)),
    // A probe without a wedge has no delay to take from.
    delay: truth.delay + (truth.delay + late < 0 ? -late : late),
    gain: off(2, 4, 10),
    steps: truth.steps * (1 + off(3, 0.03, 0.09)),
  };
}
