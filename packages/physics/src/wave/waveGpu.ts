import { USE } from '../tfm/tfmGpu.ts';
import type { Wave2D } from './wave.ts';
import type { WaveField, WaveScene } from './waveScene.ts';

/** Steps sent to the GPU at once. Each has its own settings, at 256 bytes from the one before. */
const BATCH = 64;
const STRIDE = 256;

/**
 * The same step as Wave2D.step and drive in wave.ts and waveScene.ts, one cell for each GPU thread. It must change
 * with them: the worker runs a small piece of each run on both and shows how far they differ.
 * Buffers: f holds vx, vz, sxx, szz, sxz; c holds bx, bz, m, l, mz, lz, mu and the fourth-order flag; psi the eight
 * memories of the absorbing edge; e its coefficients along x (whole, half) and along z (whole, half).
 */
const SHADER = /* wgsl */ `
struct P { nx: i32, nz: i32, edge: i32, count: u32, dt: f32, t: f32, sigma: f32, f0: f32, field: u32 }
struct Load { k: i32, delay: f32, weight: f32, pad: f32 }
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read_write> f: array<f32>;
@group(0) @binding(2) var<storage, read> c: array<f32>;
@group(0) @binding(3) var<storage, read_write> psi: array<f32>;
@group(0) @binding(4) var<storage, read> e: array<f32>;
@group(0) @binding(5) var<storage, read> load: array<Load>;
@group(0) @binding(6) var<storage, read_write> out: array<f32>;

const C1 = 1.125;
const C2 = -0.041666666666666664;

fn inEdge(i: i32, j: i32) -> bool {
  return j < p.edge || j >= p.nz - 1 - p.edge || i < p.edge || i >= p.nx - 1 - p.edge;
}

@compute @workgroup_size(64)
fn push(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x >= p.count) { return; }
  let l = load[id.x];
  let u = p.t - l.delay;
  if (abs(u) > 4.0 * p.sigma) { return; }
  let n = p.nx * p.nz;
  let v = l.weight * exp(-(u / p.sigma) * (u / p.sigma) / 2.0) * cos(6.283185307179586 * p.f0 * u);
  f[n + l.k] = f[n + l.k] + p.dt * c[n + l.k] * v;
}

@compute @workgroup_size(16, 16)
fn velocity(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = i32(id.x);
  let j = i32(id.y);
  let nx = p.nx;
  if (i < 1 || j < 1 || i >= nx - 1 || j >= p.nz - 1) { return; }
  let n = nx * p.nz;
  let k = j * nx + i;
  let s = 2 * n;
  let z = 3 * n;
  let q = 4 * n;
  var dx: f32; var dz: f32; var ex: f32; var ez: f32;
  if (c[7 * n + k] > 0.5) {
    dx = C1 * (f[s + k] - f[s + k - 1]) + C2 * (f[s + k + 1] - f[s + k - 2]);
    dz = C1 * (f[q + k] - f[q + k - nx]) + C2 * (f[q + k + nx] - f[q + k - 2 * nx]);
    ex = C1 * (f[q + k + 1] - f[q + k]) + C2 * (f[q + k + 2] - f[q + k - 1]);
    ez = C1 * (f[z + k + nx] - f[z + k]) + C2 * (f[z + k + 2 * nx] - f[z + k - nx]);
  } else {
    dx = f[s + k] - f[s + k - 1];
    dz = f[q + k] - f[q + k - nx];
    ex = f[q + k + 1] - f[q + k];
    ez = f[z + k + nx] - f[z + k];
  }
  if (inEdge(i, j)) {
    let w = 4 * nx;
    psi[k] = e[nx + i] * psi[k] + e[i] * dx;
    psi[n + k] = e[w + p.nz + j] * psi[n + k] + e[w + j] * dz;
    psi[2 * n + k] = e[3 * nx + i] * psi[2 * n + k] + e[2 * nx + i] * ex;
    psi[3 * n + k] = e[w + 3 * p.nz + j] * psi[3 * n + k] + e[w + 2 * p.nz + j] * ez;
    dx += psi[k];
    dz += psi[n + k];
    ex += psi[2 * n + k];
    ez += psi[3 * n + k];
  }
  f[k] = f[k] + p.dt * c[k] * (dx + dz);
  f[n + k] = f[n + k] + p.dt * c[n + k] * (ex + ez);
}

@compute @workgroup_size(16, 16)
fn stress(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = i32(id.x);
  let j = i32(id.y);
  let nx = p.nx;
  if (i < 1 || j < 1 || i >= nx - 1 || j >= p.nz - 1) { return; }
  let n = nx * p.nz;
  let k = j * nx + i;
  var ax: f32; var az: f32; var bxz: f32; var bzx: f32;
  if (c[7 * n + k] > 0.5) {
    ax = C1 * (f[k + 1] - f[k]) + C2 * (f[k + 2] - f[k - 1]);
    az = C1 * (f[n + k] - f[n + k - nx]) + C2 * (f[n + k + nx] - f[n + k - 2 * nx]);
    bxz = C1 * (f[k + nx] - f[k]) + C2 * (f[k + 2 * nx] - f[k - nx]);
    bzx = C1 * (f[n + k] - f[n + k - 1]) + C2 * (f[n + k + 1] - f[n + k - 2]);
  } else {
    ax = f[k + 1] - f[k];
    az = f[n + k] - f[n + k - nx];
    bxz = f[k + nx] - f[k];
    bzx = f[n + k] - f[n + k - 1];
  }
  if (inEdge(i, j)) {
    let w = 4 * nx;
    psi[4 * n + k] = e[3 * nx + i] * psi[4 * n + k] + e[2 * nx + i] * ax;
    psi[5 * n + k] = e[w + p.nz + j] * psi[5 * n + k] + e[w + j] * az;
    psi[6 * n + k] = e[w + 3 * p.nz + j] * psi[6 * n + k] + e[w + 2 * p.nz + j] * bxz;
    psi[7 * n + k] = e[nx + i] * psi[7 * n + k] + e[i] * bzx;
    ax += psi[4 * n + k];
    az += psi[5 * n + k];
    bxz += psi[6 * n + k];
    bzx += psi[7 * n + k];
  }
  f[2 * n + k] = f[2 * n + k] + p.dt * (c[2 * n + k] * ax + c[3 * n + k] * az);
  f[3 * n + k] = f[3 * n + k] + p.dt * (c[5 * n + k] * ax + c[4 * n + k] * az);
  f[4 * n + k] = f[4 * n + k] + p.dt * c[6 * n + k] * (bxz + bzx);
}

@compute @workgroup_size(16, 16)
fn picture(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = i32(id.x);
  let j = i32(id.y);
  let nx = p.nx;
  if (i < 1 || j < 1 || i >= nx - 1 || j >= p.nz - 1) { return; }
  let n = nx * p.nz;
  let k = j * nx + i;
  if (p.field == 0u) {
    out[k] = sqrt(f[k] * f[k] + f[n + k] * f[n + k]);
  } else if (p.field == 1u) {
    out[k] = f[k + 1] - f[k] + f[n + k] - f[n + k - nx];
  } else {
    out[k] = f[k + nx] - f[k] - f[n + k] + f[n + k - 1];
  }
}
`;

const FIELDS: Record<WaveField, number> = { speed: 0, L: 1, T: 2 };

export interface WaveGpu {
  /** Steps done. */
  steps: number;
  /** Runs this many steps more. */
  run(count: number): Promise<void>;
  picture(field: WaveField): Promise<Float32Array>;
  /** vx then vz, to check against the processor. */
  speeds(): Promise<Float32Array>;
  destroy(): void;
}

/** A full-wave run on the GPU, from the coefficients of `wave` (which is not stepped). */
export async function waveGpu(device: GPUDevice, scene: WaveScene, wave: Wave2D): Promise<WaveGpu> {
  const { nx, nz } = wave;
  const n = nx * nz;
  const module = device.createShaderModule({ code: SHADER });
  const COMPUTE = 4;
  const entry = (binding: number, type: GPUBufferBindingType, dynamic = false): GPUBindGroupLayoutEntry => ({
    binding,
    visibility: COMPUTE,
    buffer: { type, hasDynamicOffset: dynamic },
  });
  const layout = device.createBindGroupLayout({
    entries: [
      entry(0, 'uniform', true),
      entry(1, 'storage'),
      entry(2, 'read-only-storage'),
      entry(3, 'storage'),
      entry(4, 'read-only-storage'),
      entry(5, 'read-only-storage'),
      entry(6, 'storage'),
    ],
  });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  // The async form fails openly; the other one gives a pipeline that silently does nothing.
  const [push, velocity, stress, picture] = (await Promise.all(
    ['push', 'velocity', 'stress', 'picture'].map((entryPoint) =>
      device.createComputePipelineAsync({ layout: pipelineLayout, compute: { module, entryPoint } }),
    ),
  )) as [GPUComputePipeline, GPUComputePipeline, GPUComputePipeline, GPUComputePipeline];
  const buffer = (data: ArrayBufferView<ArrayBuffer> | number, usage = 0) => {
    const size = Math.max(16, typeof data === 'number' ? data : data.byteLength);
    const b = device.createBuffer({ size, usage: USE.STORAGE | USE.COPY_DST | usage });
    if (typeof data !== 'number') device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const coefficients = new Float32Array(8 * n);
  [wave.bx, wave.bz, wave.m, wave.l, wave.mz, wave.lz, wave.mu].forEach((a, m) => coefficients.set(a, m * n));
  coefficients.set(Float32Array.from(wave.four), 7 * n);
  const [xw, xh, zw, zh] = wave.edges as [Edge, Edge, Edge, Edge];
  const edges = new Float32Array(4 * nx + 4 * nz);
  [xw.a, xw.b, xh.a, xh.b].forEach((a, m) => edges.set(a, m * nx));
  [zw.a, zw.b, zh.a, zh.b].forEach((a, m) => edges.set(a, 4 * nx + m * nz));
  const count = scene.load.k.length;
  const loads = new ArrayBuffer(16 * Math.max(1, count));
  const [ints, floats] = [new Int32Array(loads), new Float32Array(loads)];
  for (let m = 0; m < count; m++) {
    ints[4 * m] = scene.load.k[m] as number;
    floats[4 * m + 1] = scene.load.delay[m] as number;
    floats[4 * m + 2] = scene.load.weight[m] as number;
  }
  const fields = buffer(5 * n * 4, USE.COPY_SRC);
  const out = buffer(n * 4, USE.COPY_SRC);
  const settings = device.createBuffer({ size: BATCH * STRIDE, usage: USE.UNIFORM | USE.COPY_DST });
  const owned = [
    fields,
    buffer(coefficients),
    buffer(8 * n * 4),
    buffer(edges),
    buffer(new Uint8Array(loads)),
    out,
  ];
  const bind = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: settings, size: 48 } },
      ...owned.map((b, m) => ({ binding: m + 1, resource: { buffer: b } })),
    ],
  });
  const { f0, bandwidth } = scene.pulse;
  const sigma = (2 * Math.sqrt(2 * Math.log(2))) / (2 * Math.PI * bandwidth * f0);
  const setting = (t: number, field = 0) => {
    const b = new ArrayBuffer(48);
    new Int32Array(b, 0, 3).set([nx, nz, wave.edge]);
    new Uint32Array(b, 12, 1)[0] = count;
    new Float32Array(b, 16, 4).set([wave.dt, t, sigma, f0]);
    new Uint32Array(b, 32, 1)[0] = field;
    return b;
  };
  const [gx, gz] = [Math.ceil(nx / 16), Math.ceil(nz / 16)];
  const read = async (from: GPUBuffer, bytes: number) => {
    const back = device.createBuffer({ size: bytes, usage: USE.MAP_READ | USE.COPY_DST });
    const work = device.createCommandEncoder();
    work.copyBufferToBuffer(from, 0, back, 0, bytes);
    device.queue.submit([work.finish()]);
    await back.mapAsync(1);
    const values = new Float32Array(back.getMappedRange().slice(0));
    back.destroy();
    return values;
  };
  const self: WaveGpu = {
    steps: 0,
    async run(total) {
      for (let done = 0; done < total; done += BATCH) {
        const now = Math.min(BATCH, total - done);
        for (let s = 0; s < now; s++)
          device.queue.writeBuffer(settings, s * STRIDE, setting((self.steps + s) * scene.dt - 4 * sigma));
        const work = device.createCommandEncoder();
        const pass = work.beginComputePass();
        for (let s = 0; s < now; s++) {
          pass.setBindGroup(0, bind, [s * STRIDE]);
          pass.setPipeline(push);
          pass.dispatchWorkgroups(Math.ceil(Math.max(1, count) / 64));
          pass.setPipeline(velocity);
          pass.dispatchWorkgroups(gx, gz);
          pass.setPipeline(stress);
          pass.dispatchWorkgroups(gx, gz);
        }
        pass.end();
        device.queue.submit([work.finish()]);
        self.steps += now;
        await device.queue.onSubmittedWorkDone();
      }
    },
    async picture(field) {
      device.queue.writeBuffer(settings, 0, setting(0, FIELDS[field]));
      const work = device.createCommandEncoder();
      const pass = work.beginComputePass();
      pass.setBindGroup(0, bind, [0]);
      pass.setPipeline(picture);
      pass.dispatchWorkgroups(gx, gz);
      pass.end();
      device.queue.submit([work.finish()]);
      return read(out, n * 4);
    },
    speeds: () => read(fields, 2 * n * 4),
    destroy() {
      for (const b of [...owned, settings]) b.destroy();
    },
  };
  return self;
}

type Edge = { a: Float32Array; b: Float32Array };
