import { describe, it, expect } from 'vitest';
import { LIBRARY, mm, MHz, deg } from '@ultrasim/core';
import { DEFAULT_STATE, derive, fromRecord, setupToJson, setupFromJson, PRESETS } from './model.ts';

describe('UT model', () => {
  it('round-trips a setup file', () => {
    const s = { ...DEFAULT_STATE, gain: 41.5, blockId: 'v1-iso2400', reflectors: [{ kind: 'fbh' as const, x: 0.05, z: 0.01, d: 0.002 }] };
    expect(setupFromJson(setupToJson(s))).toEqual(s);
  });
  it('rejects foreign files and drops bad fields', () => {
    expect(() => setupFromJson('{"a":1}')).toThrow();
    expect(() => setupFromJson('not json')).toThrow();
    const s = setupFromJson(JSON.stringify({ format: 'ultrasim-ut-setup', version: 1, state: { gain: 'loud', range: 0.2, extra: 5 } }));
    expect(s.gain).toBe(DEFAULT_STATE.gain);
    expect(s.range).toBe(0.2);
    expect('extra' in s).toBe(false);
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
