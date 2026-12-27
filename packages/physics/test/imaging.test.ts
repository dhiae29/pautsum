import {
  fromTemplate,
  LIBRARY,
  newGroup,
  withKind,
  type Group,
  type Probe,
  type Project,
} from '@ultrasim/core';
import { expect, it, vi } from 'vitest';
import {
  addFlaws,
  arrayOf,
  elementData,
  elementsOf,
  realArray,
  emptyElements,
  flatWaves,
  foundSurface,
  planGroup,
  stationsOf,
  imageRows,
  inSamples,
  pairAt,
  percentOf,
  plainSum,
  referenceOf,
  tfmPlan,
  timesOf,
  pixelsOf,
  type ElementArray,
  type ElementData,
  type Pixels,
  type Sum,
} from '../src/index.ts';
import { earsOf, emptyTrace, flawEchoes, type Shot } from '../src/signals/echo.ts';

vi.setConfig({ testTimeout: 120_000 });
const mm = (v: number) => v / 1000;
const COUNT = 32;
const PIXEL = mm(0.1);

/** 32 elements, 0.6 mm apart, 5 MHz, right on a thick steel block. L waves. */
const project = ((): Project => {
  const probe = LIBRARY.find((e) => e.record.name === 'Example array 5 MHz 64 elements')?.record as Probe;
  const group: Group = {
    ...withKind(newGroup('1', probe), 'tfm'),
    wave: 'L',
    offset: 0,
    first: 1,
    active: COUNT,
  };
  return {
    ...fromTemplate('plate', 'T'),
    part: { kind: 'plate', thickness: 0.2, width: 1 },
    weld: { kind: 'square', rootGap: 0, capHeight: 0, rootHeight: 0, hiLo: 0, haz: 0 },
    groups: [group],
  } as Project;
})();
const group = project.groups[0] as Group;
const array = arrayOf(project, 0) as ElementArray;
const xs = array.row.e.strips.filter((s) => s.element < COUNT).map((s) => s.p[0]);
const middle = (Math.min(...xs) + Math.max(...xs)) / 2;

/** Element data of a point that throws back the same in every direction, at the time of the straight way. */
function pointData(at: readonly [number, number], early = 0): ElementData {
  const { row, pulse } = array;
  const c = row.e.scene.part.cL;
  const t = Array.from({ length: COUNT }, (_, e) => {
    const own = row.e.strips.filter((s) => s.element === e);
    return Math.hypot(at[0] - own.reduce((m, s) => m + s.p[0] / own.length, 0), at[1]) / c;
  });
  const data = emptyElements(COUNT, pulse.f0, Math.min(...t) * 2 - 2e-6 - early, Math.max(...t) * 2 + 2e-6);
  const width = (2 * Math.sqrt(2 * Math.log(2))) / (2 * Math.PI * pulse.bandwidth * pulse.f0);
  for (let i = 0; i < COUNT; i++)
    for (let j = i; j < COUNT; j++) {
      const tau = (t[i] as number) + (t[j] as number);
      const o = 2 * data.samples * pairAt(COUNT, i, j);
      const turn = 2 * Math.PI * pulse.f0 * tau;
      for (let k = 0; k < data.samples; k++) {
        const g = Math.exp(-((data.start + k * data.dt - tau) ** 2) / (2 * width * width));
        data.values[o + 2 * k] = g * Math.cos(turn);
        data.values[o + 2 * k + 1] = g * Math.sin(turn);
      }
    }
  return data;
}

const highest = (image: Float32Array, g: Pixels) => {
  let best = 0;
  image.forEach((v, i) => (v > (image[best] as number) ? (best = i) : 0));
  return {
    v: image[best] as number,
    x: g.left + ((best % g.width) + 0.5) * g.pixel,
    z: g.top + (Math.floor(best / g.width) + 0.5) * g.pixel,
  };
};
const frame = (x: number, z: number) =>
  // The point lies in the middle of a pixel.
  pixelsOf(
    {
      frameLeft: x - 20.5 * PIXEL,
      frameRight: x + 20.5 * PIXEL,
      frameTop: z - 20.5 * PIXEL,
      frameBottom: z + 20.5 * PIXEL,
      pixel: PIXEL,
    },
    PIXEL,
  );
const waves = (data: ElementData, set: Partial<Group> = {}) =>
  flatWaves(
    { ...group, angleFrom: -20, angleTo: 20, angleStep: 2, ...set },
    elementsOf(group).at.slice(0, COUNT),
    array.row.e.scene.part.cL,
    array.row.e.scene.part.cL,
    data.dt,
  );
const image = (data: ElementData, g: Pixels, sum: Partial<Sum>) => {
  const t = inSamples(timesOf(array.row, ['L'], g), data);
  return imageRows(data, t, t, true, g, { ...plainSum, ...sum });
};

it('TFM, PCI, SAFT and PWI each show a point within half a pixel', () => {
  for (const [dx, z] of [
    [0, mm(20)],
    [mm(3), mm(30)],
    [mm(-4), mm(25)],
  ] as const) {
    const at = [middle + dx, z] as const;
    const data = pointData(at, 8e-6);
    const g = frame(...at);
    for (const method of ['tfm', 'pci', 'saft', 'pwi'] as const) {
      const top = highest(image(data, g, { method, floor: 1e-3, waves: waves(data) }), g);
      expect(Math.abs(top.x - at[0]), `${method} x`).toBeLessThan(PIXEL / 2);
      expect(Math.abs(top.z - at[1]), `${method} z`).toBeLessThan(PIXEL / 2);
    }
  }
});

it('heights at the point by hand: all pairs, own echoes, pairs in step, waves times elements', () => {
  const at = [middle, mm(25)] as const;
  const data = pointData(at, 8e-6);
  const g = frame(...at);
  const top = (sum: Partial<Sum>) => highest(image(data, g, sum), g).v;
  expect(top({}) / COUNT ** 2).toBeCloseTo(1, 2);
  expect(top({ method: 'saft' }) / COUNT).toBeCloseTo(1, 2);
  expect(top({ method: 'pci' })).toBeCloseTo(1, 2);
  // Half as strong as the floor: a third of the phase counts, h / (h + 2 h).
  expect(top({ method: 'pci', floor: 2 })).toBeCloseTo(1 / 3, 2);
  // One flat wave straight down meets the point once, heard by all; its senders add up over the first zone only.
  const one = top({ method: 'pwi', waves: waves(data, { angleFrom: 0, angleTo: 0 }) });
  expect(one).toBeGreaterThan(COUNT);
  expect(one).toBeLessThan(COUNT ** 2);
});

it('PWI: a place that no wave passes stays dark', () => {
  const at = [middle + mm(30), mm(20)] as const;
  const data = pointData(at, 8e-6);
  const dark = image(data, frame(...at), {
    method: 'pwi',
    waves: waves(data, { angleFrom: -5, angleTo: 5 }),
  });
  expect(Math.max(...dark)).toBe(0);
});

it('without the envelope the wave shows: never higher, and with zeros near the point', () => {
  const at = [middle, mm(25)] as const;
  const data = pointData(at);
  const g = frame(...at);
  const [on, off] = [image(data, g, {}), image(data, g, { envelope: false })];
  off.forEach((v, i) => expect(v).toBeLessThanOrEqual((on[i] as number) * 1.0001));
  expect(highest(off, g).v / highest(on, g).v).toBeGreaterThan(0.99);
  // There and back, 0.1 mm deeper is 0.17 of a wave of 1.18 mm: | cos | is 0.49. At 0.3 mm it is half a wave: 1.
  const share = (down: number) => {
    const at = (20 + down) * g.width + 20;
    return (off[at] as number) / (on[at] as number);
  };
  expect(Math.abs(share(1) - 0.49)).toBeLessThan(0.05);
  expect(share(3)).toBeGreaterThan(0.95);
});

it('PCI does not care how strong the point is', () => {
  const at = [middle, mm(25)] as const;
  const [data, weak] = [pointData(at), pointData(at)];
  weak.values.forEach((v, i) => (weak.values[i] = v / 10));
  const g = frame(...at);
  const top = (d: ElementData, method: 'tfm' | 'pci') => highest(image(d, g, { method, floor: 1e-5 }), g).v;
  expect(top(weak, 'pci') / top(data, 'pci')).toBeCloseTo(1, 2);
  expect(top(weak, 'tfm') / top(data, 'tfm')).toBeCloseTo(0.1, 3);
});

it('adaptive: angle and height of a leaning probe from its surface echoes', () => {
  const found = foundSurface(
    { angle: 1.5, height: mm(26) },
    { velocity: 1482, pitch: mm(0.6), elements: 64, sampling: 100e6 },
  );
  // Half a sample of the clock is 3.7 micrometres of water.
  expect(Math.abs(found.height - mm(26))).toBeLessThan(4e-6);
  expect(Math.abs(found.angle - 1.5)).toBeLessThan(0.02);
});

it('adaptive TFM in water: right place when the surface is found, wrong when it is typed', () => {
  const start = fromTemplate('adaptive', 'T');
  const show = (set: Partial<Group>) => {
    const own = {
      ...(start.groups[0] as Group),
      frameLeft: mm(0.05),
      frameRight: mm(9.95),
      frameTop: mm(7.05),
      frameBottom: mm(16.95),
      pixel: PIXEL,
      ...set,
    };
    const p: Project = {
      ...start,
      groups: [own],
      flaws: start.flaws.map((f) => ({ ...f, diameter: mm(0.5) })),
    };
    const plan = tfmPlan(p, 0);
    if (typeof plan === 'string') throw new Error(plan);
    const data = emptyElements(plan.array.row.count, plan.array.pulse.f0, ...plan.window);
    addFlaws(data, plan.array, p);
    const t = inSamples(plan.there, data);
    return { ...highest(imageRows(data, t, t, true, plan.pixels, plan.sum), plan.pixels), found: plan.found };
  };
  const right = show({ leanOff: 0, heightOff: 0, surface: 'typed' });
  // The echo comes from the top of the 0.5 mm hole.
  expect(Math.abs(right.x - mm(5))).toBeLessThan(mm(0.2));
  expect(Math.abs(right.z - mm(11.75))).toBeLessThan(mm(0.2));
  const found = show({});
  expect(found.found?.angle).toBeCloseTo(1.5, 1);
  expect(Math.abs(found.x - right.x)).toBeLessThan(PIXEL * 1.01);
  expect(Math.abs(found.z - right.z)).toBeLessThan(PIXEL * 1.01);
  const typed = show({ surface: 'typed' });
  expect(Math.hypot(typed.x - right.x, typed.z - right.z)).toBeGreaterThan(mm(1));
});

it('adaptive TFM in water: the back wall lies level at its depth, also from the shares of the helpers', () => {
  const start = fromTemplate('adaptive', 'T');
  const p: Project = {
    ...start,
    flaws: [],
    groups: [{ ...(start.groups[0] as Group), frameTop: mm(15), frameBottom: mm(26), pixel: mm(0.25) }],
  };
  const plan = tfmPlan(p, 0);
  const other = realArray(p, 0);
  if (typeof plan === 'string' || typeof other === 'string') throw new Error('no array');
  const data = elementData(p, plan.array, plan.window, [0, 2]);
  elementData(p, other, plan.window, [1, 2]).values.forEach((v, i) => {
    data.values[i] = (data.values[i] as number) + v;
  });
  const t = inSamples(plan.there, data);
  const g = plan.pixels;
  const out = imageRows(data, t, t, true, g, plan.sum);
  for (const x of [mm(-8), 0, mm(8)]) {
    const column = Math.floor((x - g.left) / g.pixel);
    let best = 0;
    for (let z = 0; z < g.height; z++)
      if ((out[z * g.width + column] as number) > (out[best * g.width + column] as number)) best = z;
    expect(Math.abs(g.top + (best + 0.5) * g.pixel - mm(25)), String(x)).toBeLessThan(mm(0.3));
  }
});

it('the reference hole stands at 80 % with every method', () => {
  for (const method of ['tfm', 'pwi', 'saft', 'pci'] as const) {
    const p = {
      ...project,
      groups: [
        {
          ...group,
          method,
          angleFrom: -20,
          angleTo: 20,
          angleStep: 4,
          paths: 'L-L',
          frameLeft: middle - mm(10),
          frameRight: middle + mm(10),
          frameTop: mm(15),
          frameBottom: mm(30),
          pixel: mm(0.5),
        },
      ],
    } as Project;
    const plan = tfmPlan(p, 0);
    if (typeof plan === 'string') throw new Error(plan);
    const ref = referenceOf(p, 0, plan);
    expect(ref?.top, method).toBeGreaterThan(0);
    const [v] = percentOf(
      Float32Array.of(ref?.top as number),
      { ...plan, mask: Uint8Array.of(1) },
      ref?.top as number,
    );
    expect(v).toBeCloseTo(80, 3);
  }
});

it('dynamic focusing: a hole at any depth is heard as if the receiver were focused there', () => {
  const heard = (set: Partial<Group>) => {
    const own: Group = { ...withKind(group, 'single'), wave: 'L', angle: 0, legTo: 1, ...set };
    const p = { ...project, groups: [own] };
    const made = stationsOf(p, own, planGroup(p, own));
    if (typeof made === 'string') throw new Error(made);
    const { tx, rx, shots, zero } = made.stations[0] as (typeof made.stations)[number];
    return {
      ears: earsOf(tx, rx, 'L', 1, made.pulse),
      pulse: made.pulse,
      shot: shots[0] as Shot,
      zero: zero[0] as number,
    };
  };
  const plain = heard({ focusOn: 'none' });
  const deep = heard({ focusOn: 'none', receive: 'depth' });
  const top = (shot: Shot, z: number) => {
    const c = array.row.e.scene.part.cL;
    const trace = emptyTrace(plain.pulse, plain.zero + (2 * z) / c - 6e-6, 12e-6);
    flawEchoes(
      plain.ears,
      [shot],
      [trace],
      [{ kind: 'hole', at: [middle, z], radius: mm(0.5) }],
      Infinity,
      new Map(),
    );
    return trace.re.reduce((m, v, k) => Math.max(m, Math.hypot(v, trace.im[k] as number)), 0);
  };
  for (const z of [mm(12), mm(20), mm(35), mm(60)]) {
    // The receiver focused at this very depth, the sender not focused.
    const { shot } = heard({ focusOn: 'path', focus: z - mm(0.5) });
    const best = top({ tx: plain.shot.tx, rx: shot.rx }, z);
    expect(Math.abs(20 * Math.log10(top(deep.shot, z) / best)), String(z)).toBeLessThan(0.3);
    expect(top(deep.shot, z)).toBeGreaterThan(top(plain.shot, z));
  }
});
