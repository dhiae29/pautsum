import {
  fromTemplate,
  newFlaw,
  OPEN_ACCESS,
  type Group,
  type Probe,
  type Project,
  type Wedge,
} from '@ultrasim/core';
import { describe, expect, it, test } from 'vitest';
import {
  addFlaws,
  arrayOf,
  coverageOf,
  emptyElements,
  filterAt,
  groupSignals,
  heights,
  missedOf,
  mostPace,
  mostPrf,
  pairAt,
  planGroup,
  reviewSetup,
  screenOf,
  shotsOf,
  signalAt,
  squareAt,
  stationsOf,
  weightsOf,
  type Coverage,
  type GroupPlan,
  type SetupNote,
} from '../src/index.ts';
import { bandOf, bandsFor } from '../src/signals/echo.ts';

const plate = fromTemplate('plate', 'T');
const both = fromTemplate('tofd', 'T');
const tofd: Project = { ...both, groups: both.groups.filter((g) => g.kind === 'tofd') };
const mm = (v: number) => v / 1000;
const plans = (p: Project) => p.groups.map((g) => planGroup(p, g));
const first = (p: Project, change: Partial<Group>): Project => ({
  ...p,
  groups: [{ ...(p.groups[0] as Group), ...change }],
});
const signal = (p: Project, change: Partial<Project['signal']>): Project => ({
  ...p,
  signal: { ...p.signal, ...change },
});
const notes = (p: Project) => reviewSetup(p, plans(p));
const find = <C extends SetupNote['code']>(p: Project, code: C) =>
  notes(p).find((n) => n.code === code) as Extract<SetupNote, { code: C }> | undefined;
const one = first(plate, {});
const wedge = one.groups[0]?.wedge as Wedge;
const f0 = one.groups[0]?.probe?.frequency as number;

describe('PRF and speed, by hand', () => {
  it('the shots of all groups, times the averages', () => {
    const beams = plans(plate).map((p) => p.beams.length);
    expect(shotsOf(plate, plans(plate))).toBe(beams.reduce((a, b) => a + b, 0));
    expect(shotsOf(signal(plate, { averages: 4 }), plans(plate))).toBe(4 * beams.reduce((a, b) => a + b, 0));
    // One pair of TOFD probes: one shot.
    expect(shotsOf(tofd, plans(tofd))).toBe(tofd.groups.length);
  });

  it('26 beams, 2 averages, a step of 1 mm and 5200 shots a second: 100 mm/s', () => {
    const p = signal(first(plate, { angleFrom: 45, angleTo: 70, angleStep: 1 }), {
      averages: 2,
      prf: 5200,
      step: mm(1),
    });
    expect(plans(p)[0]?.beams).toHaveLength(26);
    expect(mostPace(p, plans(p))).toBeCloseTo(0.1, 12);
    const at = (pace: number) => ({ ...p, job: { ...p.job, pace } });
    expect(find(at(0.1), 'paceHigh')).toBeUndefined();
    // Twice as fast: every second place has no data.
    expect(find(at(0.2), 'paceHigh')?.lost).toBeCloseTo(0.5, 9);
    expect(find(p, 'paceHigh')).toBeUndefined();
  });

  it('range of 100 mm: the way there and back, and through the wedge', () => {
    const p = first(plate, { range: 0.1 });
    const plan = plans(p)[0] as GroupPlan;
    const inWedge = Math.max(...plan.beams.map((b) => b.wedgePath)) / (wedge.velocity as number);
    const most = 1 / (2 * inWedge + 0.2 / plan.c);
    expect(mostPrf(p, [plan])).toBeCloseTo(most, 6);
    expect(find(signal(p, { prf: Math.floor(most) }), 'prfHigh')).toBeUndefined();
    expect(find(signal(p, { prf: Math.ceil(most) }), 'prfHigh')?.most).toBeCloseTo(most, 6);
  });
});

test('a template gives none of the new warnings', () => {
  for (const name of ['plate', 'tofd'] as const) expect(notes(fromTemplate(name, 'T'))).toEqual([]);
});

describe('each warning: a case that gives it, and one that does not', () => {
  it('sampling: 4 samples a period lose cos 45°, 3.01 dB; 20 lose 0.11 dB', () => {
    expect(find(signal(one, { sampling: 4 * f0 }), 'samplingLow')?.level).toBeCloseTo(-3.0103, 4);
    expect(find(signal(one, { sampling: 20 * f0 }), 'samplingLow')).toBeUndefined();
  });

  it('transfer: 4 dB weaker and 1 dB added is 3 dB too little', () => {
    expect(find(signal(one, { surfaceLoss: 4, transfer: 1 }), 'transferOff')?.level).toBeCloseTo(3, 9);
    expect(find(signal(one, { surfaceLoss: 1, transfer: 4 }), 'transferOff')?.level).toBeCloseTo(-3, 9);
    expect(find(signal(one, { surfaceLoss: 4, transfer: 4 }), 'transferOff')).toBeUndefined();
  });

  it('one dead element of 16: 40 log10 (15/16) = -1.12 dB, and only when it is used', () => {
    const used = first(plate, { first: 1, active: 16, dead: [3] });
    expect(find(used, 'deadElements')).toMatchObject({ count: 1 });
    expect(find(used, 'deadElements')?.level).toBeCloseTo(-1.1211, 3);
    expect(find(first(plate, { first: 1, active: 16, dead: [17] }), 'deadElements')).toBeUndefined();
  });

  it('wedge: one that is shorter than the aperture, or narrower than the probe', () => {
    expect(find(one, 'wedgeSmall')).toBeUndefined();
    expect(find(first(plate, { wedge: { ...wedge, length: mm(8) } }), 'wedgeSmall')).toBeDefined();
    expect(find(first(plate, { wedge: { ...wedge, width: mm(4) } }), 'wedgeSmall')).toBeDefined();
  });

  it('steering: beams far from the angle of the wedge', () => {
    expect(find(one, 'steerWeak')).toBeUndefined();
    const probe = { ...(one.groups[0]?.probe as Probe), pitch: mm(1.5) };
    const note = find(first(plate, { probe, angleFrom: 35, angleTo: 75 }), 'steerWeak');
    expect(note?.count).toBeGreaterThan(0);
    expect(note?.level).toBeLessThan(-6);
  });

  it('focus: beyond the near field', () => {
    expect(find(first(plate, { focusOn: 'path', focus: mm(15) }), 'noFocus')).toBeUndefined();
    expect(find(first(plate, { focusOn: 'path', focus: mm(300) }), 'noFocus')?.near).toBeLessThan(0.3);
  });

  it('filter: at its corner it takes 3.01 dB, half way far less', () => {
    expect(find(first(plate, { lowPass: f0 }), 'filterOff')?.level).toBeCloseTo(-3.0103, 4);
    expect(find(first(plate, { lowPass: 2 * f0, highPass: f0 / 2 }), 'filterOff')).toBeUndefined();
  });

  it('pulse: a whole period sends nothing of the centre frequency, half a period all of it', () => {
    expect(find(first(plate, { pulseWidth: 1 / f0 }), 'pulseOff')?.best).toBeCloseTo(0.5 / f0, 12);
    expect(find(first(plate, { pulseWidth: 0.5 / f0 }), 'pulseOff')).toBeUndefined();
  });

  it('range: shorter than a leg that counts, or than a gate', () => {
    expect(find(first(plate, { range: mm(20) }), 'rangeShort')).toBeDefined();
    expect(find(first(plate, { range: mm(400) }), 'rangeShort')).toBeUndefined();
    expect(
      find(first(plate, { range: mm(400), gateBFrom: mm(100), gateBTo: mm(450) }), 'rangeShort')?.need,
    ).toBe(0.45);
  });
});

describe('pulser and receiver', () => {
  it('Hann and Hamming over 4 elements, by hand', () => {
    const of = (apodisation: Group['apodisation'], dead: number[] = []) =>
      weightsOf({ apodisation, dead }, 5, 8);
    const near = (got: number[], want: number[]) =>
      got.forEach((v, i) => expect(v).toBeCloseTo(want[i] as number, 4));
    near(of('hann'), [0.1464, 0.8536, 0.8536, 0.1464]);
    near(of('hamming'), [0.2147, 0.8653, 0.8653, 0.2147]);
    expect(of('none', [6])).toEqual([1, 0, 1, 1]);
  });

  it('a square pulse of half a period keeps the centre, one of a period kills it', () => {
    expect(squareAt(0.5 / f0, f0, f0)).toBeCloseTo(1, 12);
    expect(squareAt(1 / f0, f0, f0)).toBeCloseTo(0, 12);
    expect(squareAt(0, f0, f0)).toBe(1);
    expect(filterAt({ highPass: 2e6, lowPass: 0 }, 1e6)).toBeCloseTo(1 / Math.sqrt(17), 12);
  });

  it('open filters and a tuned pulse change next to nothing', () => {
    const plain = { f0, bandwidth: 0.6 };
    const tune = { pulseWidth: 0, highPass: 1, lowPass: 1e12 };
    const [a, b] = [bandOf(plain, 64).share, bandOf({ ...plain, tune }, 64).share];
    a.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 9));
    expect(bandsFor({ ...plain, tune: { ...tune, lowPass: 1e6 } }, 0, 1)).toBeGreaterThan(
      bandsFor(plain, 0, 1),
    );
  });

  it('a dead element does not fire', () => {
    const p = first(plate, { first: 1, active: 16, dead: [3] });
    const made = stationsOf(p, p.groups[0] as Group, plans(p)[0] as GroupPlan);
    if (typeof made === 'string') throw new Error(made);
    const weights = Array.from(made.stations[0]?.shots[0]?.tx.weights ?? []);
    expect(weights.slice(0, 4)).toEqual([1, 1, 0, 1]);
  });
});

it('TFM: a dead element sends and hears nothing, all other pairs stay the same', () => {
  const p = fromTemplate('tfm', 'T');
  const hole = { ...newFlaw(p, 'hole', '1'), x: 0, z: mm(10) };
  const data = (dead: number[]) => {
    const group = { ...(p.groups[0] as Group), first: 1, active: 6, dead };
    const project: Project = { ...p, groups: [group], flaws: [hole] };
    const array = arrayOf(project, 0);
    if (typeof array === 'string') throw new Error(array);
    const out = emptyElements(6, array.pulse.f0, 0, 60e-6);
    addFlaws(out, array, project);
    return out;
  };
  const [all, some] = [data([]), data([3])];
  const of = (d: typeof all, i: number, j: number) => {
    const at = pairAt(6, i, j) * 2 * d.samples;
    return d.values.subarray(at, at + 2 * d.samples);
  };
  expect(Math.max(...of(all, 2, 4))).toBeGreaterThan(0);
  for (let i = 0; i < 6; i++)
    for (let j = i; j < 6; j++)
      if (i === 2 || j === 2) expect(of(some, i, j).every((v) => v === 0)).toBe(true);
      else expect(of(some, i, j)).toEqual(of(all, i, j));
});

describe('screen', () => {
  const small = first(plate, { angleFrom: 50, angleTo: 60, angleStep: 5, legTo: 1 });
  const group = small.groups[0] as Group;
  const made = groupSignals(small, 0);
  if (typeof made === 'string') throw new Error(made);
  const at = (p: Project) => screenOf(p, group, made);

  it('ACG brings the reference hole of every beam to 80 % at the reference path, and only there', () => {
    const screen = at(signal(small, { correction: 'acg' }));
    const k = Math.round((2 * small.signal.path) / made.c / made.dt);
    for (let b = 0; b < made.beams; b++) {
      const i = b * made.samples + k;
      expect((screen.gain[i] as number) * (made.hole[i] as number)).toBeCloseTo(80, 3);
      expect(screen.gain[i + 50]).toBe(screen.gain[i]);
    }
  });

  it('a surface loss of 6.0206 dB halves every echo, and the same correction brings it back', () => {
    const top = (p: Project) => Math.max(...heights(signalAt(at(p), 1, 0)));
    expect(top(signal(small, { surfaceLoss: 6.0206 })) / top(small)).toBeCloseTo(0.5, 5);
    expect(top(signal(small, { surfaceLoss: 6.0206, transfer: 6.0206 }))).toBeCloseTo(top(small), 3);
  });

  it('the range cuts the screen and leaves the reference as it was', () => {
    const short = groupSignals(first(small, { range: mm(25) }), 0);
    if (typeof short === 'string') throw new Error(short);
    expect(short.samples).toBeLessThan(made.samples);
    expect((short.samples * short.dt * short.c) / 2).toBeCloseTo(0.025, 3);
    // The step between samples moves a little, so the last digits do too: within 0.01 dB.
    expect(Math.abs(20 * Math.log10(short.reference / made.reference))).toBeLessThan(0.01);
  });
});

describe('what the sound does not reach, and why', () => {
  const missed = (p: Project) => missedOf(p, coverageOf(p, plans(p)) as Coverage);
  const why = (p: Project) => new Set(missed(p).map((m) => m.why));

  it('one side only: access', () => {
    const shut: Project = { ...plate, access: { ...OPEN_ACCESS, sides: 'before' } };
    expect(why(shut)).toContain('access');
    expect(why(plate)).not.toContain('access');
  });
  it('beams 12 degrees apart: too far apart', () => {
    expect(why(first(plate, { angleFrom: 45, angleTo: 69, angleStep: 12 }))).toContain('apart');
  });
  it('TOFD: hidden near the surface and the back wall', () => {
    expect(why(tofd)).toContain('deadZone');
  });
  it('only the second leg counts: the first one would get there', () => {
    expect(why(first(plate, { legFrom: 2, legTo: 2, offset: mm(2) }))).toContain('leg');
  });
  it('no angle points there', () => {
    expect(why(first(plate, { angleFrom: 68, angleTo: 70, offset: mm(60) }))).toContain('never');
  });
  it('the shares of a zone never add up to more than what is missing', () => {
    const p = first(plate, {});
    const coverage = coverageOf(p, plans(p)) as Coverage;
    const sum = missedOf(p, coverage)
      .filter((m) => m.zone === 'weld')
      .reduce((s, m) => s + m.share, 0);
    expect(sum).toBeLessThanOrEqual(1 - (coverage.weld as number) + 1e-9);
  });
});
