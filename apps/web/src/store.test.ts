import { defaultProject } from '@ultrasim/core';
import { beforeEach, expect, test } from 'vitest';
import { sameResults, setField, useProject } from './store.ts';

const s = () => useProject.getState();
const set = (field: string, v: number) => s().change(setField(s().project, field, v));
beforeEach(() => s().open(defaultProject('Test')));

test('40 changes, 40 undo, 40 redo give the same projects', () => {
  const seen = [s().project];
  const fields = ['part.thickness', 'weld.bevel', 'weld.rootGap', 'weld.haz'];
  for (let i = 0; i < 40; i++) {
    const field = fields[i % 4] as string;
    expect(set(field, field === 'weld.bevel' ? 20 + i / 4 : (i / 2 + 5) / 1000)).toBeNull();
    seen.push(s().project);
  }
  for (let i = 39; i >= 0; i--) {
    s().undo();
    expect(s().project).toEqual(seen[i]);
  }
  s().undo();
  expect(s().project).toEqual(seen[0]);
  for (let i = 1; i <= 40; i++) {
    s().redo();
    expect(s().project).toEqual(seen[i]);
  }
});

test('one drag is one step, and a drag back to the start is none', () => {
  s().beginDrag();
  for (let i = 1; i < 30; i++) set('weld.haz', i / 1000);
  s().endDrag();
  expect(s().past).toHaveLength(1);
  s().undo();
  expect(s().project.weld?.haz).toBe(0.01);
  s().beginDrag();
  s().endDrag();
  expect(s().past).toHaveLength(0);
});

test('an impossible value changes nothing and says why', () => {
  const before = s().project;
  expect(set('weld.rootFace', 0.021)).toEqual({ code: 'rootFaceTooThick', field: 'weld.rootFace' });
  expect(set('weld.bevel', 90)).toEqual({ code: 'tooHigh', field: 'weld.bevel' });
  expect(set('weld.bevel', NaN)).toMatchObject({ code: 'wrongValue' });
  expect(s().project).toBe(before);
  expect(s().past).toHaveLength(0);
});

test('a new change after undo forgets the old future', () => {
  set('weld.haz', 0.012);
  s().undo();
  set('weld.haz', 0.014);
  s().redo();
  expect(s().project.weld?.haz).toBe(0.014);
});

test('a name or job text leaves the results as they are, an access limit does not', () => {
  const a = s().project;
  expect(sameResults(a, { ...a, name: 'B', job: { ...a.job, client: 'C' } })).toBe(true);
  expect(sameResults(a, { ...a, access: { ...a.access, sides: 'before' } })).toBe(false);
  expect(sameResults(a, { ...a, part: { ...a.part } })).toBe(false);
});
