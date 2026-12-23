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

/** Flat-bottomed hole, drilled from the back, square to it, in the middle of the width. */
const flatHole = z.object({
  diameter: number('flaw.diameter'),
  /** From the scan surface to the flat bottom. */
  depth: number('flaw.height'),
  /** Along the scan surface, from the middle of the block. */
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
  flatHoles: z.array(flatHole).max(MOST_REFLECTORS),
};

export const blockSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('flat'), ...common }),
  /** radius: of the outer surface, which is the scan surface. */
  z.object({ kind: z.literal('curved'), radius: number('wedge.radius'), ...common }),
  /** radius: of the right end, an arc around a point of the scan surface. Every beam from there meets it squarely. */
  z.object({ kind: z.literal('radius'), radius: number('wedge.radius'), ...common }),
]);
export type CalibrationBlock = z.infer<typeof blockSchema>;
type Hole = CalibrationBlock['holes'][number];
type Notch = CalibrationBlock['notches'][number];
type FlatHole = CalibrationBlock['flatHoles'][number];
export const BLOCK_KINDS = ['flat', 'curved', 'radius'] as const;
export type BlockKind = CalibrationBlock['kind'];

/** Why a block cannot be used. The screen turns them into words. */
export type BlockReason =
  | 'invalid'
  | 'wallTooThick'
  | 'lengthTooLong'
  | 'badRadius'
  | 'holeOutside'
  | 'notchOutside'
  | 'flatHoleOutside';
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
  if (block.kind === 'radius') {
    const middle: Point = [x - radius, 0];
    const end = middle[0] + Math.sqrt(radius * radius - thickness * thickness);
    return [
      ...lines('scan', [-x, 0], [x, 0]),
      arcEdge(middle, radius, 0, Math.asin(thickness / radius), 'side'),
      ...lines('back', [end, thickness], [-x, thickness]),
      ...lines('side', [-x, thickness], [-x, 0]),
    ];
  }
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

/** Is a circle around this point over the arc of the right end? */
function overEnd(block: CalibrationBlock, position: number | null, depth: number | null, r: number): boolean {
  if (block.kind !== 'radius' || block.radius === null || block.length === null || position === null)
    return false;
  const x = position - (block.length / 2 - block.radius);
  return x > 0 && Math.hypot(x, depth ?? 0) + r >= block.radius;
}

/** The place at this distance along the scan surface and this depth square to it. */
export function placeIn(block: CalibrationBlock, position: number, depth: number): Point {
  const radius = radiusOf(block);
  if (radius === null) return [position, depth];
  const t = position / radius;
  return [(radius - depth) * Math.sin(t), radius - (radius - depth) * Math.cos(t)];
}

/** A notch from its mouth to its tip. null: a measure is missing. */
export function notchLine(block: CalibrationBlock, n: Notch): [Point, Point] | null {
  const { depth, angle, position } = n;
  if (depth === null || angle === null || position === null || !Math.sin((angle * Math.PI) / 180))
    return null;
  if (n.face === 'bottom' && block.thickness === null) return null;
  const mouth = n.face === 'top' ? 0 : (block.thickness as number);
  const start = placeIn(block, position, mouth);
  const a = (angle * Math.PI) / 180;
  // Turned with the surface: t is the angle from the middle of the block, 0 on a flat one.
  const t = position / (radiusOf(block) ?? Infinity);
  // Plane geometry: a notch at angle a that is d deep is d / sin a long.
  const long = depth / Math.sin(a);
  const [along, inwards] = [Math.cos(a) * long, (n.face === 'top' ? 1 : -1) * depth];
  const [c, s] = [Math.cos(t), Math.sin(t)];
  return [start, [start[0] + along * c - inwards * s, start[1] + along * s + inwards * c]];
}

/** Does the circle of the hole touch or cross the outline? An unknown number gets the benefit of the doubt. */
function holeOutside(block: CalibrationBlock, { diameter, depth, position }: Hole): boolean {
  const radius = radiusOf(block);
  const wall = block.thickness ?? radius ?? Infinity;
  const r = (diameter ?? 0) / 2;
  if (2 * r >= wall || (depth !== null && (depth <= r || depth + r >= wall))) return true;
  if (overEnd(block, position, depth, r)) return true;
  if (block.length === null) return false;
  const left = block.length / 2 - Math.abs(position ?? 0);
  if (block.kind !== 'curved' || radius === null) return left <= (block.kind === 'curved' ? 0 : r);
  // Plane geometry: a point at distance q from the axis, at angle a from the end face, is q sin a away from it.
  // From 90 degrees on the inner surface is always nearer.
  return (radius - (depth ?? r)) * Math.sin(Math.min(left / radius, Math.PI / 2)) <= r;
}

/** A drilled hole needs metal over its bottom and on both sides, down to the back. */
function flatHoleOutside(block: CalibrationBlock, { diameter, depth, position }: FlatHole): boolean {
  const { length, thickness } = block;
  const r = (diameter ?? 0) / 2;
  if (depth !== null && thickness !== null && depth >= thickness) return true;
  if (overEnd(block, position === null ? null : position + r, thickness, 0)) return true;
  if (length === null) return false;
  const left = length / 2 - Math.abs(position ?? 0);
  const radius = radiusOf(block);
  // On a curved block the sides come closer towards the inside.
  return left * (radius === null || thickness === null ? 1 : 1 - thickness / radius) <= r;
}

/** Does the notch leave the metal before it has its depth? */
function notchOutside(block: CalibrationBlock, edges: Edge[] | null, n: Notch): boolean {
  const { depth, angle, position } = n;
  if (n.length !== null && block.width !== null && n.length > block.width) return true;
  if (block.length !== null && Math.abs(position ?? 0) >= block.length / 2) return true;
  if (angle === 0 || angle === 180) return true;
  const { thickness } = block;
  if (block.kind !== 'curved' && depth !== null && thickness !== null && depth >= thickness) return true;
  if (!edges || thickness === null || depth === null || angle === null || position === null) return false;

  // A solid piece has no inner surface.
  if (n.face === 'bottom' && thickness === radiusOf(block)) return true;
  const [start, tip] = notchLine(block, n) as [Point, Point];
  const long = Math.hypot(tip[0] - start[0], tip[1] - start[1]);
  const way: Point = [(tip[0] - start[0]) / long, (tip[1] - start[1]) / long];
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
    ...block.flatHoles.flatMap((h, i) => empty(h, `flatHoles.${i}.`)),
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
  if (block.kind === 'radius' && block.radius !== null) {
    const { length, thickness } = block;
    // The arc must reach the back wall, and leave some scan surface in front of its middle.
    if ((thickness !== null && block.radius < thickness) || (length !== null && block.radius >= length))
      return fail('badRadius', 'radius');
  }
  const hole = block.holes.findIndex((h) => holeOutside(block, h));
  if (hole >= 0) return fail('holeOutside', `holes.${hole}`);
  const edges = blockEdges(block);
  const notch = block.notches.findIndex((n) => notchOutside(block, edges, n));
  if (notch >= 0) return fail('notchOutside', `notches.${notch}`);
  const flatHole = block.flatHoles.findIndex((h) => flatHoleOutside(block, h));
  if (flatHole >= 0) return fail('flatHoleOutside', `flatHoles.${flatHole}`);
  return { ok: true, block, missing: missingOf(block) };
}

export type ReadBlockResult =
  { ok: true; block: CalibrationBlock } | { ok: false; reason: 'notBlock' | 'newer' | BlockReason };

/** Reads a block from a file. It never throws. */
export function readBlock(text: string): ReadBlockResult {
  let raw: unknown;
  try {
    raw = text.length > 200_000 ? null : JSON.parse(text);
  } catch {
    raw = null;
  }
  const head = z
    .object({ format: z.literal('ultrasim-block'), version: z.number(), block: z.unknown() })
    .safeParse(raw);
  if (!head.success) return { ok: false, reason: 'notBlock' };
  if (head.data.version > 1) return { ok: false, reason: 'newer' };
  const read = parseBlock(head.data.block);
  return read.ok ? { ok: true, block: read.block } : { ok: false, reason: read.reason };
}

export const writeBlock = (block: CalibrationBlock) =>
  JSON.stringify({ format: 'ultrasim-block', version: 1, block }, null, 2);

const mm = (v: number) => v / 1000;
/** Holes from [diameter, depth, position] in mm. */
const holesOf = (...rows: [number, number, number][]) =>
  rows.map(([d, depth, x]) => ({ diameter: mm(d), depth: mm(depth), position: mm(x) }));
const example = (name: string, length: number, width: number, thickness: number) => ({
  id: `block:${name}`,
  name,
  maker: null,
  source: null,
  date: null,
  note: null,
  typed: [],
  length: mm(length),
  width: mm(width),
  thickness: mm(thickness),
  holes: [],
  notches: [],
  flatHoles: [],
});
const upright = (face: 'top' | 'bottom', depth: number, x: number) => ({
  face,
  length: mm(10),
  depth: mm(depth),
  angle: 90,
  position: mm(x),
});

/** Blocks to start from. The sizes are ours and not from a standard, except where a source is named. */
export const BLOCKS: CalibrationBlock[] = [
  {
    kind: 'flat',
    ...example('Side-drilled holes', 300, 40, 50),
    holes: holesOf([3, 10, -90], [3, 20, -30], [3, 30, 30], [3, 40, 90]),
  },
  {
    kind: 'flat',
    ...example('Flat-bottomed holes', 200, 50, 60),
    flatHoles: holesOf([3, 15, -60], [3, 30, 0], [3, 45, 60]),
  },
  {
    kind: 'flat',
    ...example('Notches', 250, 40, 20),
    notches: [upright('top', 2, -40), upright('bottom', 2, 40)],
  },
  {
    kind: 'flat',
    ...example('TOFD', 300, 50, 40),
    holes: holesOf([3, 10, -75], [3, 20, 0], [3, 30, 75]),
    notches: [upright('bottom', 5, 110)],
  },
  {
    kind: 'curved',
    ...example('Curved, side-drilled holes', 200, 40, 25),
    radius: mm(109.55),
    holes: holesOf([3, 8, -50], [3, 16, 50]),
  },
  {
    kind: 'radius',
    // Outside sizes and the radius from the maker's page. The places of its holes and slots are in no public source.
    ...example('V1 type, radius 100 mm', 300, 25, 100),
    radius: mm(100),
    source: 'https://fidgeon.co.uk/?p=11999',
    date: '2026-12-11',
    note: 'Outside sizes and radius only. Measure the holes and slots on your own block and add them.',
  },
];
