import { z } from 'zod';

/** What a report can hold, in the order of the page. The planning notice is not in the list: it is always there. */
export const REPORT_SECTIONS = [
  'job',
  'component',
  'weld',
  'material',
  'groups',
  'flaws',
  'indications',
  'coverage',
  'checklist',
  'laws',
  'notes',
] as const;
export const REPORT_PICTURES = ['section'] as const;
/** Lines of the title block, under the title. */
export const REPORT_FIELDS = ['date', 'by', 'checked', 'reviewed'] as const;

export type ReportSection = (typeof REPORT_SECTIONS)[number];
export type ReportPicture = (typeof REPORT_PICTURES)[number];

const MOST_LOGO = 400_000;

const reportTemplateSchema = z.object({
  format: z.literal('ultrasim-report-template'),
  // Version 1 had no logo and fewer parts.
  version: z.union([z.literal(1), z.literal(2)]).transform(() => 2 as const),
  name: z.string().trim().min(1).max(120),
  sections: z.array(z.enum(REPORT_SECTIONS)),
  pictures: z.array(z.enum(REPORT_PICTURES)),
  fields: z.array(z.enum(REPORT_FIELDS)),
  /** A PNG picture as a data address. Made by the app, so nothing else can come in. */
  logo: z
    .string()
    .max(MOST_LOGO)
    .regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/)
    .nullable()
    .default(null),
});
export type ReportTemplate = z.infer<typeof reportTemplateSchema>;

/** Everything on but the focal laws: those fill pages. */
export const defaultReportTemplate = (name: string): ReportTemplate => ({
  format: 'ultrasim-report-template',
  version: 2,
  name,
  sections: REPORT_SECTIONS.filter((s) => s !== 'laws'),
  pictures: [...REPORT_PICTURES],
  fields: [...REPORT_FIELDS],
  logo: null,
});

export type ReadTemplateResult =
  | { ok: true; template: ReportTemplate }
  | { ok: false; reason: 'tooLarge' | 'notTemplate' | 'newer' | 'invalid' };

const MAX_CHARS = 500_000;

/** Reads a report template from a file. It never throws. */
export function readReportTemplate(text: string): ReadTemplateResult {
  if (text.length > MAX_CHARS) return { ok: false, reason: 'tooLarge' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'notTemplate' };
  }
  const head = z
    .object({ format: z.literal('ultrasim-report-template'), version: z.number() })
    .safeParse(raw);
  if (!head.success) return { ok: false, reason: 'notTemplate' };
  if (head.data.version > 2) return { ok: false, reason: 'newer' };
  const full = reportTemplateSchema.safeParse(raw);
  return full.success ? { ok: true, template: full.data } : { ok: false, reason: 'invalid' };
}

export const writeReportTemplate = (template: ReportTemplate) => JSON.stringify(template, null, 2);
