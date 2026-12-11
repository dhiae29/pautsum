// Every key used in the source exists in English, and every language has every English key.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import en from './en.json';
import fr from './fr.json';
import ar from './ar.json';

const src = fileURLToPath(new URL('..', import.meta.url));
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !f.endsWith('.test.ts') ? [p] : []; });

describe('i18n', () => {
  it('every literal t() key used in the source exists in en.json', () => {
    const used = new Set<string>();
    for (const f of files(src)) for (const m of readFileSync(f, 'utf8').matchAll(/\bt\('([a-zA-Z0-9.-]+)'/g)) used.add(m[1] as string);
    const missing = [...used].filter((k) => !(k in en));
    expect(missing).toEqual([]);
  });
  for (const [name, msgs] of [['fr', fr], ['ar', ar]] as const) {
    it(`${name} has every English key and the same placeholders`, () => {
      const missing = Object.keys(en).filter((k) => !(k in msgs));
      expect(missing).toEqual([]);
      const ph = (s: string): string => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
      const bad = Object.keys(en).filter((k) => ph(en[k as keyof typeof en]) !== ph((msgs as Record<string, string>)[k] ?? ''));
      expect(bad).toEqual([]);
    });
  }
});
