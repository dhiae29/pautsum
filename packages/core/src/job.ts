import { z } from 'zod';
import { CHOICES, LIMITS, type ChoiceField, type Field } from './fields.ts';
import type { FlawKind } from './flaws.ts';

const ranged = (field: Field) => z.number().min(LIMITS[field][0]).max(LIMITS[field][1]);
const text = z.string().max(120);

export const MOST_CODES = 20;
export const MOST_OBSTRUCTIONS = 8;

/** What the report says about the job. An empty text and null mean: not filled in. */
export const jobSchema = z.object({
  client: text,
  number: text,
  revision: text,
  reviewer: text,
  /** Codes and standards, as text: "ISO 13588:2019". */
  codes: z.array(z.string().trim().min(1).max(120)).max(MOST_CODES),
  process: z.enum(CHOICES['job.process']),
  position: z.enum(CHOICES['job.position']),
  /** Girth weld: the clock position where the scan starts (y = 0), and which way it runs. */
  zero: z.enum(CHOICES['job.zero']),
  turn: z.enum(CHOICES['job.turn']),
  /** For the time of the inspection: length of weld, times along it, and speed. */
  length: ranged('job.length').nullable(),
  passes: ranged('job.passes').int(),
  pace: ranged('job.pace').nullable(),
});
export type Job = z.infer<typeof jobSchema>;

/** Something on the surface where no probe can stand, along the whole weld. */
export const obstructionSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    face: z.enum(CHOICES['access.face']),
    /** Along the surface from the weld centre. */
    from: ranged('access.from'),
    to: ranged('access.to'),
  })
  .refine((o) => o.from < o.to, { path: ['to'], message: 'obstructionSwapped' });
export type Obstruction = z.infer<typeof obstructionSchema>;

/** Where a probe can stand. */
export const accessSchema = z.object({
  sides: z.enum(CHOICES['access.sides']),
  faces: z.enum(CHOICES['access.faces']),
  obstructions: z.array(obstructionSchema).max(MOST_OBSTRUCTIONS),
});
export type Access = z.infer<typeof accessSchema>;

export const NEW_JOB: Job = {
  client: '',
  number: '',
  revision: '',
  reviewer: '',
  codes: [],
  process: 'unknown',
  position: 'unknown',
  zero: '12',
  turn: 'clockwise',
  length: null,
  passes: 1,
  pace: null,
};
export const OPEN_ACCESS: Access = { sides: 'both', faces: 'both', obstructions: [] };

export const JOB_FIELDS: (Field | ChoiceField)[] = ['job.process', 'job.position'];
export const TIME_FIELDS: Field[] = ['job.length', 'job.passes', 'job.pace'];

/** Seconds that the probe moves: length x passes / speed. Set-up, couplant and repeats come on top. null: not known. */
export const scanTime = ({ length, passes, pace }: Job): number | null =>
  length === null || pace === null ? null : (length * passes) / pace;

// ---- Clock position of a girth weld ----

interface Round {
  part: { kind: string };
  job: Job;
}
/** Parts where the scan along the weld, or across the section, runs round a pipe. */
const GIRTH = [
  'pipe-girth',
  'counterbore',
  'elbow',
  'reducer',
  'tee',
  'head',
  'flange-slip-on',
  'flange-socket',
  'plain-pipe',
];
export const isGirth = (part: { kind: string }) => GIRTH.includes(part.kind);
const aroundOf = ({ part }: Round) =>
  isGirth(part) ? Math.PI * (part as unknown as { od: number }).od : null;

/**
 * Clock position, hours from 0 to 12, of a place along a girth weld. Once round is 12 hours over pi x outside diameter.
 * null: the part has no girth weld.
 */
export function clockOf(project: Round, y: number): number | null {
  const around = aroundOf(project);
  if (around === null) return null;
  const { zero, turn } = project.job;
  const hours = Number(zero) + ((turn === 'clockwise' ? 12 : -12) * y) / around;
  return ((hours % 12) + 12) % 12;
}

/** The place along the weld at a clock position, the shorter way from the start of the scan. */
export function placeOfClock(project: Round, hours: number): number | null {
  const around = aroundOf(project);
  if (around === null) return null;
  const { zero, turn } = project.job;
  const on = (((hours - Number(zero)) * (turn === 'clockwise' ? 1 : -1)) % 12) + 12;
  const h = on % 12;
  return ((h > 6 ? h - 12 : h) / 12) * around;
}

/** "4:30". Midnight is 12:00. */
export function clockText(hours: number): string {
  const minutes = Math.round(hours * 60) % 720;
  const h = Math.floor(minutes / 60);
  return `${h === 0 ? 12 : h}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "4:30" or "4". null: not a clock position. */
export function readClock(typed: string): number | null {
  const m = /^\s*(\d{1,2})(?::([0-5]\d))?\s*$/.exec(typed);
  const h = Number(m?.[1]);
  return m && h <= 12 ? (h % 12) + Number(m[2] ?? 0) / 60 : null;
}

// ---- Flaws to think of ----

const TWI = 'https://www.twi-global.com/technical-knowledge/job-knowledge/';
/** Pages of The Welding Institute that name these flaws, looked at on 2026-12-23. */
export const FLAW_SOURCES: Partial<Record<FlawKind, string>> = {
  slag: `${TWI}defects-imperfections-in-welds-slag-inclusions-043`,
  porosity: `${TWI}defects-imperfections-in-welds-porosity-042`,
  crack: `${TWI}defects-solidification-cracking-044`,
  fusion: `${TWI}weld-defects-imperfections-in-welds-lack-of-sidewall-and-inter-run-fusion-041`,
  penetration: `${TWI}weld-defects-imperfections-incomplete-root-fusion-or-penetration-040`,
};
/**
 * Slag: the flux processes. Penetration: processes with a melting electrode, TIG less. Cracks: high dilution, as TIG
 * roots and submerged arc. Lack of fusion and porosity: all of them.
 */
const BY_PROCESS: Record<Job['process'], FlawKind[]> = {
  unknown: [],
  other: [],
  mma: ['slag', 'fusion', 'penetration', 'porosity'],
  tig: ['fusion', 'porosity', 'crack'],
  mig: ['fusion', 'penetration', 'porosity'],
  fcaw: ['fusion', 'slag', 'penetration', 'porosity'],
  saw: ['crack', 'fusion', 'slag', 'penetration', 'porosity'],
};
const VERTICAL: readonly Job['position'][] = ['vertical-up', 'vertical-down', 'pipe-up', 'pipe-down'];

/** Flaws that this process and position are known for: a reminder, not a complete list. Slag first where the weld climbs. */
export function flawsToSuggest({ process, position }: Pick<Job, 'process' | 'position'>): FlawKind[] {
  const kinds = BY_PROCESS[process];
  return kinds.includes('slag') && VERTICAL.includes(position)
    ? ['slag', ...kinds.filter((k) => k !== 'slag')]
    : kinds;
}

// ---- Pipe sizes the user keeps ----

const pipeSchema = z.object({
  name: z.string().trim().min(1).max(60),
  od: ranged('part.od'),
  thickness: ranged('part.thickness'),
});
export type Pipe = z.infer<typeof pipeSchema>;
/** null: this is not a pipe size. */
export const readPipe = (value: unknown): Pipe | null => pipeSchema.safeParse(value).data ?? null;
