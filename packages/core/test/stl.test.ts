import { expect, test } from 'vitest';
import { area, defaultProject, findProblem, sectionOf, type Project } from '../src/index.ts';
import { cutStl, readStl, type Axis, type Mesh } from '../src/stl.ts';

type V3 = [number, number, number];
type Triangle = [V3, V3, V3];
const binary = (mesh: Triangle[], head = '') => {
  const data = new DataView(new ArrayBuffer(84 + 50 * mesh.length));
  [...head].forEach((c, i) => data.setUint8(i, c.charCodeAt(0)));
  data.setUint32(80, mesh.length, true);
  mesh.forEach((t, i) =>
    t.forEach((p, j) => p.forEach((v, q) => data.setFloat32(96 + i * 50 + j * 12 + q * 4, v, true))),
  );
  return data.buffer;
};
const text = (mesh: Triangle[]) =>
  new TextEncoder().encode(
    `solid part\n${mesh
      .map(
        (t) =>
          `facet normal 0 0 0\nouter loop\n${t.map((p) => `vertex ${p.join(' ')}\n`).join('')}endloop\nendfacet\n`,
      )
      .join('')}endsolid part\n`,
  ).buffer;
/** Walls round an outline in x and z, from y = 0 to y = 100. Every wall is two triangles. */
const walls = (outline: [number, number][]) =>
  outline.flatMap(([x, z], i): Triangle[] => {
    const [u, w] = outline[(i + 1) % outline.length] as [number, number];
    return [
      [
        [x, 0, z],
        [x, 100, z],
        [u, 0, w],
      ],
      [
        [u, 0, w],
        [x, 100, z],
        [u, 100, w],
      ],
    ];
  });
const box = (x1: number, x2: number, z1: number, z2: number): [number, number][] => [
  [x1, z1],
  [x2, z1],
  [x2, z2],
  [x1, z2],
];
const read = (data: ArrayBuffer): Mesh => {
  const m = readStl(data);
  if (typeof m === 'string') throw new Error(m);
  return m;
};
const cut = (m: Mesh, at = 40, across: Axis = 1, up: Axis = 2) => {
  const c = cutStl(m, across, up, at, 1e-3);
  if (!c.ok) throw new Error(c.reason);
  const project: Project = { ...defaultProject('T'), part: c.part, weld: null };
  expect(findProblem(project)).toBeNull();
  return { loops: c.part.loops, mm2: sectionOf(project).solids.map((s) => area(s) * 1e6) };
};

test('STL1: a round bar of 64 sides has the area of its polygon', () => {
  const rim = Array.from({ length: 64 }, (_, i): [number, number] => {
    const a = (2 * Math.PI * i) / 64;
    return [10 * Math.cos(a), 10 * Math.sin(a)];
  });
  const { loops, mm2 } = cut(read(binary(walls(rim))));
  expect(loops[0]).toHaveLength(64);
  expect(mm2[0]).toBeCloseTo(32 * 100 * Math.sin((2 * Math.PI) / 64), 2);
});

test('a block with a hole, binary or text, gives two outlines with four corners each', () => {
  const mesh = [...walls(box(0, 100, 0, 20)), ...walls(box(40, 60, 5, 15))];
  // Some programs write "solid" at the start of a binary file too.
  for (const data of [binary(mesh), binary(mesh, 'solid x'), text(mesh)]) {
    const { loops } = cut(read(data));
    // The two triangles of a wall give two lines that go straight on. They are one.
    expect(loops.map((l) => l.length)).toEqual([4, 4]);
    // Middle at x = 0, top at depth 0.
    expect(Math.min(...(loops[0] ?? []).map((c) => c[1]))).toBeCloseTo(0, 9);
    expect(Math.max(...(loops[0] ?? []).map((c) => c[0]))).toBeCloseTo(0.05, 9);
  }
});

test('up on the part is up on the drawing', () => {
  // Narrow at the top (z = 20).
  const wedge: [number, number][] = [
    [0, 0],
    [100, 0],
    [60, 20],
    [40, 20],
  ];
  const { loops } = cut(read(binary(walls(wedge))));
  const wide = (z: number) => {
    const x = (loops[0] ?? []).filter((c) => Math.abs(c[1] - z) < 1e-9).map((c) => c[0]);
    return Math.max(...x) - Math.min(...x);
  };
  expect(wide(0)).toBeCloseTo(0.02, 6);
  expect(wide(0.02)).toBeCloseTo(0.1, 6);
});

test('a plane right through corners of the mesh still gives a closed outline', () => {
  expect(cut(read(binary(walls(box(0, 100, 0, 20)))), 0.0001).mm2[0]).toBeCloseTo(2000, 2);
  const m = read(binary([...walls(box(0, 100, 0, 20))].flatMap(split)));
  expect(cut(m, 50).mm2[0]).toBeCloseTo(2000, 2);
});
/** Every triangle in four, with corners at half height. */
const split = ([a, b, c]: Triangle): Triangle[] => {
  const half = (p: V3, q: V3): V3 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  const [d, e, f] = [half(a, b), half(b, c), half(c, a)];
  return [
    [a, d, f],
    [d, b, e],
    [f, e, c],
    [d, e, f],
  ];
};

test('files and cuts that cannot be used say why', () => {
  expect(readStl(new TextEncoder().encode('hello there').buffer)).toBe('notStl');
  expect(readStl(new ArrayBuffer(10))).toBe('notStl');
  expect(readStl(binary([]))).toBe('notStl');
  expect(
    readStl(
      binary(
        walls([
          [NaN, 0],
          [1, 0],
          [1, 1],
        ]),
      ),
    ),
  ).toBe('notStl');
  const m = read(binary(walls(box(0, 100, 0, 20))));
  expect(cutStl(m, 1, 2, 500, 1e-3)).toEqual({ ok: false, reason: 'empty' });
  expect(cutStl(m, 1, 2, 40, 1)).toEqual({ ok: false, reason: 'tooBig' });
  // One wall is missing.
  expect(cutStl(read(binary(walls(box(0, 100, 0, 20)).slice(2))), 1, 2, 40, 1e-3)).toEqual({
    ok: false,
    reason: 'open',
  });
});
