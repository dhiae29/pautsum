import { z } from 'zod';
import { CHOICES, LIMITS, type Field } from '../fields.ts';
import { arcEdge, closeBetween, hits, lines, pointsOf, type Edge, type Point } from '../geometry.ts';
import { materialSchema } from './records.ts';

/** The limits of the same measure elsewhere in the app. null always means: not known. */
const number = (field: Field) => z.number().min(LIMITS[field][0]).max(LIMITS[field][1]).nullable();

const MOST_REFLECTORS = 100;

/** Side-drilled hole, through the whole width. */
const hole = z.object({
  diameter: number('flaw.diameter'),
  /** From the scan surface to the middle of the hole, square to the surface. */
  depth: number('flaw.height'),
  /** Along the scan surface, from the middle of the block. */
  position: number('flaw.x'),
});

/** Notch with flat faces, in the middle of the width. */
const notch = z.object({
  /** The surface it starts from. top: the scan surface, on a curved block the outer one. */
  face: z.enum(CHOICES['flaw.face']),
  /** Across the block, in the direction of its width. */
  length: number('flaw.length'),
  /** Square to the surface at the mouth, also when the notch leans. */
  depth: number('flaw.height'),
  /** To the surface: 90 stands upright, less leans to +x. Degrees. */
  angle: number('flaw.angle'),
  /** Of the mouth, along the scan surface from the middle of the block. */
  position: number('flaw.x'),
});

const common = {
  ...materialSchema.pick({
    id: true,
    name: true,
    maker: true,
    source: true,
    date: true,
    note: true,
    typed: true,
  }).shape,
  /** Along the scan surface. On a curved block: the outer arc. */
  length: number('part.length'),
  width: number('part.length'),
  /** Of a curved block: the wall. */
  thickness: number('part.thickness'),
  holes: z.array(hole).max(MOST_REFLECTORS),
  notches: z.array(notch).max(MOST_REFLECTORS),
};

export const blockSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('flat'), ...common }),
  /** radius: of the outer surface, which is the scan surface. */
  z.object({ kind: z.literal('curved'), radius: number('wedge.radius'), ...common }),
]);
export type CalibrationBlock = z.infer<typeof blockSchema>;
type Hole = CalibrationBlock['holes'][number];
type Notch = CalibrationBlock['notches'][number];

/** Why a block cannot be used. The screen turns them into words. */
export type BlockReason = 'invalid' | 'wallTooThick' | 'lengthTooLong' | 'holeOutside' | 'notchOutside';
export type ParsedBlock =
  /** missing: numbers that are not known, to warn about, as a path such as holes.0.depth. */
  | { ok: true; block: CalibrationBlock; missing: string[] }
  | { ok: false; reason: BlockReason; field: string };

/**
 * Closed outline of a block that parseBlock accepted, seen along its width. The middle of the scan surface is the
 * origin. null: a measure is missing.
 */
export function blockEdges(block: CalibrationBlock): Edge[] | null {
  const { length, thickness } = block;
  if (length === null || thickness === null) return null;
  const x = length / 2;
  if (block.kind === 'flat')
    return closeBetween(lines('scan', [-x, 0], [x, 0]), lines('back', [-x, thickness], [x, thickness]));
  const { radius } = block;
  if (radius === null) return null;
  // Plane geometry: an arc of length s on a circle of radius R spans the angle s / R.
  const half = x / radius;
  const up = -Math.PI / 2;
  const arc = (r: number, role: Edge['role']) => arcEdge([0, radius], r, up - half, up + half, role);
  return closeBetween([arc(radius, 'scan')], [arc(radius - thickness, 'back')]);
}

/** The same outline as points; arcs in steps of 5 degrees or less. */
export function blockOutline(block: CalibrationBlock): Point[] | null {
  const edges = blockEdges(block);
  return edges && pointsOf(edges);
}

const radiusOf = (block: CalibrationBlock) => (block.kind === 'curved' ? block.radius : null);

/** Does the circle of the hole touch or cross the outline? An unknown number gets the benefit of the doubt. */
function holeOutside(block: CalibrationBlock, { diameter, depth, position }: Hole): boolean {
  const radius = radiusOf(block);
  const wall = block.thickness ?? radius ?? Infinity;
  const r = (diameter ?? 0) / 2;
  if (2 * r >= wall || (depth !== null && (depth <= r || depth + r >= wall))) return true;
  if (block.length === null) return false;
  const left = block.length / 2 - Math.abs(position ?? 0);
  if (block.kind === 'flat' || radius === null) return left <= (block.kind === 'flat' ? r : 0);
  // Plane geometry: a point at distance q from the axis, at angle a from the end face, is q sin a away from it.
  // From 90 degrees on the inner surface is always nearer.
  return (radius - (depth ?? r)) * Math.sin(Math.min(left / radius, Math.PI / 2)) <= r;
}

/** Does the notch leave the metal before it has its depth? */
function notchOutside(block: CalibrationBlock, edges: Edge[] | null, n: Notch): boolean {
  const { depth, angle, position } = n;
  if (n.length !== null && block.width !== null && n.length > block.width) return true;
  if (block.length !== null && Math.abs(position ?? 0) >= block.length / 2) return true;
  if (angle === 0 || angle === 180) return true;
  const { thickness } = block;
  if (block.kind === 'flat' && depth !== null && thickness !== null && depth >= thickness) return true;
  if (!edges || thickness === null || depth === null || angle === null || position === null) return false;

  const top = n.face === 'top';
  const below = top ? 0 : thickness;
  const radius = radiusOf(block);
  // A solid piece has no inner surface.
  if (radius !== null && below === radius) return true;
  // Turned with the surface: t is the angle from the middle of the block, 0 on a flat one.
  const t = radius === null ? 0 : position / radius;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const start: Point =
    radius === null ? [position, below] : [(radius - below) * s, radius - (radius - below) * c];
  const a = (angle * Math.PI) / 180;
  const [along, inwards] = [Math.cos(a), (top ? 1 : -1) * Math.sin(a)];
  const way: Point = [along * c - inwards * s, along * s + inwards * c];
  // Plane geometry: a notch at angle a that is d deep is d / sin a long.
  const long = depth / Math.sin(a);
  return hits(start, way, edges).some((h) => h.s > 1e-9 && h.s <= long + 1e-9);
}

function missingOf(block: CalibrationBlock): string[] {
  const empty = (row: object, before = '') =>
    Object.entries(row)
      .filter(([key, v]) => v === null && !['maker', 'source', 'date', 'note'].includes(key))
      .map(([key]) => before + key);
  return [
    ...empty(block),
    ...block.holes.flatMap((h, i) => empty(h, `holes.${i}.`)),
    ...block.notches.flatMap((n, i) => empty(n, `notches.${i}.`)),
  ];
}

/** Reads a calibration block from outside. Never throws and never fills in a number. */
export function parseBlock(raw: unknown): ParsedBlock {
  const fail = (reason: BlockReason, field: string): ParsedBlock => ({ ok: false, reason, field });
  const checked = blockSchema.safeParse(raw);
  if (!checked.success) return fail('invalid', checked.error.issues[0]?.path.join('.') ?? '');
  const block = checked.data;
  const radius = radiusOf(block);
  if (radius !== null) {
    if (block.thickness !== null && block.thickness > radius) return fail('wallTooThick', 'thickness');
    if (block.length !== null && block.length >= 2 * Math.PI * radius) return fail('lengthTooLong', 'length');
  }
  const hole = block.holes.findIndex((h) => holeOutside(block, h));
  if (hole >= 0) return fail('holeOutside', `holes.${hole}`);
  const edges = blockEdges(block);
  const notch = block.notches.findIndex((n) => notchOutside(block, edges, n));
  if (notch >= 0) return fail('notchOutside', `notches.${notch}`);
  return { ok: true, block, missing: missingOf(block) };
}
