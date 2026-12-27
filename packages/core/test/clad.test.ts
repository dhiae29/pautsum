import { expect, test } from 'vitest';
import { defaultProject, findProblem, readProject, sectionOf, withPart, type Project } from '../src/index.ts';

const clad = { thickness: 0.004, cL: 5790, cT: 3100, density: 7890 };
const plate: Project = { ...defaultProject('Clad'), clad };

test('the bond line lies the thickness of the clad above the inside of the wall', () => {
  const [bond] = sectionOf(plate).bond ?? [];
  expect(bond?.a[1]).toBeCloseTo(0.016, 12);
  expect(bond?.b[1]).toBeCloseTo(0.016, 12);
  expect(bond && bond.b[0] - bond.a[0]).toBeCloseTo(0.2, 12);
  expect(sectionOf({ ...plate, clad: null }).bond).toBeUndefined();
});

test('on a pipe cut across, the bond line is an arc inside the wall', () => {
  const pipe = { ...withPart(plate, 'pipe-long'), clad };
  const { od, thickness } = pipe.part as { od: number; thickness: number };
  const [bond] = sectionOf(pipe).bond ?? [];
  expect(bond && Math.hypot(bond.a[0], bond.a[1] - od / 2)).toBeCloseTo(od / 2 - thickness + 0.004, 12);
});

test('a layer that cannot be there is refused with its reason', () => {
  const why = (p: Project) => findProblem(p)?.code;
  expect(why(plate)).toBeUndefined();
  expect(why({ ...plate, clad: { ...clad, thickness: 0.02 } })).toBe('cladTooThick');
  expect(why({ ...plate, weld: { ...plate.weld, hiLo: 0.001 } as Project['weld'] })).toBe('cladStep');
  expect(why({ ...withPart(plate, 'taper'), clad })).toBe('cladPart');
  expect(withPart(plate, 'taper').clad).toBeNull();
});

test('a file from before the clad layer opens without one, and a new one keeps it', () => {
  const old = JSON.parse(JSON.stringify(plate));
  delete old.clad;
  const read = readProject(JSON.stringify({ ...old, version: 10 }));
  expect(read.ok && read.project.clad).toBeNull();
  const now = readProject(JSON.stringify(plate));
  expect(now.ok && now.project.clad).toEqual(clad);
});
