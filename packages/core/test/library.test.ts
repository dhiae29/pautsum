import { expect, test } from 'vitest';
import {
  asOwn,
  CHOICES,
  checkProject,
  defaultProject,
  fits,
  fromCsv,
  LIBRARY,
  missing,
  newGroup,
  readLibrary,
  SCHEMAS,
  search,
  toCsv,
  toJson,
  type Entry,
  type Probe,
  type Wedge,
} from '../src/index.ts';

const named = (name: string) => {
  const e = LIBRARY.find((x) => x.record.name === name);
  if (!e) throw new Error(`no ${name}`);
  return e;
};

test('the built-in tables are read without a fault', () => {
  for (const e of LIBRARY) expect(SCHEMAS[e.type].safeParse(e.record).success, e.record.name).toBe(true);
  const ids = LIBRARY.map((e) => e.record.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('every record has a link and a date, or says that it is an example', () => {
  for (const { record } of LIBRARY)
    if (record.source) expect(record.date, record.name).toMatch(/^2026-/);
    else expect(`${record.name} ${record.note}`, record.name).toMatch(/Example|working values/);
});

test('examples are complete, so that a beginner can start', () => {
  for (const e of LIBRARY) if (/^Example/.test(e.record.name)) expect(missing(e), e.record.name).toEqual([]);
});

test('a missing number is named, never filled in', () => {
  expect(missing(named('5L64-A32'))).toEqual(['probe.bandwidth', 'probe.gap']);
  expect(missing(named('SA2-N55S'))).toEqual([
    'wedge.angle',
    'wedge.velocity',
    'wedge.height',
    'wedge.front',
  ]);
  expect(missing(named('118-350-025'))).toEqual(['wedge.velocity']);
  expect(missing(named('SA1-N60S-IHC'))).toEqual([]);
  expect(missing(named('Water 20 °C'))).toEqual([]);
  expect(missing(named('Aluminium 6262-T9'))).toEqual(['material.cT']);
  const probe = named('5DS-5.08X7.62-DC3-RM');
  expect(missing(probe)).toEqual(['probe.bandwidth']);
  const p = { ...defaultProject('T'), groups: [newGroup('1', named('5L64-A32').record as Probe)] };
  expect(checkProject(p)).toEqual([
    { code: 'missing', step: 'probe', type: 'probe', fields: ['probe.bandwidth', 'probe.gap'], group: 0 },
  ]);
});

test('units: the table says mm and MHz, the record holds metres and hertz', () => {
  expect(named('5L16-A1').record).toMatchObject({
    frequency: 5e6,
    elements: 16,
    pitch: 0.0006,
    elevation: 0.01,
  });
  expect(named('SA1-N60S-IHC').record).toMatchObject({
    angle: 39,
    velocity: 2330,
    height: 0.005,
    front: 0.0273,
  });
});

/**
 * Snell's law for the only complete public pair, 5L16-A1 on SA1-N60S: all elements at once send a plane wave along the
 * wedge angle. By hand: asin(3240 / 2330 x sin 39) = asin(0.87511) = 61.06 degrees. The maker prints 60 as nominal.
 */
test('the complete public pair gives its nominal angle within 1.1 degrees', () => {
  const probe = named('5L16-A1').record as Probe;
  const wedge = named('SA1-N60S-IHC').record as Wedge;
  expect(fits(wedge, probe)).toBe(true);
  const { cT } = defaultProject('T').material;
  const sin = ((cT ?? 0) / (wedge.velocity ?? 1)) * Math.sin(((wedge.angle ?? 0) * Math.PI) / 180);
  const refracted = (Math.asin(sin) * 180) / Math.PI;
  expect(refracted).toBeCloseTo(61.06, 2);
  expect(Math.abs(refracted - (wedge.nominal ?? 0))).toBeLessThan(1.1);
});

test('CSV and JSON give the same records back', () => {
  for (const type of ['material', 'probe', 'wedge'] as const) {
    const own = LIBRARY.filter((e) => e.type === type);
    const back = readLibrary(toCsv(type, own));
    expect(back?.problems).toEqual([]);
    expect(back?.entries).toEqual(own);
  }
  expect(readLibrary(toJson(LIBRARY))).toEqual({ entries: LIBRARY, problems: [] });
});

test('a file from a European Excel: semicolons and decimal commas', () => {
  const r = readLibrary(
    '﻿name;kind;frequency_MHz;pitch_mm;elements\r\n"My ""A"" probe";linear;2,25;0,75;32\r\n',
  );
  expect(r?.entries[0]?.record).toMatchObject({
    name: 'My "A" probe',
    frequency: 2.25e6,
    pitch: 0.00075,
    gap: null,
  });
});

test('a wrong row is named and the others come in', () => {
  const r = readLibrary(
    'name,kind,frequency_MHz,elements\nGood,linear,5,16\nFast,linear,500,16\nNo kind,,5,16\nText,linear,five,16\n',
  );
  expect(r?.entries.map((e) => e.record.name)).toEqual(['Good']);
  expect(r?.problems).toEqual([
    { line: 3, column: 'frequency_MHz' },
    { line: 4, column: 'kind' },
    { line: 5, column: 'frequency_MHz' },
  ]);
  expect(readLibrary('hello')).toBeNull();
  expect(readLibrary('{"format":"other"}')).toBeNull();
  expect(fromCsv('probe', 'kind\nlinear').problems).toEqual([{ line: 1, column: 'name' }]);
});

test('no own record takes the place of another one from the same file', () => {
  const long = 'Custom array for long seam inspection with wedge family two serial number ';
  const rows = ['X,linear,5', 'X,linear,2', `${long}A,linear,5`, `${long}B,linear,5`];
  const read = readLibrary(['name,kind,frequency_MHz', ...rows].join('\n'));
  const own = asOwn(read?.entries ?? []);
  expect(own.map((e) => e.record.id)).toEqual([
    'own:probe:own:X',
    'own:probe:own:X 2',
    `own:probe:own:${long}A`,
    `own:probe:own:${long}B`,
  ]);
  // The same file again replaces the same records.
  expect(asOwn(own)).toEqual(own);
  expect(readLibrary(toJson(own))?.problems).toEqual([]);
});

test('dangerous text does not come in or go out', () => {
  const bad = { ...named('5L16-A1').record, source: 'javascript:alert(1)' };
  const file = JSON.stringify({
    format: 'ultrasim-library',
    version: 1,
    entries: [{ type: 'probe', record: bad }],
  });
  expect(readLibrary(file)).toEqual({ entries: [], problems: [{ line: 1, column: 'source' }] });
  const formula = { type: 'probe', record: { ...named('5L16-A1').record, name: '=HYPERLINK("x")' } } as Entry;
  const csv = toCsv('probe', [formula]);
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  expect(readLibrary(csv)?.entries[0]).toEqual(formula);
});

test('search in 2,000 records takes less than 50 ms, the first time too', () => {
  const many: Entry[] = Array.from({ length: 2000 }, (_, i) => {
    const e = LIBRARY[i % LIBRARY.length] as Entry;
    return { ...e, record: { ...e.record, id: `${i}` } } as Entry;
  });
  const start = performance.now();
  const found = search(many, 'evident 5 mhz 64');
  expect(performance.now() - start).toBeLessThan(50);
  expect(found.length).toBeGreaterThan(10);
  expect(search(LIBRARY, 'a1-9.6 eddyfi 5l16').map((e) => e.record.name)).toEqual(['5L16-A1-9.6X10']);
  expect(search(LIBRARY, 'matrix')).not.toHaveLength(0);
});

test('every kind in the list has its fields', () => expect(CHOICES['probe.kind']).toHaveLength(9));
