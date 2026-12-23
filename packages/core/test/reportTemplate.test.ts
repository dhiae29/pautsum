import { expect, test } from 'vitest';
import { defaultReportTemplate, readReportTemplate, writeReportTemplate } from '../src/index.ts';

const full = defaultReportTemplate('Full');
const damaged = (change: object) => readReportTemplate(JSON.stringify({ ...full, ...change }));

test('a template survives writing and reading', () => {
  const short = { ...full, name: 'قصير', sections: ['weld' as const], pictures: [], fields: [] };
  for (const template of [full, short])
    expect(readReportTemplate(writeReportTemplate(template))).toEqual({ ok: true, template });
});

test('damaged input gives a reason and never throws', () => {
  for (const text of [
    '',
    '{',
    'null',
    '[]',
    '7',
    '{"format":"ultrasim-project","version":1}',
    '['.repeat(1e5),
  ])
    expect(readReportTemplate(text)).toEqual({ ok: false, reason: 'notTemplate' });
  expect(readReportTemplate(' '.repeat(500_001))).toEqual({ ok: false, reason: 'tooLarge' });
  expect(damaged({ version: 3 })).toEqual({ ok: false, reason: 'newer' });
  for (const change of [
    { version: 0 },
    { name: ' ' },
    { sections: ['weld', 'verdict'] },
    { sections: undefined },
    { pictures: 'section' },
    { fields: [null] },
    { logo: 'https://example.com/logo.png' },
    { logo: 'data:image/svg+xml;base64,PHN2Zz4=' },
  ])
    expect(damaged(change)).toEqual({ ok: false, reason: 'invalid' });
});

test('a template of version 1 opens, and leaves out what it did not know', () => {
  const old = { ...full, version: 1, sections: ['weld'], fields: ['date'], logo: undefined };
  expect(readReportTemplate(JSON.stringify(old))).toEqual({
    ok: true,
    template: { ...full, sections: ['weld'], fields: ['date'], logo: null },
  });
});
