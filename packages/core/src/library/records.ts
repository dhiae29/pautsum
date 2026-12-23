import { z } from 'zod';
import {
  CHOICES,
  isChoice,
  LIMITS,
  quantityOf,
  UNITS,
  type ChoiceField,
  type Field,
  type Quantity,
} from '../fields.ts';
import { plainText, readCsv, writeCell } from './csv.ts';

z.config({ jitless: true });

const number = (field: Field) =>
  (field === 'probe.elements' || field === 'probe.rows' ? z.number().int() : z.number())
    .min(LIMITS[field][0])
    .max(LIMITS[field][1])
    .nullable();
/** Newer than the first files, so an older file may lack it. */
const newer = (field: Field) => number(field).default(null);

/** A link is shown as a link, so nothing but http may come in. */
const link = z
  .string()
  .max(500)
  .regex(/^https?:\/\/\S+$/);

const common = {
  /** Long enough for type, maker, name and a number. */
  id: z.string().min(1).max(240),
  name: z.string().trim().min(1).max(120),
  maker: z.string().max(60).nullable(),
  /** Page the numbers come from, and the day somebody read it. null: own or example values. */
  source: link.nullable(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  note: z.string().max(400).nullable(),
  /** Values a person typed into a record that came from a source. They are not from that source. */
  typed: z.array(z.string().max(30)).max(40),
};

/** null always means: not known. Nothing fills it in. */
export const materialSchema = z.object({
  ...common,
  group: z.enum(CHOICES['material.group']),
  cL: number('material.cL'),
  cT: number('material.cT'),
  density: number('material.density'),
  coarse: z.enum(CHOICES['material.coarse']),
  /** Loss in dB per metre: attL1 f + attL4 f^4 with f in MHz. 1: grows with f. 4: grain scatter. Same for T. */
  attL1: number('material.attL1'),
  attL4: number('material.attL4'),
  attT1: number('material.attT1'),
  attT4: number('material.attT4'),
  /** At which the speeds hold, °C, and their change in m/s for each °C more. */
  temperature: newer('material.temperature'),
  cLT: newer('material.cLT'),
  cTT: newer('material.cTT'),
});

export const probeSchema = z.object({
  ...common,
  kind: z.enum(CHOICES['probe.kind']),
  /** Case or wedge family, words separated by spaces. A wedge with one of the same words fits. */
  fits: z.string().max(120).nullable(),
  frequency: number('probe.frequency'),
  /** At -6 dB, divided by the centre frequency. */
  bandwidth: number('probe.bandwidth'),
  /** Round element. Otherwise length (along the beam plane) and width. */
  diameter: number('probe.diameter'),
  length: number('probe.length'),
  width: number('probe.width'),
  /** Along the beam plane. For dual probes: of one side. */
  elements: number('probe.elements'),
  pitch: number('probe.pitch'),
  gap: number('probe.gap'),
  elevation: number('probe.elevation'),
  rows: number('probe.rows'),
  rowPitch: number('probe.rowPitch'),
  radius: number('probe.radius'),
});

export const wedgeSchema = z.object({
  ...common,
  fits: z.string().max(120).nullable(),
  wave: z.enum(CHOICES['wedge.wave']),
  /** Angle in steel printed by the maker. Information only; the app works it out from `angle` and the speeds. */
  nominal: number('wedge.nominal'),
  angle: number('wedge.angle'),
  velocity: number('wedge.velocity'),
  /** At which the speed holds, °C, and its change in m/s for each °C more. */
  temperature: newer('wedge.temperature'),
  velocityT: newer('wedge.velocityT'),
  reference: z.enum(CHOICES['wedge.reference']),
  /** Of the middle of element 1, or of the whole array, above the part. */
  height: number('wedge.height'),
  /** From that point to the front face of the wedge, along the part. */
  front: number('wedge.front'),
  side: number('wedge.side'),
  roof: number('wedge.roof'),
  contour: z.enum(CHOICES['wedge.contour']),
  radius: number('wedge.radius'),
  length: number('wedge.length'),
  width: number('wedge.width'),
  tall: number('wedge.tall'),
});

export const SCHEMAS = { material: materialSchema, probe: probeSchema, wedge: wedgeSchema };
export type Material = z.infer<typeof materialSchema>;
export type Probe = z.infer<typeof probeSchema>;
export type Wedge = z.infer<typeof wedgeSchema>;
export type ProbeKind = Probe['kind'];
export type RecordType = keyof typeof SCHEMAS;
export type Entry =
  | { type: 'material'; record: Material }
  | { type: 'probe'; record: Probe }
  | { type: 'wedge'; record: Wedge };

const round: Field[] = [
  'probe.frequency',
  'probe.bandwidth',
  'probe.diameter',
  'probe.length',
  'probe.width',
];
const row: Field[] = [
  'probe.frequency',
  'probe.bandwidth',
  'probe.elements',
  'probe.pitch',
  'probe.gap',
  'probe.elevation',
];
const grid: Field[] = [...row.slice(0, 5), 'probe.rows', 'probe.rowPitch'];
/** The numbers each kind of probe has, in the order of the screen. */
export const PROBE_FIELDS: Record<ProbeKind, Field[]> = {
  single: round,
  dual: round,
  tofd: round,
  linear: row,
  'dual-linear': row,
  matrix: grid,
  'dual-matrix': grid,
  curved: [...row, 'probe.radius'],
  annular: ['probe.frequency', 'probe.bandwidth', 'probe.elements', 'probe.diameter'],
};

/** Numbers a simulation cannot do without and this record does not have. */
export function missing({ type, record }: Entry): Field[] {
  const empty = (fields: readonly Field[]): Field[] =>
    fields.filter((f) => (record as Record<string, unknown>)[f.split('.')[1] as string] === null);
  if (type === 'material')
    return empty([
      'material.cL',
      ...(record.group === 'liquid' ? [] : ['material.cT' as const]),
      'material.density',
    ]);
  if (type === 'wedge')
    return empty([
      'wedge.angle',
      'wedge.velocity',
      'wedge.height',
      'wedge.front',
      ...(record.contour === 'flat' ? [] : ['wedge.radius' as const]),
    ]);
  const fields = empty(PROBE_FIELDS[record.kind]);
  if (PROBE_FIELDS[record.kind] !== round) return fields;
  // A round element needs no length and width, a rectangular one no diameter.
  const shape: Field[] = fields.filter((f) => f !== 'probe.frequency' && f !== 'probe.bandwidth');
  const other = fields.filter((f) => !shape.includes(f));
  const enough = record.diameter !== null || (record.length !== null && record.width !== null);
  if (enough) return other;
  const needed: Field[] =
    record.length === null && record.width === null ? ['probe.diameter'] : shape.slice(1);
  return [...other, ...needed];
}

/** A record of your own with nothing in it yet. */
export function emptyRecord(type: RecordType, name: string): Entry {
  const keys = Object.keys(SCHEMAS[type].shape);
  const record = Object.fromEntries(
    keys.map((k) => [
      k,
      fallback(type, k) ??
        (CHOICES[`${type}.${k}` as ChoiceField] as readonly string[] | undefined)?.[0] ??
        null,
    ]),
  );
  return { type, record: { ...record, id: `own:${type}:${name}`, name, typed: [] } } as unknown as Entry;
}

/** One changed value. What a probe kind does not have becomes empty, so nothing hidden stays in the record. */
export function withValue<T extends Material | Probe | Wedge>(
  record: T,
  key: string,
  value: string | number | null,
): T {
  const typed = record.source && !record.typed.includes(key) ? [...record.typed, key] : record.typed;
  const next = { ...record, [key]: value, typed } as T;
  if (!('kind' in next) || key !== 'kind') return next;
  const used = PROBE_FIELDS[next.kind];
  const all = [...new Set(Object.values(PROBE_FIELDS).flat())];
  for (const f of all)
    if (!used.includes(f)) (next as Record<string, unknown>)[f.split('.')[1] as string] = null;
  return next;
}

/** Each speed with its change per degree. */
const DRIFTS = {
  material: [
    ['cL', 'cLT'],
    ['cT', 'cTT'],
  ],
  wedge: [['velocity', 'velocityT']],
} as const;

/**
 * The record at another temperature: every speed moves by its change per degree, c = c0 + k (T - T0).
 * `needs`: what must be known first. The record is then given back unchanged.
 */
export function atTemperature<T extends 'material' | 'wedge'>(
  type: T,
  record: T extends 'material' ? Material : Wedge,
  to: number,
): { record: typeof record; needs: Field[] } {
  const r = record as unknown as Record<string, number | null>;
  const pairs = DRIFTS[type].filter(([speed]) => r[speed] !== null);
  const from = r.temperature ?? null;
  const needs = [
    ...(from === null ? ['temperature'] : []),
    ...pairs.filter(([, k]) => r[k] === null).map(([, k]) => k),
  ].map((k) => `${type}.${k}` as Field);
  if (from === null || needs.length || from === to) return { record, needs };
  let next = withValue(record as Material, 'temperature', to);
  for (const [speed, k] of pairs)
    next = withValue(next, speed, (r[speed] as number) + (r[k] as number) * (to - from));
  return { record: next as typeof record, needs };
}

// ---- CSV and JSON ----

const SUFFIX: Record<Quantity, string> = {
  length: '_mm',
  angle: '_deg',
  speed: '_m/s',
  density: '_kg/m3',
  frequency: '_MHz',
  percent: '_%',
  count: '',
  loss: '_dB/m',
  gain: '_dB',
  share: '_%',
  time: '_us',
  steps: '_1/mm',
  pace: '_mm/s',
  rate: '_Hz',
  temperature: '_C',
  drift: '_m/s/C',
};

const isNumber = (type: RecordType, key: string) => `${type}.${key}` in LIMITS;
const columnOf = (type: RecordType, key: string) =>
  isNumber(type, key) ? key + SUFFIX[quantityOf(`${type}.${key}`)] : key;

export interface LineProblem {
  /** Line of the CSV, or place in the JSON list, from 1. */
  line: number;
  column: string;
}
export interface Imported {
  entries: Entry[];
  problems: LineProblem[];
}

/** Values every row shares can be given once. */
export function fromCsv(type: RecordType, text: string, shared: Record<string, unknown> = {}): Imported {
  const { rows, separator } = readCsv(text);
  const columns = (rows[0] ?? []).map((c) => c.trim().toLowerCase());
  const keys = Object.keys(SCHEMAS[type].shape);
  const place = new Map(keys.map((k) => [k, columns.indexOf(columnOf(type, k).toLowerCase())]));
  const out: Imported = { entries: [], problems: [] };
  if (place.get('name') === -1) return { entries: [], problems: [{ line: 1, column: 'name' }] };
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const record: Record<string, unknown> = {};
    for (const key of keys) {
      const at = place.get(key) as number;
      const cell = at < 0 ? '' : plainText(cells[at] ?? '');
      if (key === 'typed') record[key] = cell.split(' ').filter(Boolean);
      else if (cell === '') record[key] = shared[key] ?? fallback(type, key);
      else if (isNumber(type, key)) {
        const n = Number(separator === ';' ? cell.replace(',', '.') : cell);
        const { si } = UNITS[quantityOf(`${type}.${key}`)];
        // Rounded, because 0.6 * 0.001 is not exactly 0.0006.
        record[key] = Number((n * si).toPrecision(12));
      } else record[key] = cell;
    }
    record.id ||= idOf(type, record);
    add(out, type, record, line);
  });
  return out;
}

/** A built-in table. A row with a fault stops the tests, it is never left out in silence. */
export function table(type: RecordType, text: string, shared: Record<string, unknown>): Entry[] {
  const { entries, problems } = fromCsv(type, text, shared);
  if (problems.length) throw new Error(`${type} table: ${JSON.stringify(problems)} in ${text.slice(0, 200)}`);
  return entries;
}

const fallback = (type: RecordType, key: string) => {
  const path = `${type}.${key}`;
  if (!isChoice(path)) return null;
  // A group or kind cannot be guessed. The other lists start with the usual case.
  return key === 'group' || key === 'kind' || key === 'wave' ? undefined : CHOICES[path][0];
};

const idOf = (type: RecordType, r: Record<string, unknown>) =>
  `${type}:${String(r.maker ?? 'own')}:${String(r.name)}`;

/** Records for the own library. Two with the same maker and name in one file are two records, so the second gets a number. */
export function asOwn(entries: readonly Entry[]): Entry[] {
  const used = new Set<string>();
  return entries.map((e): Entry => {
    const id = e.record.id.startsWith('own:') ? e.record.id : `own:${e.record.id}`;
    let free = id;
    for (let n = 2; used.has(free); n++) free = `${id} ${n}`;
    used.add(free);
    return { ...e, record: { ...e.record, id: free } } as Entry;
  });
}

function add(out: Imported, type: RecordType, record: unknown, line: number) {
  const checked = SCHEMAS[type].safeParse(record);
  if (checked.success) out.entries.push({ type, record: checked.data } as Entry);
  else {
    const key = String(checked.error.issues[0]?.path[0] ?? '');
    out.problems.push({ line, column: columnOf(type, key) });
  }
}

export function toCsv(type: RecordType, entries: readonly Entry[]): string {
  const keys = Object.keys(SCHEMAS[type].shape);
  const lines = entries
    .filter((e) => e.type === type)
    .map(({ record }) =>
      keys
        .map((k) => {
          const v =
            k === 'typed'
              ? record.typed.join(' ')
              : ((record as Record<string, unknown>)[k] as string | number | null);
          return writeCell(
            typeof v === 'number' ? Number((v / UNITS[quantityOf(`${type}.${k}`)].si).toPrecision(12)) : v,
          );
        })
        .join(','),
    );
  return [keys.map((k) => columnOf(type, k)).join(','), ...lines, ''].join('\r\n');
}

export const toJson = (entries: readonly Entry[]) =>
  JSON.stringify({ format: 'ultrasim-library', version: 1, entries }, null, 2);

const MOST = 10_000;

/** Reads a library file. null: it is not one. `type` says what a CSV without a telling column holds. */
export function readLibrary(text: string): Imported | null {
  if (text.length > 8_000_000) return null;
  if (!/^\s*\{/.test(text)) {
    const columns = (readCsv(text.slice(0, 5000)).rows[0] ?? []).map((c) => c.trim().toLowerCase());
    const type = (['material', 'probe', 'wedge'] as const).find((t) =>
      columns.includes({ material: 'cl_m/s', probe: 'frequency_mhz', wedge: 'wave' }[t]),
    );
    return type ? fromCsv(type, text) : null;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const file = z
    .object({
      format: z.literal('ultrasim-library'),
      version: z.literal(1),
      entries: z
        .array(z.object({ type: z.enum(['material', 'probe', 'wedge']), record: z.unknown() }))
        .max(MOST),
    })
    .safeParse(raw);
  if (!file.success) return null;
  const out: Imported = { entries: [], problems: [] };
  file.data.entries.forEach((e, i) => add(out, e.type, e.record, i + 1));
  return out;
}

// ---- search ----

const words = new WeakMap<object, string>();
function wordsOf({ type, record }: Entry): string {
  let text = words.get(record);
  if (text === undefined) {
    const parts: (string | number | null)[] = [record.name, record.maker, record.note];
    if (type === 'material') parts.push(record.group);
    else parts.push(record.fits);
    if (type === 'probe')
      parts.push(
        record.kind,
        record.frequency && `${record.frequency / 1e6}mhz ${record.frequency / 1e6} mhz`,
        record.elements && `${record.elements} elements`,
      );
    text = parts.filter(Boolean).join(' ').toLowerCase();
    words.set(record, text);
  }
  return text;
}

/** Entries that hold every word of the question. */
export function search(entries: readonly Entry[], question: string): Entry[] {
  const asked = question.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((e) => asked.every((w) => wordsOf(e).includes(w)));
}

/** Does the wedge fit the probe, as far as the records say? */
export const fits = (wedge: Pick<Wedge, 'fits'>, probe: Pick<Probe, 'fits'>) => {
  const cases = probe.fits?.split(/\s+/) ?? [];
  return wedge.fits?.split(/\s+/).some((c) => cases.includes(c)) ?? false;
};
