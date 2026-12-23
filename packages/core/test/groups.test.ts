import { expect, test } from 'vitest';
import {
  area,
  defaultProject,
  findProblem,
  fromTemplate,
  readElements,
  TEMPLATES,
  type TemplateName,
  groupFields,
  LIBRARY,
  MOST_GROUPS,
  newGroup,
  PARTS,
  readProject,
  sectionOf,
  weldsFor,
  withPart,
  withProbe,
  withWeld,
  type Group,
  type PartKind,
  type Probe,
} from '../src/index.ts';

const probe = (name: string) => LIBRARY.find((e) => e.record.name === name)?.record as Probe;
const array = probe('Example array 5 MHz 16 elements');
const round = probe('Example probe 5 MHz 13 mm');
const tofd = probe('Example TOFD probe 5 MHz 6 mm');
const project = (...groups: Group[]) => ({ ...defaultProject('T'), groups });

test('the technique follows the probe', () => {
  expect(newGroup('1', array)).toMatchObject({ kind: 'sector', active: 16 });
  expect(newGroup('1', round)).toMatchObject({ kind: 'conventional' });
  expect(newGroup('1', tofd)).toMatchObject({ kind: 'tofd', wave: 'L' });
  expect(withProbe(newGroup('1', array), round).kind).toBe('conventional');
  expect(
    withProbe({ ...newGroup('1', array), first: 10, active: 7 }, { ...array, elements: 8 }),
  ).toMatchObject({
    first: 8,
    active: 1,
  });
});

test('impossible groups say why, and which group it is', () => {
  const g = newGroup('1', array);
  const why = (change: Partial<Group>) => findProblem(project(g, { ...g, ...change }));
  expect(why({})).toBeNull();
  expect(why({ first: 2 })).toEqual({ code: 'apertureTooLarge', field: 'group.active', group: 1 });
  expect(why({ angleFrom: 71 })).toEqual({ code: 'anglesSwapped', field: 'group.angleTo', group: 1 });
  expect(why({ angleStep: 0.1 })).toEqual({ code: 'tooManyBeams', field: 'group.angleStep', group: 1 });
  expect(why({ legFrom: 3 })).toEqual({ code: 'legsSwapped', field: 'group.legTo', group: 1 });
  expect(why({ offset: 9 })).toEqual({ code: 'tooHigh', field: 'group.offset', group: 1 });
  expect(why({ probe: { ...array, frequency: 1 } })).toEqual({
    code: 'tooLow',
    field: 'probe.frequency',
    group: 1,
  });
  expect(findProblem(project(...Array.from({ length: MOST_GROUPS + 1 }, () => g)))).not.toBeNull();
});

test('a project of version 2 keeps its probe and wedge, in one group', () => {
  const old = { ...defaultProject('Old'), groups: undefined, plan: undefined };
  const read = readProject(JSON.stringify({ ...old, version: 2, probe: array, wedge: null }));
  if (!read.ok) throw new Error(JSON.stringify(read));
  expect(read.project.groups).toEqual([newGroup('1', array)]);
});

test('only fields that mean something are shown', () => {
  const g = newGroup('1', array);
  expect(groupFields(g)).not.toContain('group.focus');
  expect(groupFields({ ...g, focusOn: 'depth' })).toContain('group.focus');
  expect(groupFields(newGroup('1', tofd))).toEqual([
    'group.kind',
    'group.scan',
    'group.lateral',
    'group.face',
    'group.offset',
    'group.pcs',
    'group.angle',
  ]);
});

// The single V shifted by 10 mm: a strip of 10 x 20 mm on each side.
test('HAZ as an area, on every weld', () => {
  const s = sectionOf(defaultProject('T'));
  expect(s.hazAreas.map((l) => area(l) * 1e6)).toEqual([expect.closeTo(200, 6), expect.closeTo(200, 6)]);
  for (const part of Object.keys(PARTS) as PartKind[])
    for (const weld of weldsFor(part)) {
      const section = sectionOf(withWeld(withPart(defaultProject('T'), part), weld));
      expect(section.hazAreas).toHaveLength(section.haz.length);
      for (const l of section.hazAreas) expect(area(l) * 1e6, `${part} ${weld}`).toBeGreaterThan(50);
    }
});

test('every template is a valid project', () => {
  for (const name of Object.keys(TEMPLATES) as TemplateName[]) {
    const p = fromTemplate(name, 'T');
    expect(findProblem(p), name).toBeNull();
    expect(p.groups.length).toBeGreaterThan(0);
  }
});

test('elements that do not work: numbers and rows of numbers of this probe', () => {
  expect(readElements('17-19, 3 3', 64)).toEqual([3, 17, 18, 19]);
  expect(readElements('', 64)).toEqual([]);
  for (const wrong of ['0', '65', '9-3', 'a', '1.5']) expect(readElements(wrong, 64)).toBeNull();
});

test('a low-pass filter lies above the high-pass filter', () => {
  const plate = fromTemplate('plate', 'T');
  const at = (highPass: number, lowPass: number) =>
    findProblem({ ...plate, groups: plate.groups.map((g) => ({ ...g, highPass, lowPass })) });
  expect(at(2e6, 8e6)).toBeNull();
  expect(at(2e6, 0)).toBeNull();
  expect(at(8e6, 2e6)).toMatchObject({ code: 'filterSwapped' });
});
