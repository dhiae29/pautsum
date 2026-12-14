/** Rows of a CSV text. Quotes as in RFC 4180. Excel in many countries writes ; instead of a comma. */
export function readCsv(text: string): { rows: string[][]; separator: ',' | ';' } {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const head = clean.slice(0, clean.search(/[\r\n]|$/));
  const separator = head.split(';').length > head.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i] as string;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === separator) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  endRow();
  return { rows, separator };
}

/**
 * One cell. A text that starts like a formula gets an apostrophe, so a spreadsheet shows it and does not run it.
 * `plainText` takes it off again.
 */
export function writeCell(value: string | number | null): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
  return /[",;\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
export const plainText = (cell: string) => cell.trim().replace(/^'(?=[=+\-@])/, '');
