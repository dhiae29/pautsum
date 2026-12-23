import { expect, test } from 'vitest';
import {
  checkProject,
  decodeLink,
  defaultProject,
  encodeLink,
  EXTRAS,
  findProblem,
  fromTemplate,
  newFlaw,
  readProject,
  sectionOf,
  writeProject,
  type Project,
  type Weld,
} from '../src/index.ts';

const plate = defaultProject('Plate 20 mm');
const withWeld = (weld: object): Project => ({ ...plate, weld: { ...plate.weld, ...weld } as Weld });

test('the first project is valid', () => expect(findProblem(plate)).toBeNull());

test('a saved file opens with no difference', () =>
  expect(readProject(writeProject(plate))).toEqual({ ok: true, project: plate }));

test('every refusal has a reason', () => {
  const reason = (text: string) => readProject(text);
  expect(reason('{"a":')).toEqual({ ok: false, reason: 'notProject' });
  expect(reason('[]')).toEqual({ ok: false, reason: 'notProject' });
  expect(reason('{"format":"other","version":1}')).toEqual({ ok: false, reason: 'notProject' });
  expect(reason(JSON.stringify({ ...plate, version: 999 }))).toEqual({ ok: false, reason: 'newer' });
  expect(reason(' '.repeat(2_000_001))).toEqual({ ok: false, reason: 'tooLarge' });
  expect(reason(JSON.stringify(withWeld({ bevel: 61 })))).toEqual({
    ok: false,
    reason: 'invalid',
    problem: { code: 'tooHigh', field: 'weld.bevel' },
  });
  expect(reason(JSON.stringify({ ...plate, weld: undefined }))).toMatchObject({
    reason: 'invalid',
    problem: { code: 'wrongValue', field: 'weld' },
  });
});

test('values that cannot be together are named', () => {
  const thin = { ...plate, part: { ...plate.part, thickness: 0.0015 } };
  expect(findProblem(thin)).toEqual({ code: 'rootFaceTooThick', field: 'weld.rootFace' });
  const narrow = { ...plate, part: { ...plate.part, width: 0.03 } };
  expect(findProblem(narrow)).toEqual({ code: 'partTooNarrow', field: 'part.width' });
});

// By hand: 1.5 mm + (20 - 2) mm x tan 30 = 1.5 + 18 x 0.577350 = 11.8923 mm
test('weld outline, 20 mm plate with 30 degree bevel', () => {
  const { welds, haz } = sectionOf(plate);
  const mm = (edges: { a: readonly [number, number] }[]) =>
    edges.map((e) => e.a.map((v) => +(v * 1000).toFixed(4)));
  expect(mm(welds[0] ?? [])).toEqual([
    [-11.8923, 0],
    [11.8923, 0],
    [1.5, 18],
    [1.5, 20],
    [-1.5, 20],
    [-1.5, 18],
  ]);
  expect(haz[0]?.[0]?.a[0]).toBeCloseTo(-0.0218923, 7);
});

test('a project of version 1 opens, and nothing in it changes', () => {
  const old = {
    format: 'ultrasim-project',
    version: 1,
    name: 'Old',
    part: { kind: 'plate', thickness: 0.03, width: 0.3 },
    weld: {
      kind: 'single-v',
      bevel: 25,
      rootGap: 0.002,
      rootFace: 0.001,
      capHeight: 0.003,
      rootHeight: 0,
      haz: 0.02,
    },
  };
  const read = readProject(JSON.stringify(old));
  if (!read.ok) throw new Error(JSON.stringify(read));
  expect(read.project).toMatchObject({
    ...old,
    version: 10,
    groups: [],
    plan: { bevelLimit: 10, gridLimit: 2 },
    flaws: [],
  });
  expect(read.project.material).toMatchObject({ cL: 5920, cT: 3240 });
});

test('a project of version 3 gets gates, and keeps its groups', () => {
  const now = fromTemplate('tofd', 'Old');
  const old = JSON.parse(JSON.stringify(now));
  old.version = 3;
  delete old.flaws;
  delete old.signal;
  old.groups = old.groups.map((g: object) =>
    Object.fromEntries(Object.entries(g).filter(([k]) => !/^ga/.test(k))),
  );
  expect(readProject(JSON.stringify(old))).toEqual({ ok: true, project: now });
});

test('a project of version 5 gets a round cap', () => {
  const now = defaultProject('Old');
  const old = JSON.parse(JSON.stringify(now));
  old.version = 5;
  delete old.weld.capShape;
  expect(readProject(JSON.stringify(old))).toEqual({ ok: true, project: now });
});

test('a project of version 7 gets the pulser, the receiver and the PRF', () => {
  const now = fromTemplate('plate', 'Old');
  const old = JSON.parse(JSON.stringify(now));
  old.version = 7;
  const without = (o: object, names: RegExp) =>
    Object.fromEntries(Object.entries(o).filter(([k]) => !names.test(k)));
  old.signal = without(old.signal, /^(prf|averages|sampling|surfaceLoss|transfer)$/);
  old.groups = old.groups.map((g: object) =>
    without(g, /^(apodisation|dead|pulseWidth|highPass|lowPass|rectify|range)$/),
  );
  expect(readProject(JSON.stringify(old))).toEqual({ ok: true, project: now });
});

test('a project of version 8 gets the extras of a weld and smooth flaws', () => {
  const now = fromTemplate('plate', 'Old');
  now.flaws = [newFlaw(now, 'crack', 'A')];
  const old = JSON.parse(JSON.stringify(now));
  old.version = 8;
  old.weld = Object.fromEntries(Object.entries(old.weld).filter(([k]) => !(k in EXTRAS)));
  delete old.flaws[0].roughness;
  expect(readProject(JSON.stringify(old))).toEqual({ ok: true, project: now });
});

test('a wrong flaw is named with its number', () => {
  const flaw = newFlaw(plate, 'crack', '1');
  expect(findProblem({ ...plate, flaws: [flaw, { ...flaw, height: 0 }] })).toEqual({
    code: 'tooLow',
    field: 'flaw.height',
    flaw: 1,
  });
});

test('a link holds the whole project', async () => {
  const named = { ...plate, name: 'لوح 20 مم, "A/B"' };
  const code = await encodeLink(named);
  expect(code).toMatch(/^[\w-]+$/);
  expect(await decodeLink(code)).toEqual({ ok: true, project: named });
});

test('a damaged link is refused', async () => {
  const code = await encodeLink(plate);
  expect(await decodeLink(code.slice(0, -12))).toEqual({ ok: false, reason: 'notProject' });
  expect(await decodeLink('%%%')).toEqual({ ok: false, reason: 'notProject' });
});

test('a small link that unpacks to a huge text is stopped', async () => {
  const bomb = await encodeLink({ ...plate, name: 'x'.repeat(20_000_000) } as typeof plate).catch(() => '');
  expect(bomb.length).toBeLessThan(50_000);
  expect(await decodeLink(bomb)).toEqual({ ok: false, reason: 'tooLarge' });
});

test('checks name an empty weld and a missing HAZ', () => {
  expect(checkProject(plate)).toEqual([]);
  expect(checkProject(withWeld({ bevel: 0, rootGap: 0, haz: 0 }))).toEqual([
    { code: 'noWeldArea', step: 'weld' },
    { code: 'noHaz', step: 'weld' },
  ]);
});

test('a scan has at most 1000 steps', () => {
  const scan = (length: number, step: number) => ({ ...plate, signal: { ...plate.signal, length, step } });
  expect(findProblem(scan(1, 0.001))).toBeNull();
  expect(findProblem(scan(1.001, 0.001))).toEqual({ code: 'tooManyPlaces', field: 'signal.step' });
});

test('a project of version 9 gets the flat reflector and an empty list of indications', () => {
  const now = fromTemplate('plate', 'Old');
  const old = JSON.parse(JSON.stringify(now));
  old.version = 9;
  delete old.indications;
  delete old.signal.disc;
  expect(readProject(JSON.stringify(old))).toEqual({ ok: true, project: now });
});
