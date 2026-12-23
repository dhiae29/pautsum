// The project holds SI numbers only. The units here exist only on the screen, in what is typed and in the report.

/**
 * SI value of one of each unit. Loss is kept in dB/m, as in the material record.
 * The inch is 25.4 mm and the pound 0.45359237 kg, both exact: NIST Special Publication 811, appendix B.
 */
export const SCALES = {
  length: { mm: 1e-3, cm: 1e-2, m: 1, in: 0.0254, ft: 0.3048 },
  speed: { 'm/s': 1, 'km/s': 1000, 'mm/µs': 1000, 'in/µs': 25_400 },
  time: { µs: 1e-6, ns: 1e-9 },
  frequency: { MHz: 1e6, kHz: 1e3, Hz: 1 },
  density: { 'kg/m³': 1, 'g/cm³': 1000, 'lb/in³': 0.45359237 / 0.0254 ** 3 },
  loss: { 'dB/m': 1, 'dB/mm': 1000, 'dB/in': 1 / 0.0254 },
  /** Speed of the scan. */
  pace: { 'mm/s': 1e-3, 'm/min': 1 / 60, 'in/s': 0.0254, 'ft/min': 0.3048 / 60 },
  /** Shots in a second. */
  rate: { Hz: 1, kHz: 1e3 },
} as const;

/** A quantity whose unit the user can choose. */
export type Measure = keyof typeof SCALES;
export const MEASURES = Object.keys(SCALES) as Measure[];
export const isMeasure = (quantity: string): quantity is Measure => quantity in SCALES;

export const DECIMALS = ['auto', 'point', 'comma'] as const;
export type Units = { [M in Measure]: keyof (typeof SCALES)[M] } & {
  /** auto: as the language writes it. */
  decimal: (typeof DECIMALS)[number];
  /** Inches as 3 1/8 where that is exact. */
  fractions: boolean;
};

export const METRIC: Units = {
  length: 'mm',
  speed: 'm/s',
  time: 'µs',
  frequency: 'MHz',
  density: 'kg/m³',
  loss: 'dB/m',
  pace: 'mm/s',
  rate: 'Hz',
  decimal: 'auto',
  fractions: false,
};
export const US: Units = {
  ...METRIC,
  length: 'in',
  speed: 'in/µs',
  density: 'lb/in³',
  loss: 'dB/in',
  pace: 'in/s',
};

/** Saved units. Anything that is not known becomes metric. */
export function readUnits(raw: unknown): Units {
  const r = (raw ?? {}) as Record<string, unknown>;
  const known = MEASURES.map((m) => [m, Object.hasOwn(SCALES[m], String(r[m])) ? r[m] : METRIC[m]]);
  return {
    ...(Object.fromEntries(known) as Units),
    decimal: DECIMALS.find((d) => d === r.decimal) ?? METRIC.decimal,
    fractions: r.fractions === true,
  };
}

/** SI value of one unit on the screen. */
export const sizeOf = (measure: Measure, units: Units) =>
  (SCALES[measure] as Record<string, number>)[units[measure]] as number;

/** Digits after the point, from those that fit the metric unit: a larger unit needs more. */
export const digitsOf = (measure: Measure, units: Units, metric: number) =>
  Math.max(0, metric + Math.ceil(Math.log10(sizeOf(measure, units) / sizeOf(measure, METRIC)) - 1e-9));

/** Latin digits, one kind of quote, one kind of minus; Arabic and Persian digits and the Arabic decimal sign are accepted. */
const normalise = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, '.')
    .replace(/[″”]|''/g, '"')
    .replace(/−/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Reads "12.5", "12,5", "1/2" or "3 1/8". A comma is always a decimal sign, never a thousands mark.
 * Returns null for anything else.
 */
export function parseNumber(text: string): number | null {
  const s = normalise(text);
  if (/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(s)) return Number(s.replace(',', '.'));
  const f = /^([+-])?(?:(\d+) )?(\d+) ?\/ ?(\d+)$/.exec(s);
  if (!f || Number(f[4]) === 0) return null;
  return (f[1] === '-' ? -1 : 1) * (Number(f[2] ?? 0) + Number(f[3]) / Number(f[4]));
}

/** Typed text to SI. A unit in the text ("0.5 in", `1/2"`, "5.9 km/s") wins over the unit of the screen. */
export function parseMeasure(text: string, measure: Measure, units: Units): number | null {
  const s = normalise(text)
    .replace(/["]$|inch$/, 'in')
    .replace(/[uμ]s$/, 'µs')
    .replace(/3$/, (d, at: number, all: string) => (/\/(m|cm|in)$/.test(all.slice(0, at)) ? '³' : d));
  // The longest first: "mm" also ends in "m".
  const [sign, size] = Object.entries(SCALES[measure])
    .sort(([a], [b]) => b.length - a.length)
    .find(([name]) => s.endsWith(name.toLowerCase())) ?? ['', sizeOf(measure, units)];
  const value = parseNumber(s.slice(0, s.length - sign.length));
  // 5 * 0.001 is not always exactly 0.005.
  return value === null ? null : Number((value * size).toPrecision(12));
}

/** Making a formatter takes far longer than using one. */
const formatters = new Map<string, Intl.NumberFormat>();

let own = 'en';
/** The language of numbers where none is given: that of the page. */
export const setNumberLanguage = (language: string) => {
  own = language;
};

/** Number for the screen: Latin digits in every language, no thousands mark. */
export function formatNumber(
  value: number,
  digits: number,
  language = own,
  decimal: Units['decimal'] = 'auto',
): string {
  const key = `${language} ${digits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(language, {
      maximumFractionDigits: digits,
      useGrouping: false,
      numberingSystem: 'latn',
    });
    formatters.set(key, formatter);
  }
  const text = formatter.format(value === 0 ? 0 : value);
  return decimal === 'auto' ? text : text.replace(/[.,٫]/, decimal === 'comma' ? ',' : '.');
}

/** An SI value in the unit of the screen, without its sign. `metric`: digits that fit the metric unit. */
export const formatMeasure = (
  value: number,
  measure: Measure,
  units: Units,
  metric: number,
  language?: string,
) => formatNumber(value / sizeOf(measure, units), digitsOf(measure, units, metric), language, units.decimal);

/** Inches as "3 1/8", or null when no 64th fits: a fraction never rounds. */
export function fractionText(metres: number): string | null {
  const parts = Math.round((Math.abs(metres) / 0.0254) * 64);
  if (Math.abs((parts * 0.0254) / 64 - Math.abs(metres)) > 1e-9 || parts % 64 === 0) return null;
  let [over, under] = [parts % 64, 64];
  while (over % 2 === 0) [over, under] = [over / 2, under / 2];
  const whole = Math.floor(parts / 64);
  return `${metres < 0 ? '-' : ''}${whole ? `${whole} ` : ''}${over}/${under}`;
}
