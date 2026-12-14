import { describe, it, expect } from 'vitest';
import { LIBRARY, conventionalAScan, mm, MHz, deg } from '@ultrasim/core';
import { DEFAULT_STATE, derive, fromRecord, setupToJson, setupFromJson, PRESETS } from './model.ts';

describe('UT model', () => {
  it('round-trips a setup file', () => {
    const s = { ...DEFAULT_STATE, gain: 41.5, blockId: 'v1-iso2400', reflectors: [{ kind: 'fbh' as const, x: 0.05, z: 0.01, d: 0.002 }] };
    expect(setupFromJson(setupToJson(s))).toEqual(s);
  });
  it('rejects foreign files, drops unknown fields and fills missing ones', () => {
    expect(() => setupFromJson('{"a":1}')).toThrow();
    expect(() => setupFromJson('not json')).toThrow();
    const s = setupFromJson(JSON.stringify({ format: 'ultrasim-ut-setup', version: 1, state: { range: 0.2, extra: 5 } }));
    expect(s.gain).toBe(DEFAULT_STATE.gain);
    expect(s.range).toBe(0.2);
    expect('extra' in s).toBe(false);
  });
  it('rejects a file with any value the app cannot use', () => {
    const bad: Record<string, unknown>[] = [
      { materialId: 'steel' }, { blockId: 'nope' }, { libraryId: 'nope' }, { gain: 'loud' }, { gateA: null }, { gateA: {} },
      { gateB: { start: 0, width: 0.01, threshold: 5 } }, { reflectors: [null] }, { reflectors: [{ kind: 'bomb', x: 0, z: 0.01, d: 0.002 }] },
      { range: 1e6 }, { thickness: 0 }, { frequency: 0 }, { legs: 1e9 }, { dac: [{ s: 0.01 }] }, { waveMode: 'X' }, { cLOverride: 1 },
    ];
    for (const state of bad) expect(() => setupFromJson(JSON.stringify({ format: 'ultrasim-ut-setup', version: 1, state })), JSON.stringify(state)).toThrow();
  });
  it('accepts every example, and limits rounded in inches', () => {
    for (const p of PRESETS) { const s = { ...DEFAULT_STATE, ...p.state }; expect(setupFromJson(setupToJson(s))).toEqual(s); }
    expect(setupFromJson(setupToJson({ ...DEFAULT_STATE, crystalD: 0.118 * 25.4e-3 })).crystalD).toBeCloseTo(3 * mm, 5);
  });
  it('keeps holes inside a plate made thinner, without losing their depth', () => {
    const s = { ...DEFAULT_STATE, reflectors: [{ kind: 'sdh' as const, x: 0.1, z: 35 * mm, d: 2 * mm }] };
    expect(derive({ ...s, thickness: 20 * mm }).reflectors[0]?.z).toBeCloseTo(19 * mm, 12);
    expect(derive({ ...s, thickness: 60 * mm }).reflectors[0]?.z).toBeCloseTo(35 * mm, 12);
  });
  it('an angle probe at 0° sees the back wall with the L wave; the S wave warns that there is none', () => {
    const s = { ...DEFAULT_STATE, nominalAngle: 0, reflectors: [] }, L = derive({ ...s, waveMode: 'L' }), S = derive(s);
    expect(conventionalAScan(L.setup!).echoes[0]).toMatchObject({ kind: 'backwall', s: 25 * mm });
    expect(L.warnings).not.toContain('ut.warn.zeroShear');
    expect(S.warnings).toContain('ut.warn.zeroShear');
  });
  it('applies a rectangular angle-probe record', () => {
    const r = LIBRARY.find((x) => x.id === 'generic-angle-4MHz-8x9-S60');
    expect(r).toBeDefined();
    const p = fromRecord(r!);
    expect(p).toMatchObject({ probeKind: 'angle', crystalShape: 'rect', waveMode: 'S', libraryId: r!.id });
    expect(p.crystalD).toBeCloseTo(8 * mm, 12);
    expect(p.crystalB).toBeCloseTo(9 * mm, 12);
    expect(p.frequency).toBeCloseTo(4 * MHz, 3);
    expect(p.nominalAngle).toBeCloseTo(60 * deg, 12);
  });
  it('a block replaces the plate and its reflectors', () => {
    const d = derive({ ...DEFAULT_STATE, blockId: 'v1-iso2400' });
    expect(d.profile).not.toBeNull();
    expect(d.thickness).toBeCloseTo(0.1, 12);
    expect(d.blockLength).toBeCloseTo(0.3, 12);
    expect(d.setup?.reflectors).toEqual([]);
    expect(d.warnings).toContain('ut.warn.blockPartial');
  });
  it('an unknown or unmodelled block falls back to the plate', () => {
    expect(derive({ ...DEFAULT_STATE, blockId: 'v2-iso7963' }).profile).toBeNull();
    expect(derive({ ...DEFAULT_STATE, blockId: 'nope' }).block.id).toBe('plate-generic');
  });
  it('every preset derives a runnable setup', () => {
    for (const p of PRESETS) expect(derive({ ...DEFAULT_STATE, ...p.state }).setup, p.id).not.toBeNull();
  });
});
