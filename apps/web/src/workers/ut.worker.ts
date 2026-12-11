// Synthesizes conventional A-scans off the main thread. Replies carry the request id so the UI can drop stale ones.
import { conventionalAScan, type ConventionalSetup } from '@ultrasim/core';

export interface UtRequest { id: number; setup: ConventionalSetup }
export interface UtReply { id: number; data: Float32Array; dt: number; nearField: number; dEff: number; lambda: number; ms: number }

self.onmessage = (e: MessageEvent<UtRequest>) => {
  const t = performance.now();
  const r = conventionalAScan(e.data.setup);
  const reply: UtReply = { id: e.data.id, data: r.trace.data, dt: r.trace.dt, nearField: r.nearField, dEff: r.dEff, lambda: r.lambda, ms: performance.now() - t };
  (self as unknown as Worker).postMessage(reply, [r.trace.data.buffer]);
};
