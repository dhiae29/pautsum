import { emptyRecord, wedgeSchema, type Probe, type Wedge } from '@ultrasim/core';
import { DEG, refract } from './waves.ts';

/** Why no wedge came out. */
export type WedgeFault = 'noSize' | 'dual' | 'noAngle' | 'tooLarge' | 'notStraight';

/** Rays this much steeper than the nominal angle still leave through the wedge, degrees, and the largest of them. */
const SPARE = 15;
const STEEPEST = 80;
/** Room before and behind those rays, metres. */
const EDGE = 2e-3;

/** Whole tenths of a millimetre, upwards: a wedge that is cut a little larger still fits. */
const up = (v: number) => Number((Math.ceil(v * 1e4 - 1e-6) / 1e4).toPrecision(6));

/** Size of the active face along the beam plane, and across it. */
function faceOf(p: Probe): { along: number; across: number } | null {
  if (p.elements !== null) {
    if (p.pitch === null) return null;
    const across = p.elevation ?? (p.rows !== null && p.rowPitch !== null ? p.rows * p.rowPitch : null);
    return { along: p.elements * p.pitch, across: across ?? 0.01 };
  }
  const along = p.diameter ?? p.length;
  return along === null ? null : { along, across: p.diameter ?? p.width ?? along };
}

/**
 * A wedge worked out for a probe, not a product. The angle follows Snell's law for the nominal angle: all elements at
 * once then send a plane wave that way (PHYSICS.md 1). The rest is made so that the probe fits and the rays up to 15
 * degrees steeper leave through the contact face. `under`: least wedge under the lowest edge of the probe.
 */
export function computedWedge(
  ask: { probe: Probe; wave: 'L' | 'T'; nominal: number; velocity: number; c: number; under: number },
  words: { name: string; note: string },
): Wedge | WedgeFault {
  const { probe, wave, nominal, velocity, c, under } = ask;
  if (probe.kind.startsWith('dual')) return 'dual';
  const face = faceOf(probe);
  if (!face) return 'noSize';
  const angle = refract(nominal, c, velocity);
  const last = refract(Math.max(nominal, Math.min(nominal + SPARE, STEEPEST)), c, velocity);
  if (angle === null || last === null) return 'noAngle';
  const [sin, cos] = [Math.sin(angle * DEG), Math.cos(angle * DEG)];
  const n = probe.elements ?? 1;
  const size = face.along / n;
  const height = up(under + (size / 2) * sin);
  // Along the face, from the middle of element 1 to both edges of the probe. The face rises towards the front.
  const [low, high] = [-size / 2, face.along - size / 2];
  const out = (d: number) => d * cos + (height + d * sin) * Math.tan(last * DEG);
  const front = up(Math.max(out(low), out(high)) + EDGE);
  const made = wedgeSchema.safeParse({
    ...emptyRecord('wedge', words.name).record,
    note: words.note,
    fits: probe.fits,
    wave,
    nominal,
    angle,
    velocity,
    reference: 'first',
    height,
    front,
    side: 0,
    roof: 0,
    length: up(front - low * cos + EDGE),
    width: up(face.across + 2 * EDGE),
    tall: up(height + high * sin + EDGE),
  });
  return made.success ? made.data : 'tooLarge';
}

/**
 * Angle and height of a real wedge from echoes of its own contact face, with the wedge in the air. One element at a
 * time sends and listens; its ray goes straight down, so h = v t / 2. Two heights and the known distance between the
 * elements give the angle: sin a = (hn - h1) / ((n - 1) p). Plain geometry, no beam model.
 */
export function measuredWedge(m: {
  elements: number;
  pitch: number;
  velocity: number;
  /** Echo times of the first and of the last element, there and back, seconds. */
  first: number;
  last: number;
}): { angle: number; height: number } | WedgeFault {
  if (m.elements < 2) return 'noSize';
  const height = (m.velocity * m.first) / 2;
  const sin = ((m.velocity * m.last) / 2 - height) / ((m.elements - 1) * m.pitch);
  // Element 1 is the lowest one. The other way round, the numbering or the times are swapped.
  if (sin < 0 || sin >= 1) return 'notStraight';
  return { angle: Math.asin(sin) / DEG, height };
}
