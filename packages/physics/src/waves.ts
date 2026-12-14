/** L: longitudinal. T: shear, with its movement in the plane of the beam. */
export type Wave = 'L' | 'T';

export const DEG = Math.PI / 180;

/**
 * Snell's law: sin(a) / c is the same on both sides (PHYSICS.md 1; Krautkramer 1990). Angles in degrees from the
 * normal. null: beyond the critical angle, no such wave.
 */
export function refract(angle: number, from: number, to: number): number | null {
  const s = (Math.sin(angle * DEG) * to) / from;
  return Math.abs(s) <= 1 ? Math.asin(s) / DEG : null;
}

/** The angle from which the faster wave is gone. null: there is none. */
export const criticalAngle = (from: number, to: number): number | null =>
  from < to ? Math.asin(from / to) / DEG : null;

/**
 * Half angle of a beam at -6 dB for an echo, degrees, far from the probe (PHYSICS.md 3.1). sin = K wavelength / size.
 * K is 0.5145 for a round element and 0.4429 for a straight aperture: the roots of the piston and the line formula.
 */
export const ECHO_SPREAD = { round: 0.5145, line: 0.4429 };
/** The same for one way: a probe that only sends, or only receives. */
export const ONE_WAY_SPREAD = { round: 0.7051, line: 0.6034 };
export const spread = (k: number, wavelength: number, size: number) =>
  Math.asin(Math.min(1, (k * wavelength) / size)) / DEG;

/** Near field length of a round element, metres: (D^2 - w^2) / 4 w (PHYSICS.md 3.1; Schmerr 2016). */
export const nearFieldRound = (diameter: number, wavelength: number) =>
  Math.max(0, (diameter * diameter - wavelength * wavelength) / (4 * wavelength));

/** Last maximum on the axis of a rectangle, worked out from the Fresnel integral (PHYSICS.md 3.2). Short / long side. */
const RECT = [0.988, 0.988, 0.988, 0.991, 0.998, 1.014, 1.041, 1.086, 1.153, 1.246, 1.367];
export function nearFieldRect(a: number, b: number, wavelength: number): number {
  const long = Math.max(a, b);
  const r = (Math.min(a, b) / long) * 10;
  const i = Math.min(9, Math.floor(r));
  const k = (RECT[i] as number) + ((RECT[i + 1] as number) - (RECT[i] as number)) * (r - i);
  return (k * long * long) / (4 * wavelength);
}

/**
 * Length of the pulse from -20 dB to -20 dB, seconds, for a pulse with a bell-shaped (Gaussian) envelope.
 * Bandwidth at -6 dB: B f = 2 sqrt(2 ln 2) / (2 pi s). Length at -20 dB: 2 s sqrt(2 ln 10). So 1.609 / (B f).
 */
export const pulseLength = (frequency: number, bandwidth: number) =>
  (4 * Math.sqrt(Math.log(2) * Math.log(10))) / (Math.PI * bandwidth * frequency);

/**
 * Nearest grating lobe, degrees: sin(g) = sin(steer) +- w / pitch (PHYSICS.md 4.1; Wooh and Shi 1999).
 * null: no lobe inside the part.
 */
export function gratingLobe(steer: number, wavelength: number, pitch: number): number | null {
  const s = Math.abs(Math.sin(steer * DEG)) - wavelength / pitch;
  return Math.abs(s) <= 1 ? (Math.sign(steer || 1) * Math.asin(s)) / DEG : null;
}
