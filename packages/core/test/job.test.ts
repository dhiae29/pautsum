import { expect, test } from 'vitest';
import {
  clockOf,
  clockText,
  CODES,
  codeText,
  defaultProject,
  findProblem,
  FLAW_SOURCES,
  flawsToSuggest,
  NEW_JOB,
  OPEN_ACCESS,
  placeOfClock,
  readClock,
  readProject,
  scanTime,
  withPart,
  writeProject,
  type Job,
  type Project,
} from '../src/index.ts';

const plate = defaultProject('Job');
const pipe = withPart(plate, 'pipe-girth');
const around = Math.PI * 0.2191;
const withJob = (p: Project, job: Partial<Job>): Project => ({ ...p, job: { ...p.job, ...job } });

test('every code has a link to its publisher and a date, and no two are the same', () => {
  for (const c of CODES) {
    expect(c.link).toMatch(/^https:\/\/(www\.(iso|asme|api|aws)\.org|store\.astm\.org)\//);
    expect(c.date).toMatch(/^20\d\d-\d\d-\d\d$/);
    expect(c.title.length).toBeGreaterThan(5);
  }
  expect(new Set(CODES.map(codeText)).size).toBe(CODES.length);
  const one = CODES[0] as (typeof CODES)[number];
  expect(codeText({ ...one, id: 'ISO 1', edition: '2020' })).toBe('ISO 1:2020');
  expect(codeText({ ...one, id: 'ASTM E1', edition: null })).toBe('ASTM E1');
});

test('a project of version 6 opens with an empty job and free access', () => {
  const old = { ...plate, version: 6, job: undefined, access: undefined };
  expect(readProject(JSON.stringify(old))).toEqual({ ok: true, project: plate });
  expect(plate).toMatchObject({ job: NEW_JOB, access: OPEN_ACCESS });
});

test('job and access come back from a file as they were', () => {
  const full: Project = {
    ...withJob(pipe, { client: 'A', codes: ['ISO 13588:2019', 'Own procedure 7'], length: 12, pace: 0.05 }),
    access: {
      sides: 'before',
      faces: 'top',
      obstructions: [{ name: 'Lug', face: 'top', from: -0.1, to: -0.05 }],
    },
  };
  expect(readProject(writeProject(full))).toEqual({ ok: true, project: full });
  const wrong = {
    ...full,
    access: { ...full.access, obstructions: [{ name: 'Lug', face: 'top', from: 0, to: 0 }] },
  };
  expect(findProblem(wrong)).toMatchObject({ code: 'obstructionSwapped' });
});

// By hand: a quarter of the way round is three hours.
test('clock position by hand', () => {
  expect(clockOf(pipe, around / 4)).toBeCloseTo(3, 9);
  expect(clockOf(pipe, -around / 4)).toBeCloseTo(9, 9);
  const other = withJob(pipe, { zero: '3', turn: 'counter' });
  expect(clockOf(other, around / 4)).toBeCloseTo(0, 9);
  expect(placeOfClock(other, 1)).toBeCloseTo(around / 6, 9);
  expect(placeOfClock(pipe, 11)).toBeCloseTo(-around / 12, 9);
  expect(clockOf(plate, 0)).toBeNull();
  for (const h of [0, 1.5, 5.9, 6, 9, 11.5])
    for (const p of [pipe, other]) expect(clockOf(p, placeOfClock(p, h) as number)).toBeCloseTo(h, 9);
});

test('clock text there and back', () => {
  expect([0, 4.5, 11.999].map(clockText)).toEqual(['12:00', '4:30', '12:00']);
  expect(['12', '4:30', ' 3:05 ', '13', '4:60', 'x', ''].map(readClock)).toEqual([
    0,
    4.5,
    3 + 5 / 60,
    null,
    null,
    null,
    null,
  ]);
});

// By hand: 6 m twice at 50 mm/s is 240 s.
test('time of the scan', () => {
  expect(scanTime({ ...NEW_JOB, length: 6, passes: 2, pace: 0.05 })).toBeCloseTo(240, 9);
  expect(scanTime(NEW_JOB)).toBeNull();
});

test('suggested flaws have a source, and none is made up without a process', () => {
  expect(flawsToSuggest(NEW_JOB)).toEqual([]);
  expect(flawsToSuggest({ process: 'tig', position: 'vertical-up' })).not.toContain('slag');
  expect(flawsToSuggest({ process: 'fcaw', position: 'flat' })[0]).toBe('fusion');
  expect(flawsToSuggest({ process: 'fcaw', position: 'pipe-down' })[0]).toBe('slag');
  for (const process of ['mma', 'tig', 'mig', 'fcaw', 'saw'] as const)
    for (const k of flawsToSuggest({ process, position: 'flat' })) expect(FLAW_SOURCES[k]).toBeTruthy();
});
