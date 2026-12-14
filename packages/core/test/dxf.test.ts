import { expect, test } from 'vitest';
import { area, defaultProject, findProblem, readDxf, sectionOf, type Project } from '../src/index.ts';

const file = (entities: string, header = '0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n') =>
  `${header}0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;
const line = (x1: number, y1: number, x2: number, y2: number) =>
  `0\nLINE\n8\n0\n10\n${x1}\n20\n${y1}\n11\n${x2}\n21\n${y2}\n`;
const box = line(0, 0, 100, 0) + line(100, 20, 100, 0) + line(100, 20, 0, 20) + line(0, 20, 0, 0);
const poly = (flag: number, corners: [number, number, number?][], more = '') =>
  `0\nLWPOLYLINE\n90\n${corners.length}\n70\n${flag}\n${more}` +
  corners.map(([x, y, b]) => `10\n${x}\n20\n${y}\n${b ? `42\n${b}\n` : ''}`).join('');

const opened = (text: string) => {
  const r = readDxf(text);
  if (!r.ok) throw new Error(JSON.stringify(r));
  const project: Project = { ...defaultProject('T'), part: r.part, weld: null };
  expect(findProblem(project)).toBeNull();
  const { solids } = sectionOf(project);
  return { ...r, solids, mm2: solids.map((s) => area(s) * 1e6) };
};

test('four lines in any order and direction are a plate', () => {
  const r = opened(file(box));
  expect(r.mm2).toEqual([expect.closeTo(2000, 6)]);
  const top = r.solids[0]?.filter((e) => e.role === 'scan');
  expect(top).toHaveLength(1);
  // The top of the drawing is depth 0, and the middle is x = 0.
  expect(top?.[0]?.a[1]).toBeCloseTo(0, 12);
  expect(Math.abs(top?.[0]?.a[0] ?? 0)).toBeCloseTo(0.05, 12);
  expect(r.unitGuessed).toBe(false);
});

// 100 x 20 plate with a 3 mm hole, and a half round end of radius 10: 2000 + 50 pi. Hole: 2.25 pi
test('polyline with a bulge, circle as a hole', () => {
  const r = opened(
    file(
      poly(1, [
        [0, 0],
        [100, 0, 1],
        [100, 20],
        [0, 20],
      ]) + '0\nCIRCLE\n10\n50\n20\n10\n40\n1.5\n',
    ),
  );
  expect(r.mm2).toEqual([expect.closeTo(2000 + 50 * Math.PI, 6), expect.closeTo(2.25 * Math.PI, 6)]);
  expect(r.solids[1]?.every((e) => e.role === 'bore')).toBe(true);
  // The round end looks outwards: the part is 110 mm long
  const x = r.solids[0]?.flatMap((e) => [e.a[0], e.b[0]]) ?? [];
  expect(Math.max(...x) - Math.min(...x)).toBeCloseTo(0.1, 9);
});

test('arc joined to lines', () => {
  const quarter = line(0, 0, 10, 0) + line(0, 10, 0, 0) + '0\nARC\n10\n0\n20\n0\n40\n10\n50\n0\n51\n90\n';
  expect(opened(file(quarter)).mm2).toEqual([expect.closeTo(25 * Math.PI, 6)]);
});

test('old polyline with vertices, in inches', () => {
  const v = (x: number, y: number) => `0\nVERTEX\n10\n${x}\n20\n${y}\n`;
  const r = file(
    `0\nPOLYLINE\n66\n1\n70\n1\n${v(0, 0)}${v(4, 0)}${v(4, 1)}${v(0, 1)}0\nSEQEND\n`,
    '0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n',
  );
  expect(opened(r).mm2).toEqual([expect.closeTo(4 * 645.16, 6)]);
});

test('a mirrored polyline keeps its shape', () => {
  const r = opened(
    file(
      poly(
        1,
        [
          [0, 0],
          [-100, 0, -1],
          [-100, 20],
          [0, 20],
        ],
        '230\n-1\n',
      ),
    ),
  );
  expect(r.mm2).toEqual([expect.closeTo(2000 + 50 * Math.PI, 6)]);
});

test('notes are skipped and named, no unit is told', () => {
  const r = opened(file(box + '0\nTEXT\n1\nPart A\n', ''));
  expect(r.skipped).toEqual(['TEXT']);
  expect(r.unitGuessed).toBe(true);
});

test('what cannot be used is refused by name', () => {
  expect(readDxf(file(`${box}0\nSPLINE\n70\n8\n`))).toEqual({ ok: false, reason: 'shape', name: 'SPLINE' });
  expect(readDxf(file(`${box}0\nINSERT\n2\nBLOCK1\n`))).toEqual({
    ok: false,
    reason: 'shape',
    name: 'INSERT',
  });
  expect(readDxf(file(box.slice(0, -line(0, 20, 0, 0).length)))).toMatchObject({ reason: 'open' });
  expect(readDxf(file(''))).toEqual({ ok: false, reason: 'empty' });
  expect(readDxf('hello')).toEqual({ ok: false, reason: 'notDxf' });
  expect(readDxf('AutoCAD Binary DXF\r\n')).toEqual({ ok: false, reason: 'binary' });
  expect(
    readDxf(
      file(
        poly(1, [
          [0, 0],
          [10, 10],
          [10, 0],
          [0, 10],
        ]),
      ),
    ),
  ).toEqual({ ok: false, reason: 'crosses' });
  expect(
    readDxf(
      file(
        poly(1, [
          [0, 0],
          [30000, 0],
          [0, 10],
        ]),
      ),
    ),
  ).toEqual({ ok: false, reason: 'tooBig' });
  expect(readDxf(file(line(0, 0, Number.NaN, 1)))).toEqual({ ok: false, reason: 'notDxf' });
});
