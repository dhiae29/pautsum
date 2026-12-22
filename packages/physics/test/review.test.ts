import {
  defaultProject,
  LIBRARY,
  newGroup,
  withWeld,
  type Group,
  type Probe,
  type Project,
  type Wedge,
} from '@ultrasim/core';
import { expect, test } from 'vitest';
import { planGroup, review } from '../src/index.ts';

const record = <T>(name: string) => LIBRARY.find((e) => e.record.name === name)?.record as T;
const array64 = record<Probe>('Example array 5 MHz 64 elements');
const wedge64 = record<Wedge>('Example wedge 55° shear for 64 elements');

const notesFor = (group: Group) => {
  const p: Project = { ...withWeld(defaultProject('T'), 'single-v'), groups: [group] };
  return review(p, [planGroup(p, group)]);
};

test('no typed values, no warning', () => {
  const notes = notesFor(newGroup('1', array64, wedge64));
  expect(notes.some((n) => n.code === 'typedValues')).toBe(false);
});

test('values typed over the source of a probe or a wedge give one warning with their count', () => {
  const probe = { ...array64, typed: ['frequency'] };
  const wedge = { ...wedge64, typed: ['angle', 'velocity'] };
  const found = notesFor(newGroup('1', probe, wedge)).filter((n) => n.code === 'typedValues');
  expect(found).toEqual([{ group: 0, code: 'typedValues', count: 3 }]);
});
