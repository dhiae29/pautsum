import type { ElementData } from './elements.ts';
import type { Pixels } from './tfm.ts';

/** The most elements the GPU sums. Groups allow no more (MOST_TFM in core). */
const MOST = 128;
/** No time here: far below any sample, so that every sum with it is left out. */
const NONE = -1e9;
/** Buffer usage flags of the WebGPU standard (GPUBufferUsage), which the type library of TypeScript leaves out. */
export const USE = { MAP_READ: 0x1, COPY_SRC: 0x4, COPY_DST: 0x8, UNIFORM: 0x40, STORAGE: 0x80 } as const;

/**
 * The same sum as tfmRows in tfm.ts, one pixel for each GPU thread. It must change with it: the worker sums some rows
 * on both and shows how far they differ.
 */
const SHADER = /* wgsl */ `
struct P { width: u32, height: u32, n: u32, samples: u32, nx: u32, nz: u32, step: u32, both: u32, first: u32, back: u32, a: u32, b: u32 }
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> values: array<vec2<f32>>;
@group(0) @binding(2) var<storage, read> times: array<f32>;
@group(0) @binding(3) var<storage, read_write> out: array<f32>;

fn sampleAt(base: u32, ix: u32, iz: u32) -> f32 {
  let fx = f32(ix) / f32(p.step);
  let fz = f32(iz) / f32(p.step);
  let x0 = min(ix / p.step, p.nx - 1u);
  let z0 = min(iz / p.step, p.nz - 1u);
  let x1 = min(x0 + 1u, p.nx - 1u);
  let z1 = min(z0 + 1u, p.nz - 1u);
  let u = fx - f32(x0);
  let v = fz - f32(z0);
  let t00 = times[base + z0 * p.nx + x0];
  let t01 = times[base + z0 * p.nx + x1];
  let t10 = times[base + z1 * p.nx + x0];
  let t11 = times[base + z1 * p.nx + x1];
  if (min(min(t00, t01), min(t10, t11)) < -1e8) { return ${NONE}; }
  return t00 * (1.0 - u) * (1.0 - v) + t01 * u * (1.0 - v) + t10 * (1.0 - u) * v + t11 * u * v;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let ix = id.x;
  let iz = id.y + p.first;
  if (ix >= p.width || iz >= p.height) { return; }
  var a: array<f32, ${MOST}>;
  var b: array<f32, ${MOST}>;
  let nodes = p.nx * p.nz;
  for (var e = 0u; e < p.n; e++) {
    a[e] = sampleAt(e * nodes, ix, iz);
    if (p.both == 1u) { b[e] = a[e]; } else { b[e] = sampleAt(p.back + e * nodes, ix, iz); }
  }
  let last = f32(p.samples - 1u);
  var re = 0.0;
  var im = 0.0;
  for (var i = 0u; i < p.n; i++) {
    let si = a[i];
    if (si < -1e8) { continue; }
    var j = 0u;
    if (p.both == 1u) { j = i; }
    for (; j < p.n; j++) {
      let s = si + b[j];
      if (!(s >= 0.0 && s < last)) { continue; }
      var k: u32;
      if (i <= j) { k = i * (2u * p.n - i + 1u) / 2u + (j - i); } else { k = j * (2u * p.n - j + 1u) / 2u + (i - j); }
      let m = u32(s);
      let w = s - f32(m);
      let o = k * p.samples + m;
      let h = values[o] * (1.0 - w) + values[o + 1u] * w;
      // exp(-2 pi i s / RATE), RATE = 8 samples a period.
      let turn = -6.283185307179586 * fract(s / 8.0);
      let c = cos(turn);
      let d = sin(turn);
      var weight = 1.0;
      if (p.both == 1u && j > i) { weight = 2.0; }
      re += (h.x * c - h.y * d) * weight;
      im += (h.x * d + h.y * c) * weight;
    }
  }
  out[iz * p.width + ix] = sqrt(re * re + im * im);
}
`;

export interface Gpu {
  device: GPUDevice;
  pipeline: GPUComputePipeline;
  /** A GPU that the browser makes in software: slow, but right. */
  soft: boolean;
}

/** A GPU device with the largest buffers the adapter allows, or null when the browser gives none. */
export async function deviceOf(): Promise<Omit<Gpu, 'pipeline'> | null> {
  const gpu = (globalThis.navigator as Navigator | undefined)?.gpu;
  const adapter = await gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return null;
  const { maxStorageBufferBindingSize, maxBufferSize } = adapter.limits;
  const device = await adapter.requestDevice({
    requiredLimits: { maxStorageBufferBindingSize, maxBufferSize },
  });
  return { device, soft: adapter.info.isFallbackAdapter };
}

/** The GPU, or null when the browser gives none. */
export async function gpuOf(): Promise<Gpu | null> {
  const got = await deviceOf();
  if (!got) return null;
  const { device } = got;
  const module = device.createShaderModule({ code: SHADER });
  // The async form fails openly; the other one gives a pipeline that silently does nothing.
  const pipeline = await device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module, entryPoint: 'main' },
  });
  return { ...got, pipeline };
}

/** Whether the GPU can hold these data. */
export const gpuFits = (gpu: Gpu, data: ElementData) =>
  data.count <= MOST && data.values.byteLength <= gpu.device.limits.maxStorageBufferBindingSize;

const kept = new WeakMap<ElementData, GPUBuffer>();
/** TFM of all rows on the GPU. The tables are in samples (inSamples); `done` gets the share of rows finished. */
export async function tfmGpu(
  gpu: Gpu,
  data: ElementData,
  there: Float32Array,
  back: Float32Array,
  both: boolean,
  g: Pixels,
  done: (share: number) => void = () => {},
): Promise<Float32Array> {
  const { device, pipeline } = gpu;
  const storage = (bytes: number, usage = 0) =>
    device.createBuffer({
      size: Math.max(16, bytes),
      usage: USE.STORAGE | USE.COPY_DST | usage,
    });
  let values = kept.get(data);
  if (!values) {
    values = storage(data.values.byteLength);
    device.queue.writeBuffer(values, 0, data.values);
    kept.set(data, values);
  }
  const nodes = g.nodesX * g.nodesZ * data.count;
  const times = new Float32Array(both ? nodes : 2 * nodes);
  times.set(there);
  if (!both) times.set(back, nodes);
  times.forEach((t, i) => (Number.isNaN(t) ? (times[i] = NONE) : 0));
  const timeBuffer = storage(times.byteLength);
  device.queue.writeBuffer(timeBuffer, 0, times);
  const bytes = 4 * g.width * g.height;
  const out = storage(bytes, USE.COPY_SRC);
  const read = device.createBuffer({
    size: Math.max(16, bytes),
    usage: USE.MAP_READ | USE.COPY_DST,
  });
  // Rows in bands, so that no single piece of work runs long enough for the system to stop the GPU.
  const rows = Math.max(1, Math.floor(2 ** 26 / (g.width * data.count * data.count)));
  const settings = [] as GPUBuffer[];
  for (let from = 0; from < g.height; from += rows) {
    const p = device.createBuffer({ size: 48, usage: USE.UNIFORM | USE.COPY_DST });
    const at = [
      g.width,
      g.height,
      data.count,
      data.samples,
      g.nodesX,
      g.nodesZ,
      g.step,
      both ? 1 : 0,
      from,
      nodes,
      0,
      0,
    ];
    device.queue.writeBuffer(p, 0, new Uint32Array(at));
    settings.push(p);
    const bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [p, values, timeBuffer, out].map((buffer, binding) => ({ binding, resource: { buffer } })),
    });
    const work = device.createCommandEncoder();
    const pass = work.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bind);
    pass.dispatchWorkgroups(Math.ceil(g.width / 8), Math.ceil(Math.min(rows, g.height - from) / 8));
    pass.end();
    device.queue.submit([work.finish()]);
    await device.queue.onSubmittedWorkDone();
    done(Math.min(1, (from + rows) / g.height));
  }
  const work = device.createCommandEncoder();
  work.copyBufferToBuffer(out, 0, read, 0, bytes);
  device.queue.submit([work.finish()]);
  await read.mapAsync(1);
  const image = new Float32Array(read.getMappedRange(0, bytes).slice(0));
  read.unmap();
  for (const b of [timeBuffer, out, read, ...settings]) b.destroy();
  return image;
}

/** Lets the data of an old picture go from the GPU. */
export const dropGpu = (data: ElementData) => {
  kept.get(data)?.destroy();
  kept.delete(data);
};
