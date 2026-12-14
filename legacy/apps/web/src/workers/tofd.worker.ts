// Synthesizes the TOFD D-scan (and the A-scan at the current scan position) off the main thread.
import { tofdGeometry, tofdDScan, type TofdSetup, type Flaw, type GrainSeed } from '@ultrasim/core';

export interface TofdRequest {
  setup: TofdSetup;
  flaws: Flaw[];
  grain: GrainSeed[];
  grainLevel: number;
  scanLength: number;
  attenuationDbPerM: number;
  /** Scan positions along the weld (m). */
  ys: number[];
}
export interface TofdReply { rows: Float32Array; samples: number; dt: number; t0: number }

self.onmessage = (e: MessageEvent<TofdRequest>) => {
  const { ys, ...q } = e.data;
  const reply: TofdReply = tofdDScan({ ...q, geometry: tofdGeometry(q.setup) }, ys);
  (self as unknown as Worker).postMessage(reply, [reply.rows.buffer]);
};
