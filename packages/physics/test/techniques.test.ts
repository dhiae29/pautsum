import {
  alongWeld,
  defaultProject,
  fromTemplate,
  newFlaw,
  newGroup,
  withKind,
  withPart,
  type Flaw,
  type Group,
  type Project,
  type Wedge,
} from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import {
  groupSignals,
  heights,
  layerTime,
  leastLayer,
  passCurve,
  placesOf,
  planGroup,
  reviewSetup,
  scansOf,
  screenOf,
  signalAt,
  surfaceSpeed,
  tipTime,
  wallNumbers,
  waterSpeed,
  type Beam,
  type GroupSignals,
  type Sheet,
} from '../src/index.ts';

vi.setConfig({ testTimeout: 60_000 });
const mm = (v: number) => v / 1000;

const signalsOf = (p: Project, i = 0): GroupSignals => {
  const s = groupSignals(p, i);
  if (typeof s === 'string') throw new Error(s);
  return s;
};
/** Highest point of a sheet between two sound paths: height and path. */
function top(
  { re, im }: { re: Float32Array; im: Float32Array },
  s: GroupSignals,
  beam = 0,
  from = 0,
  to = 9,
) {
  let best = { h: 0, path: 0 };
  for (let k = 0; k < s.samples; k++) {
    const path = (k * s.dt * s.c) / 2;
    const h = Math.hypot(re[beam * s.samples + k] as number, im[beam * s.samples + k] as number);
    if (path >= from && path <= to && h > best.h) best = { h, path };
  }
  return best;
}

it('water: 1482.38 m/s at 20 °C, highest near 74 °C, nothing outside 0 to 95 °C', () => {
  expect(waterSpeed(20)).toBeCloseTo(1482.38, 2);
  expect(waterSpeed(0)).toBeCloseTo(1402.385, 3);
  expect(waterSpeed(74) as number).toBeGreaterThan(waterSpeed(70) as number);
  expect(waterSpeed(74) as number).toBeGreaterThan(waterSpeed(78) as number);
  expect(waterSpeed(96)).toBeNull();
});

it('surface wave: the exact roots for Poisson 0 and 1/4', () => {
  // cL² = 3 cT²: c² = (2 - 2 / sqrt 3) cT². cL² = 2 cT²: c² = (3 - sqrt 5) cT².
  expect(surfaceSpeed({ cL: 3000 * Math.sqrt(3), cT: 3000 })).toBeCloseTo(
    3000 * Math.sqrt(2 - 2 / Math.sqrt(3)),
    6,
  );
  expect(surfaceSpeed({ cL: 3000 * Math.SQRT2, cT: 3000 })).toBeCloseTo(
    3000 * Math.sqrt(3 - Math.sqrt(5)),
    6,
  );
});

it('a layer: second echo after 2 w / c, and the least length for a wall', () => {
  expect(layerTime(mm(20), 1482)).toBeCloseTo(0.04 / 1482, 15);
  // 20 mm steel at 5920: 6.757 us there and back. Water needs 5.005 mm for that.
  expect(leastLayer(mm(20), 1480, 5920)).toBeCloseTo(mm(5), 12);
});

/** A probe over water: straight down on the plain plate of 10 mm. */
const wet = (path: number): Project => {
  const p = fromTemplate('corrosion', 'T');
  const g = p.groups[0] as Group;
  const wedge = {
    ...(fromTemplate('plate', 'T').groups[0]?.wedge as Wedge),
    wave: 'L',
    nominal: 0,
    angle: 0,
    velocity: 1482,
    height: path,
    front: mm(38),
    length: mm(40),
  } as Wedge;
  return { ...p, groups: [{ ...g, wedge, offset: mm(-19) - mm(0) }] };
};

it('immersion: the wall reads 10 mm through 20 mm of water, and too little water is said', () => {
  const p = { ...wet(mm(20)), flaws: [] };
  const [group, plan] = [p.groups[0] as Group, planGroup(p, p.groups[0] as Group)];
  expect((plan.beams[0] as Beam).wedgePath).toBeCloseTo(mm(20), 9);
  const s = signalsOf(p);
  const { wall } = scansOf(screenOf(p, group, s), group, plan, placesOf(p), 0);
  const { least, most } = wallNumbers(wall as Float32Array, s.beams, 0);
  expect(Math.abs((least?.wall ?? 0) - mm(10))).toBeLessThan(0.1e-3);
  expect(Math.abs(most - mm(10))).toBeLessThan(0.1e-3);
  const note = (q: Project) =>
    reviewSetup(q, [planGroup(q, q.groups[0] as Group)]).find((n) => n.code === 'layerShort');
  expect(note(p)).toBeUndefined();
  const c = p.material.cL as number;
  expect(note(wet(mm(2)))).toMatchObject({ least: expect.closeTo((mm(10) * 1482) / c, 9) });
});

/** Two round probes, one on each side of a plate of 40 mm. */
const facing = (flaw?: Partial<Flaw>): Project => {
  const shaft = fromTemplate('shaft', 'T');
  const base = fromTemplate('corrosion', 'T');
  const probe = shaft.groups[0]?.probe ?? null;
  const d = probe?.diameter as number;
  const group: Group = {
    ...withKind(newGroup('1', probe), 'through'),
    wave: 'L',
    angle: 0,
    offset: -d / 2,
    look: 'across',
  };
  const p = {
    ...base,
    part: { kind: 'plain-plate', thickness: mm(40), width: mm(300) } as Project['part'],
    groups: [group],
    flaws: [],
  };
  return flaw ? { ...p, flaws: [{ ...newFlaw(p, 'lamination', 'A'), ...flaw }] } : p;
};

it('through-transmission: one way through the wall, and flaws take away what they cover', () => {
  const clear = facing();
  const plan = planGroup(clear, clear.groups[0] as Group);
  expect(plan.beams.map((b) => b.entry)).toEqual([
    [expect.closeTo(0, 9), 0],
    [expect.closeTo(0, 9), expect.closeTo(mm(40), 9)],
  ]);
  const s = signalsOf(clear);
  const direct = top(s.walls, s);
  // The path is half of all the way: 20 mm for a wall of 40 mm.
  expect(Math.abs(direct.path - mm(20))).toBeLessThan(0.1e-3);
  /** What is left beside the middle of a flaw, against no flaw. */
  const left = (f: Partial<Flaw>) => {
    const p = facing(f);
    const now = signalsOf(p);
    const screen = screenOf({ ...p, signal: { ...p.signal, noise: 120 } }, p.groups[0] as Group, now);
    const none = screenOf({ ...clear, signal: { ...clear.signal, noise: 120 } }, clear.groups[0] as Group, s);
    const middle = (placesOf(p) - 1) / 2;
    const high = (x: typeof screen) => Math.max(...heights(signalAt(x, 0, middle)));
    return high(screen) / high(none);
  };
  // Far larger than the beam: nothing comes through. Its edge in the middle of the beam: half of it, -6 dB.
  expect(left({ x: 0, z: mm(20), width: mm(90), length: mm(200) })).toBeLessThan(0.05);
  expect(left({ x: mm(45), z: mm(20), width: mm(90), length: mm(200) })).toBeCloseTo(0.5, 1);
  // The same half for a flaw at another depth.
  expect(left({ x: mm(45), z: mm(12), width: mm(90), length: mm(200) })).toBeCloseTo(0.5, 1);
  expect(left({ x: 0, z: mm(20), width: mm(1), length: mm(1) })).toBeGreaterThan(0.95);
});

it('surface and creeping waves: straight along the surface at their own speed, up to the weld cap', () => {
  const p = defaultProject('T');
  const probe = fromTemplate('shaft', 'T').groups[0]?.probe ?? null;
  const g: Group = { ...withKind(newGroup('1', probe), 'surface'), wave: 'T', offset: mm(60) };
  const plan = planGroup(p, g);
  const { cL, cT } = p.material as { cL: number; cT: number };
  expect(plan.c).toBeCloseTo(surfaceSpeed({ cL, cT }), 9);
  const [leg] = (plan.beams[0] as Beam).legs;
  expect(leg?.a[0]).toBeCloseTo(mm(-60), 9);
  expect(leg?.b[1]).toBeCloseTo(0, 9);
  // The cap of the first weld begins where its groove ends on top.
  const cap = (leg?.b[0] as number) * 1000;
  expect(cap).toBeLessThan(-5);
  expect(cap).toBeGreaterThan(-20);
  expect(planGroup(p, { ...g, wave: 'L' }).c).toBe(cL);
  expect(groupSignals({ ...p, groups: [g] }, 0)).toBe('kind');
});

it('TOFD with two arrays: both tips of a crack at the times by hand', () => {
  const base = fromTemplate('tofd', 'T');
  const pa = fromTemplate('plate', 'T').groups[0] as Group;
  const group: Group = {
    ...withKind(pa, 'tofd'),
    first: 25,
    active: 16,
    angle: 60,
    offset: 0,
    pcs: mm(130),
  };
  const crack = {
    ...newFlaw(base, 'crack', 'A'),
    x: 0,
    z: mm(22),
    height: mm(10),
    angle: 90,
    length: mm(60),
  };
  const p: Project = { ...base, groups: [group], flaws: [crack] };
  const plan = planGroup(p, group);
  expect(plan.trouble).toEqual([]);
  expect(plan.beams.map((b) => [b.angle, b.elements])).toEqual([
    [60, [25, 40]],
    [60, [25, 40]],
  ]);
  const [a, b] = plan.beams as [Beam, Beam];
  expect(b.s - a.s).toBeCloseTo(mm(130), 9);
  const s = signalsOf(p);
  const pair = { pcs: mm(130), c: s.c };
  for (const z of [17, 27]) {
    const path = (tipTime(pair, mm(z)) * s.c) / 2;
    const found = top(
      (s.flaws[0] as GroupSignals['flaws'][number]).sheet,
      s,
      0,
      path - mm(1.2),
      path + mm(1.2),
    );
    expect(Math.abs(found.path - path)).toBeLessThan(0.3e-3);
  }
});

it('along the weld: the transverse crack gives its corner echo where the mirror puts it', () => {
  const base = fromTemplate('plate', 'T');
  const g = base.groups[0] as Group;
  // A crack across the weld, 6 mm high, open at the back wall of 20 mm.
  const flaw = {
    ...newFlaw(base, 'transverse', 'A'),
    x: 0,
    y: mm(-15),
    z: mm(17),
    height: mm(6),
    width: mm(8),
  };
  const across: Project = { ...base, groups: [g], flaws: [flaw] };
  const p: Project = { ...across, groups: [{ ...g, look: 'along' }] };
  const seen = alongWeld(p);
  expect(alongWeld(p)).toBe(seen);
  expect(seen.flaws[0]).toMatchObject({
    kind: 'crack',
    x: mm(-15),
    y: 0,
    angle: 90,
    height: mm(6),
    length: mm(8),
  });
  const sheet = (q: Project) => {
    const s = signalsOf(q);
    return { s, sheet: (s.flaws[0] as GroupSignals['flaws'][number]).sheet };
  };
  const flat = sheet(across);
  expect(Math.max(...flat.sheet.re.map(Math.abs))).toBe(0);
  const now = sheet(p);
  const plan = planGroup(p, p.groups[0] as Group);
  // The corner of crack and back wall sends back every beam that comes to it: path = hypot(way across, wall).
  const beam = plan.beams.reduce(
    (best, b, i) => {
      const miss = Math.abs(b.entry[0] + mm(20) * Math.tan((b.angle * Math.PI) / 180) - mm(-15));
      return miss < best.miss ? { i, miss } : best;
    },
    { i: 0, miss: 9 },
  );
  expect(beam.miss).toBeLessThan(mm(1));
  const path = Math.hypot(mm(-15) - (plan.beams[beam.i] as Beam).entry[0], mm(20));
  expect(Math.abs(top(now.sheet, now.s, beam.i).path - path)).toBeLessThan(0.5e-3);
});

it('along the weld: the same echo as from an upright crack in a plate without a weld', () => {
  const along = fromTemplate('along', 'T');
  const base = withPart(along, 'plain-plate');
  const [group, across] = [along.groups[0] as Group, along.flaws[0] as Flaw];
  const crack = { ...across, kind: 'crack' as const, angle: 90, length: across.width };
  const a = signalsOf(along);
  const b = signalsOf({ ...base, groups: [{ ...group, look: 'across' }], flaws: [crack] });
  const high = (s: GroupSignals, i: number) => top((s.flaws[0] as (typeof s.flaws)[number]).sheet, s, i).h;
  for (let i = 0; i < a.beams; i += 5) expect(high(a, i) / high(b, i)).toBeCloseTo(1, 6);
  // The corner echo at 45 degrees stands over the reference hole.
  const screen = screenOf(along, group, a);
  expect(Math.max(...heights(signalAt(screen, 5, (placesOf(along) - 1) / 2)))).toBeGreaterThan(80);
});

it('along the weld needs a butt weld or a plain wall', () => {
  const bolt = fromTemplate('bolt', 'T');
  expect(planGroup(bolt, { ...(bolt.groups[0] as Group), look: 'along' }).trouble).toEqual([
    { code: 'notAlong' },
  ]);
});

it('parallel TOFD: the tip follows its curve by hand, lowest over the flaw', () => {
  const base = fromTemplate('tofd', 'T');
  const first = base.groups.find((g) => g.kind === 'tofd') as Group;
  const crack = {
    ...newFlaw(base, 'crack', 'A'),
    x: mm(4),
    z: mm(22),
    height: mm(10),
    angle: 90,
    length: mm(60),
  };
  const group: Group = { ...first, scan: 'beam', offset: 0 };
  const signal = { ...base.signal, length: mm(40), step: mm(2) };
  const p: Project = { ...base, groups: [group], flaws: [crack], signal };
  const s = signalsOf(p);
  const { each } = s.flaws[0] as GroupSignals['flaws'][number];
  expect(each).toHaveLength(placesOf(p));
  const half = group.pcs / 2;
  // The pair stands at y: half of the way from one probe over the upper tip to the other.
  const by = (y: number) => (Math.hypot(half + mm(4) - y, mm(17)) + Math.hypot(half - mm(4) + y, mm(17))) / 2;
  for (const y of [-16, -6, 0, 4, 14]) {
    const sheet = (each as Sheet[])[(y + 20) / 2] as Sheet;
    const path = by(mm(y));
    expect(passCurve(half, mm(17), mm(y - 4))).toBeCloseTo(path, 12);
    expect(Math.abs(top(sheet, s, 0, path - mm(1), path + mm(1)).path - path)).toBeLessThan(0.3e-3);
  }
});

it('lateral wave taken off: what is the same everywhere goes, a short flaw and the back wall stay', () => {
  const base = fromTemplate('tofd', 'T');
  const flaw = { ...newFlaw(base, 'crack', 'A'), x: 0, y: 0, z: mm(20), height: mm(6), length: mm(6) };
  const p: Project = {
    ...base,
    groups: base.groups.filter((g) => g.kind === 'tofd'),
    signal: { ...base.signal, noise: 120, length: mm(200), step: mm(1) },
    flaws: [flaw],
  };
  const s = signalsOf(p);
  const group = p.groups[0] as Group;
  const [shown, off] = (['shown', 'removed'] as const).map((lateral) =>
    screenOf(p, { ...group, lateral }, s),
  );
  const wall = 'thickness' in p.part ? p.part.thickness : 0;
  /** Highest point within 1 mm of the path of an echo from this depth, at a place. */
  const high = (x: typeof shown, place: number, z: number) => {
    const h = heights(signalAt(x as NonNullable<typeof x>, 0, place));
    const k = (by: number) => Math.round((2 * (Math.hypot(group.pcs / 2, z) + by)) / s.c / s.dt);
    return Math.max(...h.subarray(k(mm(-1)), k(mm(1))));
  };
  // Far from the flaw the lateral wave is gone. The upper tip and the back wall stay.
  expect(high(shown, 5, 0)).toBeGreaterThan(1);
  expect(high(off, 5, 0)).toBeLessThan(0.1 * high(shown, 5, 0));
  expect(high(off, 100, mm(17)) / high(shown, 100, mm(17))).toBeGreaterThan(0.8);
  expect(high(off, 5, wall)).toBeCloseTo(high(shown, 5, wall), 6);
});

it('scan along the weld: the corner of a transverse crack comes nearer step by step', () => {
  const base = fromTemplate('plate', 'T');
  const array = base.groups[0] as Group;
  const flaw = { ...newFlaw(base, 'transverse', 'A'), x: 0, y: 0, z: mm(17), height: mm(6), width: mm(8) };
  const group: Group = {
    ...withKind(array, 'single'),
    look: 'along',
    scan: 'beam',
    angle: 60,
    first: 25,
    active: 16,
  };
  const p: Project = {
    ...base,
    groups: [group],
    flaws: [flaw],
    signal: { ...base.signal, length: mm(120), step: mm(2) },
  };
  const s = signalsOf(p);
  const plan = planGroup(p, group);
  const { each } = s.flaws[0] as GroupSignals['flaws'][number];
  const entry = (plan.beams[0] as Beam).entry[0];
  // The beam at 60 degrees meets the corner when it stands 20 tan 60 before it. There the echo is the highest.
  const line = (each as Sheet[]).map((x) => top(x, s));
  const best = line.reduce((b, x, i) => (x.h > (line[b]?.h ?? 0) ? i : b), 0);
  const away = 0 - (entry + mm(2 * best - 60));
  expect(Math.abs(away - mm(20) * Math.tan(Math.PI / 3))).toBeLessThan(mm(4));
  expect(Math.abs((line[best]?.path ?? 0) - Math.hypot(away, mm(20)))).toBeLessThan(0.5e-3);
});
