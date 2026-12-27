import { z } from 'zod';
import { canClad } from './clad.ts';
import { CHOICES, LIMITS, type ChoiceField, type Field } from './fields.ts';
import { flawSchema, MOST_FLAWS } from './flaws.ts';
import { groupSchema, MOST_GROUPS, newGroup, START, type GroupReason } from './groups.ts';
import { indicationSchema, MOST_INDICATIONS } from './indications.ts';
import { accessSchema, jobSchema, NEW_JOB, OPEN_ACCESS } from './job.ts';
import { materialSchema, type Probe, type Wedge } from './library/records.ts';
import { defaultMaterial } from './library/materials.ts';
import { EXTRAS, PARTS, WELDS, weldsFor, type PartKind, type WeldKind } from './parts.ts';
import { focusOf, Impossible, sectionOf, type Reason } from './section.ts';
import type { Part, Weld } from './partTypes.ts';

export type { Part, Weld } from './partTypes.ts';

// zod would otherwise try to build code from text, which the security policy of the page blocks.
z.config({ jitless: true });

const schemaOf = (group: 'part' | 'weld', table: Record<string, object>) =>
  Object.entries(table).map(([kind, row]) =>
    z.object({
      kind: z.literal(kind),
      ...Object.fromEntries(
        Object.keys(row).map((key) => {
          const path = `${group}.${key}`;
          if (path in CHOICES) return [key, z.enum(CHOICES[path as ChoiceField])];
          const [min, max] = LIMITS[path as Field];
          return [key, z.number().min(min).max(max)];
        }),
      ),
    }),
  );

const metre = z.number().min(-20).max(20);
const profile = z.object({
  kind: z.literal('profile'),
  loops: z
    .array(
      z
        .array(z.tuple([metre, metre, z.number().min(-1e3).max(1e3)]))
        .min(2)
        .max(5000),
    )
    .min(1)
    .max(200)
    .refine((all) => all.reduce((n, l) => n + l.length, 0) <= 5000),
});

type Options = [ReturnType<typeof schemaOf>[number], ...ReturnType<typeof schemaOf>];
const partSchema = z.discriminatedUnion('kind', [
  profile,
  ...schemaOf('part', PARTS),
]) as unknown as z.ZodType<Part>;
const weldSchema = z.discriminatedUnion(
  'kind',
  schemaOf('weld', WELDS) as Options,
) as unknown as z.ZodType<Weld>;

const ranged = (field: Field) => z.number().min(LIMITS[field][0]).max(LIMITS[field][1]);

/** More places along the weld than a screen can show only cost time. */
const MOST_STEPS = 1000;

export const projectSchema = z
  .object({
    format: z.literal('ultrasim-project'),
    version: z.literal(11),
    name: z.string().trim().min(1).max(120),
    part: partSchema,
    weld: weldSchema.nullable(),
    /** Another metal on the inside of the wall. null: none. */
    clad: z
      .object({
        thickness: ranged('clad.thickness'),
        cL: ranged('clad.cL'),
        cT: ranged('clad.cT'),
        density: ranged('clad.density'),
      })
      .nullable(),
    job: jobSchema,
    access: accessSchema,
    material: materialSchema,
    groups: z.array(groupSchema).max(MOST_GROUPS),
    plan: z.object({
      /** A beam further than this from square to a fusion face may miss lack of fusion, degrees. Set by the user. */
      bevelLimit: ranged('plan.bevelLimit'),
      /** TFM: what a peak between two pixels may lose, dB. Set by the user. */
      gridLimit: ranged('plan.gridLimit'),
    }),
    flaws: z.array(flawSchema).max(MOST_FLAWS),
    indications: z.array(indicationSchema).max(MOST_INDICATIONS),
    /** The clause and the limit the user types for each checklist line, by 'technique.item'. Optional for older files. */
    checklist: z
      .record(z.string().max(40), z.object({ clause: z.string().max(80), limit: z.string().max(80) }))
      .default({}),
    signal: z
      .object({
        /** Diameter of the side-drilled reference hole, and the sound path at which it sets the gain. */
        hole: ranged('signal.hole'),
        path: ranged('signal.path'),
        correction: z.enum(CHOICES['signal.correction']),
        disc: ranged('signal.disc'),
        noise: ranged('signal.noise'),
        /** Scan along the weld: its length, with the middle at 0, and the step. */
        length: ranged('signal.length'),
        step: ranged('signal.step'),
        /** Files made before the wall map do not have it. */
        wallLimit: ranged('signal.wallLimit').default(0),
        /** Places where the probe lost its contact, and how much is lost there and back. */
        lost: ranged('signal.lost').default(0),
        lostFrom: ranged('signal.lostFrom').default(0),
        lostTo: ranged('signal.lostTo').default(0),
        prf: ranged('signal.prf'),
        averages: ranged('signal.averages').int(),
        sampling: ranged('signal.sampling'),
        surfaceLoss: ranged('signal.surfaceLoss'),
        transfer: ranged('signal.transfer'),
      })
      .refine((s) => s.length / s.step <= MOST_STEPS, { path: ['step'], message: 'tooManyPlaces' }),
  })
  .superRefine(({ part, weld, clad }, ctx) => {
    const fitting = weldsFor(part.kind);
    if (weld ? !fitting.includes(weld.kind) : fitting.length > 0)
      return ctx.addIssue({ code: 'custom', path: ['weld'], message: 'wrongValue' });
    try {
      sectionOf({ part, weld, clad });
    } catch (e) {
      if (!(e instanceof Impossible)) throw e;
      ctx.addIssue({ code: 'custom', path: e.field.split('.'), message: e.reason });
    }
  });

export type Project = z.infer<typeof projectSchema>;

const partOf = (kind: PartKind) => ({ kind, ...PARTS[kind] }) as Part;
const weldOf = (kind: WeldKind) => ({ kind, ...WELDS[kind] }) as Weld;

/** 2 dB: reported by makers for ASME V 2023 and ISO 23865. The screen says so (decision 14). */
const PLAN = { bevelLimit: 10, gridLimit: 2 };
const mm = (v: number) => v / 1000;
/** First values are ours. */
const SIGNAL: Project['signal'] = {
  hole: mm(3),
  path: mm(40),
  correction: 'tcg',
  disc: mm(3),
  noise: 40,
  length: mm(100),
  step: mm(1),
  wallLimit: 0,
  lost: 0,
  lostFrom: 0,
  lostTo: mm(10),
  prf: 1000,
  averages: 1,
  sampling: 100e6,
  surfaceLoss: 0,
  transfer: 0,
};

export const defaultProject = (name: string): Project => ({
  format: 'ultrasim-project',
  version: 11,
  name,
  part: partOf('plate'),
  weld: weldOf('single-v'),
  clad: null,
  job: NEW_JOB,
  access: OPEN_ACCESS,
  material: defaultMaterial,
  groups: [],
  plan: PLAN,
  flaws: [],
  indications: [],
  checklist: {},
  signal: SIGNAL,
});

/**
 * Numbers that mean the same for every component and weld. A bevel angle or a root gap does not: 30 degrees is a V,
 * a U has about 8. Those start at the first value of the new type.
 */
const SHARED =
  /^(thickness2?|width|od|branch\w+|capHeight|rootHeight|hiLo|haz|leg(Left|Right)|backing\w*|buttering|repair\w+)$/;

const carry = <T extends { kind: string }>(to: T, from: { kind: string } | null): T =>
  Object.fromEntries(
    Object.entries(to).map(([k, v]) => {
      const keep = from && k in from && (from.kind === to.kind || SHARED.test(k));
      return [k, keep ? from[k as 'kind'] : v];
    }),
  ) as T;

/**
 * Another component. Numbers that mean the same in both are kept when the result is possible. A clad layer goes with
 * the wall it lay on.
 */
export function withPart(old: Project, kind: PartKind): Project {
  const project = canClad({ kind }) ? old : { ...old, clad: null };
  const fitting = weldsFor(kind);
  const first = fitting[0];
  const fresh = first
    ? weldOf(project.weld && fitting.includes(project.weld.kind) ? project.weld.kind : first)
    : null;
  const kept = fresh && carry(fresh, project.weld);
  const part = partOf(kind);
  const tries = [
    { ...project, part: carry(part, project.part), weld: kept },
    { ...project, part, weld: kept },
  ];
  return (
    tries.find((p) => !findProblem(p)) ?? { ...project, part, weld: first ? weldOf(first) : null, clad: null }
  );
}

/** Another weld preparation, in the same way. */
export function withWeld(project: Project, kind: WeldKind): Project {
  const fresh = weldOf(kind);
  const tries = [carry(fresh, project.weld), fresh].map((weld) => ({ ...project, weld }));
  return (
    tries.find((p) => !findProblem(p)) ?? withPart({ ...project, weld: fresh }, project.part.kind as PartKind)
  );
}

/** A frame for TFM round the weld, or round the part when there is none: whole millimetres, 100 at most. */
export function frameOn(project: Project) {
  const { x1, x2, z1, z2 } = focusOf(sectionOf(project));
  const cutTo = (a: number, b: number): [number, number] => {
    const [from, to] = [Math.floor(a * 1000 + 1e-6) / 1000, Math.ceil(b * 1000 - 1e-6) / 1000];
    const middle = Math.round((from + to) * 500) / 1000;
    return to - from <= 0.1 ? [from, to] : [middle - 0.05, middle + 0.05];
  };
  const [frameLeft, frameRight] = cutTo(x1, x2);
  const [frameTop, frameBottom] = cutTo(z1, z2);
  return { frameLeft, frameRight, frameTop, frameBottom };
}

/** Why a project is refused. The screen turns this into words. */
export interface Problem {
  code: 'tooLow' | 'tooHigh' | 'wrongValue' | 'tooManyPlaces' | 'obstructionSwapped' | Reason | GroupReason;
  /** Name of the field, for example "weld.rootFace" or "group.offset". */
  field: string;
  /** Which group or flaw it belongs to. */
  group?: number;
  flaw?: number;
}

const problemOf = (issue: z.core.$ZodIssue): Problem => {
  // groups.2.offset is group.offset of group 2; groups.2.probe.pitch is its probe.pitch; flaws.0.x is flaw.x.
  const [top, index, ...rest] = issue.path;
  const inList = (top === 'groups' || top === 'flaws') && rest.length > 0;
  const one = top === 'flaws' ? 'flaw' : 'group';
  const field = inList ? (rest.length > 1 ? rest : [one, ...rest]).join('.') : issue.path.join('.');
  const group = inList ? { [one]: index as number } : {};
  if (issue.code === 'custom') return { code: issue.message as Problem['code'], field, ...group };
  const code = issue.code === 'too_small' ? 'tooLow' : issue.code === 'too_big' ? 'tooHigh' : 'wrongValue';
  return { code: field in LIMITS ? code : 'wrongValue', field, ...group };
};

export function findProblem(value: unknown): Problem | null {
  const issue = projectSchema.safeParse(value).error?.issues[0];
  return issue ? problemOf(issue) : null;
}

export type ReadResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'tooLarge' | 'notProject' | 'newer' }
  | { ok: false; reason: 'invalid'; problem: Problem };

const MAX_CHARS = 2_000_000;

function upgrade(raw: Record<string, unknown>): unknown {
  let now = raw;
  if (now.version === 1) {
    // A plate with a single-V weld, and no material, probe or wedge.
    const weld = now.weld && typeof now.weld === 'object' ? { ...now.weld, hiLo: 0 } : now.weld;
    now = { ...now, version: 2, weld, material: defaultMaterial, probe: null, wedge: null };
  }
  if (now.version === 2) {
    // One probe and one wedge for the whole project.
    const { probe, wedge, ...rest } = now as { probe: Probe | null; wedge: Wedge | null };
    const groups = probe || wedge ? [newGroup('1', probe, wedge)] : [];
    now = { ...rest, version: 3, groups, plan: PLAN };
  }
  if (now.version === 3) {
    // No flaws, no signals, no gates.
    const groups = Array.isArray(now.groups)
      ? now.groups.map((g: object) => ({ ...START, ...g }))
      : now.groups;
    now = { ...now, version: 4, groups, flaws: [], signal: SIGNAL };
  }
  if (now.version === 4) {
    // No TFM.
    const groups = Array.isArray(now.groups)
      ? now.groups.map((g: object) => ({ ...START, ...g }))
      : now.groups;
    const plan = now.plan && typeof now.plan === 'object' ? { ...PLAN, ...now.plan } : now.plan;
    now = { ...now, version: 5, groups, plan };
  }
  if (now.version === 5) {
    // Every butt weld cap was round.
    const weld =
      now.weld && typeof now.weld === 'object' && 'capHeight' in now.weld
        ? { capShape: 'round', ...now.weld }
        : now.weld;
    now = { ...now, version: 6, weld };
  }
  // No job data and no limits to where a probe stands.
  if (now.version === 6) now = { ...now, version: 7, job: NEW_JOB, access: OPEN_ACCESS };
  if (now.version === 7) {
    // No pulser, receiver and speed.
    const groups = Array.isArray(now.groups)
      ? now.groups.map((g: object) => ({ ...START, ...g }))
      : now.groups;
    const signal = now.signal && typeof now.signal === 'object' ? { ...SIGNAL, ...now.signal } : now.signal;
    now = { ...now, version: 8, groups, signal };
  }
  if (now.version === 8) {
    // No backing, buttering, repair and angle between the plates, and every flaw smooth.
    const weld =
      now.weld && typeof now.weld === 'object' && 'capHeight' in now.weld
        ? { ...EXTRAS, ...now.weld }
        : now.weld;
    const flaws = Array.isArray(now.flaws)
      ? now.flaws.map((f: object) => ({ roughness: 0, ...f }))
      : now.flaws;
    now = { ...now, version: 9, weld, flaws };
  }
  if (now.version === 9) {
    // No indications kept, no DGS.
    const signal = now.signal && typeof now.signal === 'object' ? { ...SIGNAL, ...now.signal } : now.signal;
    now = { ...now, version: 10, signal, indications: [] };
  }
  if (now.version === 10) now = { ...now, version: 11, clad: null };
  return now;
}

/** Reads a project from a file or a link. Nothing from outside enters the app by another way. */
export function readProject(text: string): ReadResult {
  if (text.length > MAX_CHARS) return { ok: false, reason: 'tooLarge' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'notProject' };
  }
  const head = z.looseObject({ format: z.literal('ultrasim-project'), version: z.number() }).safeParse(raw);
  if (!head.success) return { ok: false, reason: 'notProject' };
  if (head.data.version > 11) return { ok: false, reason: 'newer' };
  const full = projectSchema.safeParse(upgrade(head.data));
  return full.success
    ? { ok: true, project: full.data }
    : { ok: false, reason: 'invalid', problem: problemOf(full.error.issues[0] as z.core.$ZodIssue) };
}

export const writeProject = (project: Project) => JSON.stringify(project, null, 2);
