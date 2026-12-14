// Lengths are metres everywhere in the project. mm and inch exist only in these functions and on the screen.

export type Unit = 'mm' | 'inch';

const MM_PER: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: 25.4, inch: 25.4, '"': 25.4 };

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

/** Text to metres. A unit in the text ("0.5 in", `1/2"`, "20 mm") wins over the unit of the screen. */
export function parseLength(text: string, unit: Unit): number | null {
  const m = /^(.*?)\s*(mm|cm|m|inch|in|")?$/.exec(normalise(text));
  const value = parseNumber(m?.[1] ?? '');
  return value === null ? null : (value * (MM_PER[m?.[2] ?? unit] as number)) / 1000;
}

export const toUnit = (metres: number, unit: Unit) => (metres * 1000) / (unit === 'mm' ? 1 : 25.4);

/** Number for the screen: up to 0.01 mm or 0.0001 inch, Latin digits in every language. */
export function formatLength(metres: number, unit: Unit, language = 'en'): string {
  return formatNumber(toUnit(metres, unit), unit === 'mm' ? 2 : 4, language);
}

/** Making a formatter takes far longer than using one. */
const formatters = new Map<string, Intl.NumberFormat>();

export function formatNumber(value: number, digits: number, language = 'en'): string {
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
  return formatter.format(value === 0 ? 0 : value);
}
