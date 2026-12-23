import { z } from 'zod';

/** What an echo could come from, by its place only. A suggestion to look further, never a result. */
export const HINTS = ['shape', 'surface', 'root', 'fusion', 'inside', 'point', 'plate'] as const;
export type Hint = (typeof HINTS)[number];
export const MOST_INDICATIONS = 100;

const metres = z.number().min(-1e4).max(1e4);
/** An echo that the user keeps, with its size as it was read. It does not change when the project does. */
export const indicationSchema = z.object({
  name: z.string().trim().min(1).max(40),
  /** Name of the group that saw it, and the angle of the beam. */
  group: z.string().max(40),
  angle: z.number().min(-90).max(180),
  /** Per cent of the screen. */
  height: z.number().min(0).max(1e6),
  /** null for pairs of probes: they do not say where across the weld it is. */
  x: metres.nullable(),
  z: metres,
  /** Its middle along the weld, from the middle of the scan. */
  along: metres,
  /** null: the echo runs on to the end of the scan. */
  length: metres.nullable(),
  /** The drop that gave the sizes, dB. */
  drop: z.union([z.literal(6), z.literal(12)]),
  /** Highest and lowest place where the echo is over the drop, seen by all beams. null: one beam only. */
  depths: z.tuple([metres, metres]).nullable(),
  /** From there to the nearest surface. null when the place is not known. */
  ligament: metres.nullable(),
  hint: z.enum(HINTS),
  /** What the user read on a real instrument for the same echo. null: not read. */
  real: z.object({ height: z.number().positive().max(1e6).nullable(), z: metres.nullable() }).optional(),
});
export type Indication = z.infer<typeof indicationSchema>;
export type Drop = Indication['drop'];

interface Apart {
  n: number;
  /** Real less ours: the mean, and the largest one without its sign. */
  mean: number;
  most: number;
}
const apart = (all: number[]): Apart | null =>
  all.length
    ? {
        n: all.length,
        mean: all.reduce((s, v) => s + v, 0) / all.length,
        most: Math.max(...all.map(Math.abs)),
      }
    : null;

/** Heights apart in dB, 20 log10 (real / ours), and depths apart in metres. */
export const heightApart = (k: Pick<Indication, 'height' | 'real'>) =>
  k.real?.height && k.height > 0 ? 20 * Math.log10(k.real.height / k.height) : null;
export const depthApart = (k: Pick<Indication, 'z' | 'real'>) => (k.real?.z == null ? null : k.real.z - k.z);
export const readingsOf = (kept: readonly Indication[]) => ({
  height: apart(kept.flatMap((k) => heightApart(k) ?? [])),
  depth: apart(kept.flatMap((k) => depthApart(k) ?? [])),
});
