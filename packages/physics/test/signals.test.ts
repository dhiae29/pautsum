import {
  fromTemplate,
  LIBRARY,
  newFlaw,
  newGroup,
  withWeld,
  type Flaw,
  type Group,
  type Probe,
  type Project,
  type TemplateName,
  type Weld,
} from '@ultrasim/core';
import { describe, expect, it, vi } from 'vitest';
import {
  beamField,
  depthAt,
  gatesOf,
  groupSignals,
  halfDrop,
  heights,
  holesOn,
  planGroup,
  placeOn,
  placesOf,
  prepareGroup,
  readGate,
  reviewFlaws,
  scansOf,
  screenOf,
  signalAt,
  type Beam,
  type GroupSignals,
} from '../src/index.ts';

vi.setConfig({ testTimeout: 60_000 });

const dB = (a: number, b: number) => 20 * Math.log10(a / b);

/** One group of a template on a plate of any thickness, with a weld that is ground flush. */
function job(template: TemplateName, group: number, thickness: number, flaws: Partial<Flaw>[], values = {}) {
  const p = fromTemplate(template, 'T');
  const g = { ...(p.groups[group] as Group), ...values };
  const flat: Project = {
    ...p,
    part: { ...p.part, thickness } as Project['part'],
    weld: p.weld && ({ ...p.weld, capHeight: 0, rootHeight: 0 } as Weld),
    groups: [g],
    signal: { ...p.signal, noise: 100 },
  };
  return { ...flat, flaws: flaws.map((f, i) => ({ ...newFlaw(flat, f.kind ?? 'crack', `${i}`), ...f })) };
}
const signalsOf = (p: Project) => {
  const s = groupSignals(p, 0);
  if (typeof s === 'string') throw new Error(s);
  return s;
};
const screen = (p: Project, s: GroupSignals) => screenOf(p, p.groups[0] as Group, s);
const highest = (v: ArrayLike<number>) => Array.from(v).reduce((a, b) => Math.max(a, b), 0);

describe('gain', () => {
  // Beam 10 of the plate template goes at 55 degrees. Holes lie on it at 40 and 70 mm of sound path.
  const base = job('plate', 0, 0.08, []);
  const beam = planGroup(base, base.groups[0] as Group).beams[10] as Beam;
  const hole = (path: number) => {
    const { x, z } = placeOn(beam, path + 1.5e-3) as { x: number; z: number };
    return { kind: 'hole', x, z, diameter: 3e-3, length: 0.3 } as const;
  };
  const p = job('plate', 0, 0.08, [hole(0.04), hole(0.07)]);
  const s = signalsOf(p);
  const middle = (placesOf(p) - 1) / 2;
  const peak = (project: Project, from: number, to: number) => {
    const h = heights(signalAt(screen(project, s), 10, middle));
    return readGate({ name: 'A', from, to, level: 10 }, h, s.dt, s.c);
  };
  it('the reference hole in the part stands at 80 % at the reference path', () => {
    const got = peak({ ...p, signal: { ...p.signal, correction: 'none' } }, 0.035, 0.045);
    expect(Math.abs(dB(got?.height ?? 0, 80))).toBeLessThan(0.5);
    expect(Math.abs((got?.path ?? 0) - 0.04)).toBeLessThan(0.2e-3);
  });
  it('TCG brings the same hole to 80 % at another path', () => {
    expect(Math.abs(dB(peak(p, 0.035, 0.045)?.height ?? 0, 80))).toBeLessThan(0.5);
    expect(Math.abs(dB(peak(p, 0.065, 0.075)?.height ?? 0, 80))).toBeLessThan(0.5);
    const without = peak({ ...p, signal: { ...p.signal, correction: 'none' } }, 0.065, 0.075);
    expect(without?.height).toBeLessThan(60);
  });
  it('6 dB more gain is twice the height', () => {
    const more = { ...p, groups: [{ ...(p.groups[0] as Group), gain: 20 * Math.log10(2) }] };
    expect((peak(more, 0.035, 0.045)?.height ?? 0) / (peak(p, 0.035, 0.045)?.height ?? 1)).toBeCloseTo(2, 4);
  });
  it('grain noise lies as far under the reference as the user asks', () => {
    const loud = { ...p, flaws: [], signal: { ...p.signal, correction: 'none' as const, noise: 20 } };
    const quiet = { ...s, flaws: [], walls: { re: s.walls.re.map(() => 0), im: s.walls.im.map(() => 0) } };
    const at = Math.round((2 * 0.04) / s.c / s.dt);
    let sum = 0;
    let n = 0;
    for (let place = 0; place < placesOf(p); place++)
      for (let b = 5; b < 16; b++) {
        const { re, im } = signalAt(screen(loud, quiet), b, place);
        for (let k = at - 5; k <= at + 5; k++, n++) sum += (re[k] as number) ** 2 + (im[k] as number) ** 2;
      }
    expect(Math.abs(dB(Math.sqrt(sum / n), 8))).toBeLessThan(1);
  });
});

it('6 dB drop finds the length of a flaw that is wider than the beam, within 1 mm', () => {
  const p = job('plate', 0, 0.02, [{ kind: 'fusion', z: 0.01, height: 0.004, length: 0.04, y: 0.005 }]);
  const s = signalsOf(p);
  const places = placesOf(p);
  const group = { ...(p.groups[0] as Group), gateAFrom: 0.05, gateATo: 0.066 };
  const { top: map } = scansOf(screen(p, s), group, planGroup(p, group), places, 160);
  const best = Array.from({ length: s.beams }, (_, b) =>
    highest(Array.from({ length: places }, (_, k) => map[k * s.beams + b] as number)),
  );
  const b = best.indexOf(highest(best));
  const line = Array.from({ length: places }, (_, k) => map[k * s.beams + b] as number);
  const found = halfDrop(line, p.signal.step, 10);
  expect(Math.abs((found?.length ?? 0) - 0.04)).toBeLessThan(1e-3);
  expect(Math.abs(((found?.from ?? 0) + (found?.to ?? 0)) / 2 - 0.005)).toBeLessThan(0.5e-3);
});

it('6 dB drop measures one flaw, also when it waves or when there is another one', () => {
  const step = 1e-3;
  /** Heights at 101 places. Each flaw: first and last place, and its height. */
  const line = (...flaws: [number, number, number][]) =>
    Array.from({ length: 101 }, (_, i) => flaws.find(([a, b]) => i >= a && i <= b)?.[2] ?? 2);
  const alone = halfDrop(line([20, 30, 90]), step, 40);
  expect(alone?.length).toBeCloseTo(0.011, 3);
  // Another flaw, 30 mm further.
  expect(halfDrop(line([20, 30, 90], [60, 70, 80]), step, 40)).toEqual(alone);
  // The echo falls to 40 % of its top in the middle of the flaw.
  expect(halfDrop(line([20, 30, 90], [31, 33, 36], [34, 44, 80]), step, 40)?.length).toBeCloseTo(0.025, 3);
  // It goes on past the end of the scan.
  expect(halfDrop(line([0, 30, 90]), step, 40)).toBeNull();
});

it('D-scan shows a flaw at its own depth and place', () => {
  const p = job('plate', 0, 0.02, [{ kind: 'fusion', z: 0.01, height: 0.004, length: 0.01, y: 0.02 }]);
  const places = placesOf(p);
  const group = p.groups[0] as Group;
  const { side, depths } = scansOf(screen(p, signalsOf(p)), group, planGroup(p, group), places, 160);
  expect(depths).toMatchObject({ from: expect.closeTo(0, 6), to: expect.closeTo(0.02, 6), rows: 160 });
  // Away from the walls, where corners of the weld answer too.
  const inside = side.map((h, i) => (i % 160 > 24 && i % 160 < 136 ? h : 0));
  const i = inside.indexOf(highest(inside));
  expect(Math.abs(((i % 160) / 160) * 0.02 - 0.01)).toBeLessThan(1.5e-3);
  expect(Math.abs((Math.floor(i / 160) - (places - 1) / 2) * p.signal.step - 0.02)).toBeLessThan(5e-3);
});

it('TOFD: tips give the depth and have opposite phase, and the lateral wave comes first', () => {
  const p = job('tofd', 2, 0.04, [{ z: 0.02, height: 0.01, length: 0.02 }]);
  const s = signalsOf(p);
  const g = p.groups[0] as Group;
  expect(s.lateral).toBe('flat');
  const h = g.pcs / 2;
  const pathOf = (depth: number) => Math.hypot(h, depth);
  const echo = ({ re, im }: { re: Float32Array; im: Float32Array }, depth: number) => {
    const line = heights({ re, im });
    const want = pathOf(depth);
    const got = readGate({ name: 'A', from: want - 1e-3, to: want + 1e-3, level: 1 }, line, s.dt, s.c);
    const k = Math.round((2 * (got?.path ?? 0)) / s.c / s.dt);
    const phase = Math.atan2(im[k] as number, re[k] as number) - (2 * Math.PI * s.f0 * 2 * want) / s.c;
    return { height: got?.height ?? 0, path: got?.path ?? 0, phase };
  };
  const tips = s.flaws[0]?.sheet as GroupSignals['walls'];
  const [upper, lower] = [echo(tips, 0.015), echo(tips, 0.025)];
  const [lateral, wall] = [echo(s.walls, 0), echo(s.walls, 0.04)];
  const turned = (a: number, b: number) => {
    const d = (((a - b) * 180) / Math.PI) % 360;
    return Math.abs(((d + 540) % 360) - 180);
  };
  expect(turned(upper.phase, lower.phase)).toBeGreaterThan(160);
  expect(turned(upper.phase, wall.phase)).toBeLessThan(60);
  expect(turned(lower.phase, wall.phase)).toBeGreaterThan(120);
  expect(turned(lateral.phase, wall.phase)).toBeGreaterThan(80);
  const pair = { pcs: g.pcs, c: s.c };
  expect(Math.abs(depthAt(pair, (2 * upper.path) / s.c) - 0.015)).toBeLessThan(0.3e-3);
  expect(Math.abs(depthAt(pair, (2 * lower.path) / s.c) - 0.025)).toBeLessThan(0.3e-3);
  for (const weak of [upper, lower, lateral]) expect(dB(weak.height, wall.height)).toBeLessThan(-8);
});

it('gates A and B follow the echo in gate I', () => {
  const g = { ...(fromTemplate('bolt', 'T').groups[0] as Group), gateAFrom: 0.01, gateATo: 0.02 };
  const dt = 1e-8;
  const c = 6000;
  // One echo at 30 mm: sample 1000.
  const line = Array.from({ length: 3000 }, (_, k) => 90 * Math.exp(-(((k - 1000) / 10) ** 2)));
  expect(gatesOf(g, undefined, line, dt, c)).toEqual([
    expect.objectContaining({ name: 'A', from: 0.01, to: 0.02 }),
  ]);
  const follow = { ...g, gateIFrom: 0.02, gateITo: 0.04, gateILevel: 45 };
  const a = gatesOf(follow, undefined, line, dt, c).find((x) => x.name === 'A');
  // It reaches half at 8.3 samples before the top.
  expect(a?.from).toBeCloseTo(0.01 + (992 * dt * c) / 2, 9);
  expect(readGate({ name: 'A', from: 0.029, to: 0.031, level: 50 }, line, dt, c)).toMatchObject({
    over: true,
    path: expect.closeTo(0.03, 6),
  });
});

it('warns about a flaw outside the part and about one that is too small for the model', () => {
  const p = job('plate', 0, 0.02, [
    { kind: 'crack', z: 0.05 },
    { kind: 'crack', z: 0.01, height: 0.0005, length: 0.0005 },
    { kind: 'crack', z: 0.01, height: 0.01, length: 0.01 },
    // A hole has an exact answer for every size.
    { kind: 'hole', z: 0.01, diameter: 0.0005 },
  ]);
  // k a = 10: 10 x 3240 m/s / (pi x 5 MHz) = 2.063 mm.
  expect(reviewFlaws(p)).toEqual([
    { flaw: 0, code: 'flawOutside' },
    { flaw: 1, code: 'flawSmall', least: expect.closeTo(0.0020626, 6) },
  ]);
});

it('says why there are no signals', () => {
  const p = job('plate', 0, 0.02, []);
  const g = p.groups[0] as Group;
  // A turned beam has echoes, but not together with dynamic focusing.
  expect(groupSignals({ ...p, groups: [{ ...g, skew: 10, receive: 'depth' }] }, 0)).toBe('skew');
  expect(groupSignals({ ...p, material: { ...p.material, density: null } }, 0)).toBe('noDensity');
});

it('no signal for a 5 MHz or 15 MHz probe is lost in numbers that are too large', () => {
  for (const [frequency, hole] of [
    [5e6, 6e-3],
    [15e6, 3e-3],
  ] as const) {
    const p = job('plate', 0, 0.02, [{ kind: 'hole', z: 0.01, diameter: 5e-3 }]);
    const g = p.groups[0] as Group;
    const s = signalsOf({
      ...p,
      signal: { ...p.signal, hole },
      groups: [{ ...g, probe: { ...(g.probe as Probe), frequency } }],
    });
    for (const values of [s.hole, s.walls.re, ...s.flaws.map((f) => f.sheet.re)])
      expect(values.every(Number.isFinite)).toBe(true);
  }
});

describe('beam field', () => {
  it('a beam that does not enter the part has none', () => {
    const p = job('plate', 0, 0.02, [], { offset: 0.2 });
    expect(planGroup(p, p.groups[0] as Group).beams[0]?.legs).toEqual([]);
    expect(beamField(p, 0, 0)).toBe('noBeams');
  });
  const round = job('bolt', 0, 0, []);
  it('a round probe is strongest at the end of its near field', () => {
    const f = beamField(round, 0, 4);
    if (typeof f === 'string') throw new Error(f);
    const d = (round.groups[0] as Group).probe?.diameter as number;
    const wave = 5920 / ((round.groups[0] as Group).probe?.frequency as number);
    expect(f.strongest / ((d * d - wave * wave) / 4 / wave)).toBeGreaterThan(0.9);
    expect(f.strongest / ((d * d - wave * wave) / 4 / wave)).toBeLessThan(1.1);
  });
  it('its edges far away open by 0.5145 wavelength / diameter', () => {
    const f = beamField(round, 0, 4);
    if (typeof f === 'string') throw new Error(f);
    const d = (round.groups[0] as Group).probe?.diameter as number;
    const wave = 5920 / ((round.groups[0] as Group).probe?.frequency as number);
    const last = f.edges.length - 3;
    const [a, b] = f.edges[last] as [readonly [number, number], readonly [number, number]];
    const half = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2;
    expect(half / (f.path[last] as number) / Math.tan(Math.asin((0.5145 * wave) / d))).toBeCloseTo(1, 1);
  });
});

it('every kind of flaw gives an echo, and every template gives numbers only', () => {
  const kinds = ['crack', 'fusion', 'penetration', 'notch', 'porosity', 'slag', 'hole', 'disc'] as const;
  const depth = { crack: 0.018, fusion: 0.01, porosity: 0.01, slag: 0.01, hole: 0.01, disc: 0.01 };
  const p = job(
    'plate',
    0,
    0.02,
    kinds.map((kind) => ({
      kind,
      angle: kind === 'disc' ? 60 : 90,
      ...(kind in depth ? { z: depth[kind as keyof typeof depth] } : {}),
    })),
  );
  const s = signalsOf(p);
  s.flaws.forEach(({ sheet }, i) => {
    const top = Math.max(highest(sheet.re), highest(sheet.im));
    expect(sheet.re.some(Number.isNaN), kinds[i]).toBe(false);
    // The disc faces the second leg. Pores are weak: small balls.
    expect(dB(top, s.reference), kinds[i]).toBeGreaterThan(-35);
    expect(dB(top, s.reference), kinds[i]).toBeLessThan(30);
  });
  for (const name of ['pipe', 'nozzle', 'bolt'] as const) {
    const q = fromTemplate(name, 'T');
    const r = signalsOf(q);
    expect(r.walls.re.some(Number.isNaN), name).toBe(false);
    expect(r.reference, name).toBeGreaterThan(0);
  }
});

it('tandem: two probes one behind the other see an upright crack that one probe hardly sees', () => {
  const round = LIBRARY.find((e) => e.record.name === 'Example probe 5 MHz 13 mm')?.record as Probe;
  const flaws = [{ kind: 'crack', x: 0, z: 0.02, height: 0.006, length: 0.02 }] as const;
  const make = (kind: Group['kind']) => {
    const g: Group = {
      ...newGroup('1', round),
      kind,
      angle: 45,
      depth: 0.02,
      offset: 0,
      legTo: 1,
      travel: 0,
    };
    const square = withWeld(job('plate', 0, 0.04, [...flaws]), 'square');
    const weld = { ...square.weld, capHeight: 0, rootHeight: 0, rootGap: 0 } as Weld;
    return { ...square, weld, groups: [g] };
  };
  const tandem = signalsOf(make('tandem'));
  const top = highest(heights(tandem.flaws[0]?.sheet as GroupSignals['walls']));
  expect(dB(top, tandem.reference)).toBeGreaterThan(-10);
  expect(tandem.filled).toContain('exitPoint');
  const p = make('conventional');
  const plan = planGroup(p, p.groups[0] as Group);
  // One probe at the place where its beam meets the middle of the crack.
  const beam = plan.beams[0] as Beam;
  const miss = (placeOn(beam, 0.02 * Math.SQRT2)?.x ?? 0) - 0;
  const q = { ...p, groups: [{ ...(p.groups[0] as Group), offset: miss }] };
  const one = signalsOf(q);
  const alone = highest(heights(one.flaws[0]?.sheet as GroupSignals['walls']));
  expect(dB(top / tandem.reference, alone / one.reference)).toBeGreaterThan(6);
});

it('a single hole on a beam is as high as the curve of the reference hole there', () => {
  const p = job('plate', 0, 0.08, []);
  const ready = prepareGroup(p, 0);
  if (typeof ready === 'string') throw new Error(ready);
  const holes = [0.02, 0.05].map((path) => ({ path, radius: p.signal.hole / 2 }));
  const all = holesOn(p, p.groups[0] as Group, ready.plan.c, holes, 0);
  if (typeof all === 'string') throw new Error(all);
  // The curve is a line in dB between nine places, so it may lie a little beside.
  holes.forEach(({ path }, i) =>
    expect(Math.abs(20 * Math.log10((all[0]?.[i] as number) / ready.hole(0, path)))).toBeLessThan(0.5),
  );
});

it('the reference hole stands where its echo is highest across the beam, at the same sound path', () => {
  const p = fromTemplate('plate', 'T');
  const group = { ...(p.groups[0] as Group), active: 28, first: 11, focusOn: 'depth', focus: 0.02 } as Group;
  const plan = planGroup(p, group);
  const radius = p.signal.hole / 2;
  for (const beam of [0, plan.beams.length - 1])
    for (const path of [0.015, 0.03, 0.05]) {
      const angle = ((plan.beams[beam] as Beam).angle * Math.PI) / 180;
      // The same search with every place typed: q metres across the beam.
      const holes = Array.from({ length: 33 }, (_, i) => (i - 16) * 0.25e-3).map((q) => ({
        path: path - q * Math.tan(angle),
        radius,
        aside: q / Math.cos(angle),
      }));
      const all = holesOn(p, group, plan.c, [{ path, radius }, ...holes], beam);
      if (typeof all === 'string') throw new Error(all);
      const [found, ...typed] = all[beam] as [number, ...number[]];
      expect(Math.abs(20 * Math.log10(found / Math.max(...typed))), `${beam} ${path}`).toBeLessThan(0.3);
    }
});
