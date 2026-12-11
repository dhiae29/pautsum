// Synthesizes the TOFD D-scan (and the A-scan at the current scan position) off the main thread.
// Replies carry the request id so the UI can drop stale ones.
import { tofdGeometry, tofdDScan, type TofdSetup, type Flaw, type GrainSeed } from '@ultrasim/core';

export interface TofdRequest {
  id: number;
  setup: TofdSetup;
  flaws: Flaw[];
  grain: GrainSeed[];
  grainLevel: number;
  blockLength: number;
  attenuationDbPerM: number;
  /** Scan positions along the weld (m). */
  ys: number[];
}
export interface TofdReply { id: number; rows: Float32Array; samples: number; dt: number; t0: number; ms: number }

self.onmessage = (e: MessageEvent<TofdRequest>) => {
  const t = performance.now(), q = e.data, geometry = tofdGeometry(q.setup);
  const d = tofdDScan({ setup: q.setup, geometry, flaws: q.flaws, grain: q.grain, grainLevel: q.grainLevel, blockLength: q.blockLength, attenuationDbPerM: q.attenuationDbPerM }, q.ys);
  const reply: TofdReply = { id: q.id, rows: d.rows, samples: d.samples, dt: d.dt, t0: d.t0, ms: performance.now() - t };
  (self as unknown as Worker).postMessage(reply, [d.rows.buffer]);
};
