// Beam map of one beam, off the main thread. Separate from the scan, so choosing another beam does not recompute the scan.
import { arrayLayout, beamLaw, beamField, elementRays, type ArraySetup, type BeamSpec, type Grid } from '@ultrasim/core';

export interface FieldRequest { setup: ArraySetup; beam: BeamSpec; grid: Grid }
export interface FieldReply { img: Float32Array; grid: Grid; peak: number }

self.onmessage = (e: MessageEvent<FieldRequest>) => {
  const { setup, beam, grid } = e.data, L = arrayLayout(setup), law = beamLaw(L, beam)?.law ?? [], a = beam.first, b = a + beam.count;
  const img = beamField(elementRays(setup.frequency, setup.width, L.c2, L.wedge), L.xs.subarray(a, b), L.hs.subarray(a, b), law, setup.frequency, grid, setup.thickness);
  const reply: FieldReply = { img, grid, peak: img.reduce((m, v) => Math.max(m, v), 0) };
  (self as unknown as Worker).postMessage(reply, [img.buffer]);
};
