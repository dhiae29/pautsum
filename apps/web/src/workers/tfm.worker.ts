import type { Point, Project } from '@ultrasim/core';
import {
  realArray,
  dataKey,
  dropGpu,
  elementData,
  gpuFits,
  gpuOf,
  inSamples,
  percentOf,
  referenceOf,
  tfmGpu,
  tfmMaps,
  tfmPlan,
  imageRows,
  PHASE,
  type ElementData,
  type Filled,
  type Gpu,
  type Known,
  type Mute,
  type Pixels,
  type Share,
  type Target,
  type TfmMaps,
  type Sum,
  type TfmPlan,
} from '@ultrasim/physics';

/** The TFM picture of one group, in per cent of the screen. */
export interface Picture {
  width: number;
  height: number;
  left: number;
  top: number;
  pixel: number;
  percent: Float32Array;
  /** Where the reference hole is seen best: 80 % there. null: nowhere in the frame. */
  reference: Point | null;
  /** Adaptive: how the probe stands, as it found by itself. */
  found: TfmPlan['found'];
  on: 'gpu' | 'soft' | 'processor';
  /** Largest difference of GPU and processor over the rows done on both, as a share of the highest pixel. */
  check: number | null;
  seconds: number;
  /** Of that: set-up with time tables, element data, and the sum. */
  parts: [number, number, number];
  filled: Filled[];
}

export type Ask =
  | { what: 'picture'; project: Project; index: number }
  | { what: 'maps'; project: Project; index: number; target: Target }
  // Jobs of a helper, from the worker that asked for a picture.
  | { what: 'data'; project: Project; index: number; window: readonly [number, number]; share: Share }
  | { what: 'reference'; project: Project; index: number }
  | {
      what: 'rows';
      id: number;
      data: ElementData | null;
      there: Float32Array;
      back: Float32Array;
      both: boolean;
      pixels: Pixels;
      sum: Sum;
      from: number;
      to: number;
    };

type Reference = { place: Point; top: number; floor: number };

export type Answer =
  | { what: 'progress'; share: number }
  | { what: 'picture'; result: Picture | Mute }
  | { what: 'maps'; result: TfmMaps | Mute }
  | { what: 'data'; values: Float32Array }
  | { what: 'reference'; result: Reference | null }
  | { what: 'rows'; image: Float32Array };

const send = (a: Answer, move: Transferable[] = []) => postMessage(a, { transfer: move });

/** Other workers that take a share of the work: one job each at a time. */
interface Helper {
  worker: Worker;
  /** The element data it holds, by number. */
  holds: number;
  /** Jobs wait for the one before. */
  queue: Promise<unknown>;
}
let helpers: Helper[] | null = null;
const helpersOf = () =>
  (helpers ??= Array.from(
    { length: Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1)) },
    () => ({
      worker: new Worker(new URL('./tfm.worker.ts', import.meta.url), { type: 'module' }),
      holds: -1,
      queue: Promise.resolve(),
    }),
  ));
function ask<A extends Answer>(h: Helper, q: Ask): Promise<A> {
  const job = h.queue.then(
    () =>
      new Promise<A>((done, failed) => {
        h.worker.onmessage = ({ data }: MessageEvent<A>) => done(data);
        h.worker.onerror = (e) => failed(new Error(e.message));
        h.worker.postMessage(q);
      }),
  );
  h.queue = job.catch(() => {});
  return job;
}

const known: Known = new Map();
let kept: { key: string; window: readonly [number, number]; data: ElementData; id: number } | null = null;
const refs = new Map<string, Reference | null>();
let gpu: Promise<Gpu | null> | null = null;
let ids = 0;

/** Element data for the plan: the last ones when they hold the time span, else new ones from all helpers. */
async function dataFor(
  project: Project,
  index: number,
  plan: TfmPlan,
  others: Helper[],
): Promise<ElementData> {
  const key = dataKey(project, index);
  const [a, b] = plan.window;
  if (kept?.key === key && kept.window[0] <= a && kept.window[1] >= b) return kept.data;
  // The same set-up with another frame: keep what was there too.
  const window =
    kept?.key === key ? ([Math.min(a, kept.window[0]), Math.max(b, kept.window[1])] as const) : plan.window;
  if (kept) dropGpu(kept.data);
  const k = others.length + 1;
  const parts = others.map((h, m) =>
    ask<Extract<Answer, { what: 'data' }>>(h, { what: 'data', project, index, window, share: [m + 1, k] }),
  );
  const data = elementData(project, plan.array, window, [0, k], (share) =>
    send({ what: 'progress', share: 0.7 * share }),
  );
  for (const part of await Promise.all(parts)) {
    const v = data.values;
    const w = part.values;
    for (let i = 0; i < v.length; i++) v[i] = (v[i] as number) + (w[i] as number);
  }
  kept = { key, window, data, id: ++ids };
  return data;
}

/** The sum on the processor, in bands of rows shared with the helpers. */
async function onProcessor(
  data: ElementData,
  id: number,
  there: Float32Array,
  back: Float32Array,
  plan: TfmPlan,
  sum: Sum,
) {
  const { pixels: g, both } = plan;
  const others = helpersOf();
  const k = others.length + 1;
  const band = Math.ceil(g.height / k);
  const jobs = others.map((h, m) => {
    const [from, to] = [Math.min(g.height, (m + 1) * band), Math.min(g.height, (m + 2) * band)];
    const q: Ask = {
      what: 'rows',
      id,
      data: h.holds === id ? null : data,
      there,
      back,
      both,
      pixels: g,
      sum,
      from,
      to,
    };
    h.holds = id;
    return ask<Extract<Answer, { what: 'rows' }>>(h, q).then((a) => ({ from, image: a.image }));
  });
  const image = new Float32Array(g.width * g.height);
  image.set(imageRows(data, there, back, both, g, sum, 0, Math.min(band, g.height)));
  for (const { from, image: part } of await Promise.all(jobs)) image.set(part, from * g.width);
  return image;
}

async function picture(project: Project, index: number): Promise<Picture | Mute> {
  const start = performance.now();
  if (known.size > 60) known.clear();
  const plan = tfmPlan(project, index, known);
  if (typeof plan === 'string') return plan;
  const planned = performance.now();
  const { pixels: g, view } = plan;
  // The reference needs no element data of the job: the first helper finds it meanwhile, and takes no share.
  const { group } = plan;
  const how = [group.method, group.envelope, group.angleFrom, group.angleTo, group.angleStep];
  const refKey = JSON.stringify([dataKey(project, index), view, g.left, g.top, g.width, g.height, how]);
  const all = helpersOf();
  const haveRef = refs.has(refKey);
  const reference = haveRef
    ? Promise.resolve(refs.get(refKey) ?? null)
    : ask<Extract<Answer, { what: 'reference' }>>(helpersOf()[0] as Helper, {
        what: 'reference',
        project,
        index,
      }).then((a) => (refs.set(refKey, a.result), a.result));
  const data = await dataFor(project, index, plan, haveRef || all.length < 2 ? all : all.slice(1));
  const loaded = performance.now();
  const there = inSamples(plan.there, data);
  const back = inSamples(plan.back, data);
  send({ what: 'progress', share: 0.75 });
  // The GPU knows plain TFM only.
  const plain = plan.sum.method === 'tfm' && plan.sum.envelope;
  if (plain) gpu ??= gpuOf().catch(() => null);
  const device = plain ? await gpu : null;
  let image: Float32Array;
  let check: number | null = null;
  if (device && gpuFits(device, data)) {
    image = await tfmGpu(device, data, there, back, plan.both, g, (s) =>
      send({ what: 'progress', share: 0.75 + 0.2 * s }),
    );
    // A few rows also on the processor: the GPU must give the same.
    let at = 0;
    image.forEach((v, i) => (v > (image[at] as number) ? (at = i) : 0));
    let top = image[at] as number;
    // The row of the highest pixel, and the middle one.
    const rows = [Math.floor(at / g.width), Math.floor(g.height / 2)];
    check = 0;
    for (const r of rows) {
      const cpu = imageRows(data, there, back, plan.both, g, plan.sum, r, r + 1);
      cpu.forEach((v, x) => {
        check = Math.max(check as number, Math.abs(v - (image[r * g.width + x] as number)));
        // An empty GPU picture must not pass as the same.
        if (v > top) top = v;
      });
    }
    check = top > 0 ? check / top : 0;
  } else {
    // The phase needs to know first what is too low to have one.
    const floor = plan.sum.method === 'pci' ? ((await reference)?.floor ?? 0) : 0;
    image = await onProcessor(data, kept?.id ?? 0, there, back, plan, { ...plan.sum, floor });
  }
  const summed = performance.now();
  const ref = await reference;
  return {
    width: g.width,
    height: g.height,
    left: g.left,
    top: g.top,
    pixel: g.pixel,
    // At 0 dB: the screen adds the gain, which then needs no new sum.
    percent: percentOf(
      image,
      { ...plan, group: { ...plan.group, gain: 0 } },
      ref?.top ??
        (plan.sum.method === 'pci' ? PHASE : null) ??
        image.reduce((m, v) => (v > m ? v : m), 1e-30),
    ),
    reference: ref?.place ?? null,
    found: plan.found,
    on: device && gpuFits(device, data) ? (device.soft ? 'soft' : 'gpu') : 'processor',
    check,
    seconds: (performance.now() - start) / 1000,
    parts: [(planned - start) / 1000, (loaded - planned) / 1000, (summed - loaded) / 1000],
    filled: plan.array.filled,
  };
}

/** A helper keeps the element data it was sent last. */
let held: ElementData | null = null;

addEventListener('message', ({ data: q }: MessageEvent<Ask>) => {
  void (async () => {
    switch (q.what) {
      case 'picture': {
        const result = await picture(q.project, q.index);
        send({ what: 'picture', result }, typeof result === 'string' ? [] : [result.percent.buffer]);
        return;
      }
      case 'maps':
        send({
          what: 'maps',
          result: tfmMaps(q.project, q.index, q.target, (share) => send({ what: 'progress', share })),
        });
        return;
      case 'data': {
        const array = realArray(q.project, q.index);
        const values =
          typeof array === 'string'
            ? new Float32Array(0)
            : elementData(q.project, array, q.window, q.share).values;
        send({ what: 'data', values }, [values.buffer]);
        return;
      }
      case 'reference': {
        const plan = tfmPlan(q.project, q.index, known);
        send({
          what: 'reference',
          result: typeof plan === 'string' ? null : referenceOf(q.project, q.index, plan),
        });
        return;
      }
      case 'rows': {
        if (q.data) held = q.data;
        const image = held
          ? imageRows(held, q.there, q.back, q.both, q.pixels, q.sum, q.from, q.to)
          : new Float32Array(0);
        send({ what: 'rows', image }, [image.buffer]);
      }
    }
  })();
});
