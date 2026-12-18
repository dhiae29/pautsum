import { expect, test } from 'vitest';
import {
  checklistOf,
  defaultProject,
  fromTemplate,
  TECHNIQUE,
  withNote,
  type Project,
} from '../src/index.ts';

// Our own list of set-up values (SPEC H). No official table is copied: a missing value stays null.

test('each group kind belongs to one technique', () => {
  expect(TECHNIQUE.conventional).toBe('ut');
  expect(TECHNIQUE['pitch-catch']).toBe('ut');
  expect(TECHNIQUE.sector).toBe('pa');
  expect(TECHNIQUE.compound).toBe('pa');
  expect(TECHNIQUE.tofd).toBe('tofd');
  expect(TECHNIQUE.tfm).toBe('tfm');
});

test('the values come from the project, in SI, and a value not set is null', () => {
  const project = fromTemplate('plate', 'T') as Project;
  const rows = checklistOf(project, 'pa');
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  // Plate template: 20 mm thick (metres inside the project), a carbon steel with its longitudinal speed.
  expect(byId.thickness?.value).toBeCloseTo(0.02, 9);
  expect(byId.thickness?.field).toBe('part.thickness');
  expect(byId.speed?.value).toBe(project.material.cL);
  expect(byId.elements?.value).toBe(project.groups[0]?.probe?.elements);
  // A value the project does not hold is null, never a guess.
  const empty = {
    ...project,
    groups: [{ ...(project.groups[0] as Project['groups'][number]), probe: null }],
  } as Project;
  expect(checklistOf(empty, 'pa').find((r) => r.id === 'frequency')?.value).toBeNull();
});

test('no group of a technique gives no rows', () => {
  expect(checklistOf(defaultProject('x'), 'tofd')).toEqual([]);
});

test('the clause and the limit typed by the user are kept per technique and line', () => {
  let project = fromTemplate('plate', 'T') as Project;
  project = withNote(project, 'pa', 'thickness', { clause: '7.2', limit: '20 mm' });
  project = withNote(project, 'pa', 'thickness', { limit: '25 mm' });
  const row = checklistOf(project, 'pa').find((r) => r.id === 'thickness');
  expect(row?.note).toEqual({ clause: '7.2', limit: '25 mm' });
  // The note belongs to the pa line only: a UT note with the same line name is a different key.
  expect(Object.keys(project.checklist)).toEqual(['pa.thickness']);
});
