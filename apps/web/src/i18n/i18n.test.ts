import { LIBRARY, BLOCKS } from '@ultrasim/core';
import { expect, it } from 'vitest';
import ar from './ar.json';
import en from './en.json';
import fr from './fr.json';

const flat = (o: object, path = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]: [string, unknown]) =>
    typeof v === 'string' ? [[path + k, v] as [string, string]] : flat(v as object, `${path}${k}.`),
  );
const holes = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort().join();
const english = new Map(flat(en));

it.each([
  ['fr', fr],
  ['ar', ar],
] as const)('%s: every text, with the same places for values, and every form of a plural', (lng, file) => {
  const { names, ...texts } = file;
  const own = new Map(flat(texts));
  expect([...english.keys()].filter((k) => !own.has(k))).toEqual([]);
  const forms = new Intl.PluralRules(lng).resolvedOptions().pluralCategories;
  for (const [key, text] of own) {
    const base = key.replace(/_(zero|two|few|many)$/, '_other');
    expect(holes(text), key).toBe(holes(english.get(base) ?? 'no such key'));
    if (key.endsWith('_other'))
      for (const f of forms) expect(own.has(key.replace(/other$/, f)), key).toBe(true);
  }
  // Library records without a maker carry words, so their names and all notes need a translation.
  const records = [...LIBRARY.map((e) => ({ ...e.record, type: e.type })), ...BLOCKS];
  const words = records.flatMap((r) => [
    ...(/^Example/.test(r.name) || !('maker' in r) ? [r.name] : []),
    ...(r.note ? [r.note] : []),
  ]);
  expect([...new Set(words)].filter((w) => w !== 'TOFD' && !Object.hasOwn(names, w))).toEqual([]);
});

it('no language says accept or reject, but the one notice that the app never does', () => {
  const judged = (file: object, words: RegExp) =>
    flat(file)
      .filter(([, v]) => words.test(v))
      .map(([k]) => k);
  expect(judged(en, /\b(accept|reject)/i)).toEqual(judged(fr, /\b(accept|rejet)/i));
  expect(judged(ar, /مقبول|مرفوض/)).toEqual(judged(en, /\b(accept|reject)/i));
});
