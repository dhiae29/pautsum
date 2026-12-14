import { z } from 'zod';

// zod would otherwise try to build code from text, which the security policy of the page blocks.
z.config({ jitless: true });

const mm = (v: number) => v / 1000;

/** Limits of every number the user can type: metres, or degrees for angles. */
export const LIMITS = {
  'part.thickness': [mm(1), mm(500)],
  'part.width': [mm(20), mm(5000)],
  'weld.bevel': [0, 60],
  'weld.rootGap': [0, mm(25)],
  'weld.rootFace': [0, mm(50)],
  'weld.capHeight': [0, mm(20)],
  'weld.rootHeight': [0, mm(20)],
  'weld.haz': [0, mm(100)],
} as const satisfies Record<string, readonly [number, number]>;

export type Field = keyof typeof LIMITS;

const num = (field: Field) => z.number().min(LIMITS[field][0]).max(LIMITS[field][1]);

export const projectSchema = z
  .object({
    format: z.literal('ultrasim-project'),
    version: z.literal(1),
    name: z.string().trim().min(1).max(120),
    part: z.object({ kind: z.literal('plate'), thickness: num('part.thickness'), width: num('part.width') }),
    weld: z.object({
      kind: z.literal('single-v'),
      /** Degrees from the vertical, each side. */
      bevel: num('weld.bevel'),
      rootGap: num('weld.rootGap'),
      rootFace: num('weld.rootFace'),
      capHeight: num('weld.capHeight'),
      rootHeight: num('weld.rootHeight'),
      haz: num('weld.haz'),
    }),
  })
  .superRefine((p, ctx) => {
    if (p.weld.rootFace > p.part.thickness)
      ctx.addIssue({ code: 'custom', path: ['weld', 'rootFace'], message: 'rootFaceTooThick' });
    if (2 * (capHalfWidth(p.part.thickness, p.weld) + p.weld.haz) > p.part.width)
      ctx.addIssue({ code: 'custom', path: ['part', 'width'], message: 'plateTooNarrow' });
  });

export type Project = z.infer<typeof projectSchema>;
export type Weld = Project['weld'];

/** Half the width of a single-V weld at the scan surface: g/2 + (t - f) tan(bevel). */
export const capHalfWidth = (thickness: number, w: Pick<Weld, 'rootGap' | 'rootFace' | 'bevel'>) =>
  w.rootGap / 2 + (thickness - w.rootFace) * Math.tan((w.bevel * Math.PI) / 180);

export const defaultProject = (name: string): Project => ({
  format: 'ultrasim-project',
  version: 1,
  name,
  part: { kind: 'plate', thickness: mm(20), width: mm(200) },
  weld: {
    kind: 'single-v',
    bevel: 30,
    rootGap: mm(3),
    rootFace: mm(2),
    capHeight: mm(2),
    rootHeight: mm(1),
    haz: mm(10),
  },
});

/** Why a project is refused. The screen turns this into words. */
export interface Problem {
  code: 'tooLow' | 'tooHigh' | 'rootFaceTooThick' | 'plateTooNarrow' | 'wrongValue';
  /** Path in the project, for example "weld.rootFace". */
  field: string;
}

export function findProblem(value: unknown): Problem | null {
  const issue = projectSchema.safeParse(value).error?.issues[0];
  if (!issue) return null;
  const field = issue.path.join('.');
  if (issue.code === 'custom') return { code: issue.message as Problem['code'], field };
  const code = issue.code === 'too_small' ? 'tooLow' : issue.code === 'too_big' ? 'tooHigh' : 'wrongValue';
  return { code: field in LIMITS ? code : 'wrongValue', field };
}

export type ReadResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'tooLarge' | 'notProject' | 'newer' }
  | { ok: false; reason: 'invalid'; problem: Problem };

const MAX_CHARS = 2_000_000;

/** Reads a project from a file or a link. Nothing from outside enters the app by another way. */
export function readProject(text: string): ReadResult {
  if (text.length > MAX_CHARS) return { ok: false, reason: 'tooLarge' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'notProject' };
  }
  const head = z.object({ format: z.literal('ultrasim-project'), version: z.number() }).safeParse(raw);
  if (!head.success) return { ok: false, reason: 'notProject' };
  if (head.data.version > 1) return { ok: false, reason: 'newer' };
  const full = projectSchema.safeParse(raw);
  if (full.success) return { ok: true, project: full.data };
  return {
    ok: false,
    reason: 'invalid',
    problem: findProblem(raw) ?? { code: 'wrongValue', field: '' },
  };
}

export const writeProject = (project: Project) => JSON.stringify(project, null, 2);
