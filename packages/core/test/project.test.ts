import { expect, test } from 'vitest';
import {
  capHalfWidth,
  checkProject,
  decodeLink,
  defaultProject,
  encodeLink,
  findProblem,
  readProject,
  weldOutline,
  writeProject,
} from '../src/index.ts';

const plate = defaultProject('Plate 20 mm');
const withWeld = (weld: Partial<typeof plate.weld>) => ({ ...plate, weld: { ...plate.weld, ...weld } });

test('the first project is valid', () => expect(findProblem(plate)).toBeNull());

test('a saved file opens with no difference', () =>
  expect(readProject(writeProject(plate))).toEqual({ ok: true, project: plate }));

test('every refusal has a reason', () => {
  const reason = (text: string) => readProject(text);
  expect(reason('{"a":')).toEqual({ ok: false, reason: 'notProject' });
  expect(reason('[]')).toEqual({ ok: false, reason: 'notProject' });
  expect(reason('{"format":"other","version":1}')).toEqual({ ok: false, reason: 'notProject' });
  expect(reason(JSON.stringify({ ...plate, version: 2 }))).toEqual({ ok: false, reason: 'newer' });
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
  expect(findProblem(narrow)).toEqual({ code: 'plateTooNarrow', field: 'part.width' });
});

// By hand: 1.5 mm + (20 - 2) mm x tan 30 = 1.5 + 18 x 0.577350 = 11.8923 mm
test('weld outline, 20 mm plate with 30 degree bevel', () => {
  expect(capHalfWidth(0.02, plate.weld) * 1000).toBeCloseTo(11.8923, 4);
  const { fusion, haz } = weldOutline(plate);
  expect(fusion.map(([x, z]) => [+(x * 1000).toFixed(4), +(z * 1000).toFixed(4)])).toEqual([
    [-11.8923, 0],
    [-1.5, 18],
    [-1.5, 20],
  ]);
  expect(haz[0]?.[0]).toBeCloseTo(-0.0218923, 7);
});

test('no root face gives no doubled corner', () =>
  expect(weldOutline(withWeld({ rootFace: 0 })).fusion).toHaveLength(2));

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
  expect(checkProject(withWeld({ bevel: 0, rootGap: 0, haz: 0 }))).toEqual(['noWeldArea', 'noHaz']);
});
