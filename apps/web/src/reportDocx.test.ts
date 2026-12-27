import {
  defaultProject,
  defaultReportTemplate,
  METRIC,
  newFlaw,
  type Project,
  type ReportSection,
  type ReportTemplate,
  TEMPLATES,
} from '@ultrasim/core';
import type { Coverage } from '@ultrasim/physics';
import i18next from 'i18next';
import { inflateRawSync } from 'node:zlib';
import { beforeAll, expect, test, vi } from 'vitest';
import en from './i18n/en.json';
import { reportOf } from './reportData.ts';
import { reportDocx } from './reportDocx.ts';

// It draws on the page and reads its address, and there is no page here.
vi.mock('./workers/runner.ts', () => ({ runner: undefined }));

const i18n = i18next.createInstance();
beforeAll(() =>
  i18n.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } }),
);

const png = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);
const all = defaultReportTemplate('All');
const plate = TEMPLATES.plate(defaultProject('Tank <7> & lid'));
const project = { ...plate, flaws: [newFlaw(plate, 'fusion', 'A')] };
/** The report reads only these two numbers. */
const coverage = { weld: 0.9, haz: null } as Coverage;

/** The files in a zip, read by its central directory. */
function unzip(bytes: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  const end = bytes.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  let at = bytes.readUInt32LE(end + 16);
  for (let i = bytes.readUInt16LE(end + 10); i > 0; i--) {
    const [size, name, extra, comment] = [20, 28, 30, 32].map((o) =>
      o === 20 ? bytes.readUInt32LE(at + o) : bytes.readUInt16LE(at + o),
    ) as [number, number, number, number];
    const local = bytes.readUInt32LE(at + 42);
    const from = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(from, from + size);
    const packed = bytes.readUInt16LE(at + 10) === 8;
    files.set(
      bytes.toString('utf8', at + 46, at + 46 + name),
      (packed ? inflateRawSync(data) : data).toString('utf8'),
    );
    at += 46 + name + extra + comment;
  }
  return files;
}

async function made(template: ReportTemplate, direction: 'ltr' | 'rtl' = 'ltr', of: Project = project) {
  const report = reportOf(of, coverage, i18n.t, METRIC, 'en');
  const blob = await reportDocx(report, template, { section: png }, i18n.t, direction);
  const bytes = Buffer.from(await blob.arrayBuffer());
  expect(bytes.toString('latin1', 0, 4)).toBe('PK\x03\x04');
  const files = unzip(bytes);
  return { files, xml: files.get('word/document.xml') ?? '' };
}

test('the Word file holds the title, the notice, the values in mm and the drawing', async () => {
  const { files, xml } = await made(all);
  expect(xml).toContain('Scan plan: Tank &lt;7&gt; &amp; lid');
  expect(xml).toContain(en.app.notice);
  expect(xml).toContain(en.report.model);
  expect(xml).toContain('20 mm');
  expect(xml).toContain('Prepared by');
  expect(xml).toContain('<w:drawing>');
  // An explicit "not bold" would win over the heading style.
  expect(xml).not.toContain('<w:b w:val="false"/>');
  expect([...files.keys()].some((name) => /^word\/media\/.+\.png$/.test(name))).toBe(true);
  expect(xml).not.toMatch(/\b(accept|reject)/i);
});

/** Only the headings: a table may hold the same word. */
const headingsOf = (xml: string) =>
  xml
    .split('</w:p>')
    .filter((p) => p.includes('w:val="Heading'))
    .join('');

test('what the template turns off is left out, the notice never', async () => {
  const headings: [ReportSection, string][] = [
    ['component', '>Component<'],
    ['weld', '>Weld<'],
    ['material', '>Material<'],
    ['groups', '>Group 2<'],
    ['flaws', '>Flaw A<'],
    ['coverage', '>Coverage<'],
    ['notes', '>Warnings<'],
  ];
  for (const [section, heading] of headings) {
    expect(headingsOf((await made(all)).xml)).toContain(heading);
    const { xml } = await made({ ...all, sections: all.sections.filter((s) => s !== section) });
    expect(headingsOf(xml)).not.toContain(heading);
  }
  const { files, xml } = await made({ ...all, sections: [], pictures: [], fields: [] });
  expect(xml).toContain(en.app.notice);
  expect(xml).not.toContain('<w:drawing>');
  expect(xml).not.toContain('Prepared by');
  expect([...files.keys()].some((name) => name.endsWith('.png'))).toBe(false);
});

test('a right-to-left report turns paragraphs, words and tables, but not the values', async () => {
  const { xml } = await made(all, 'rtl', { ...project, name: 'خزان' });
  expect(xml).toContain('خزان');
  expect(xml).toContain('<w:bidi/>');
  expect(xml).toContain('<w:rtl/>');
  expect(xml).toContain('<w:bidiVisual/>');
  const value = xml.split('<w:p>').find((p) => p.includes('20 mm'));
  expect(value).not.toMatch(/<w:(bidi|rtl)\/>/);
  expect((await made(all)).xml).not.toMatch(/<w:(bidi|rtl|bidiVisual)\/>/);
});

test('a part without a weld and a name with control characters still give a sound file', async () => {
  const { xml } = await made(all, 'ltr', TEMPLATES.shaft(defaultProject('A\u0001B\uD800C')));
  expect(xml).toContain('A B C');
  // A table without rows makes Word call the file damaged.
  for (const table of xml.split('<w:tbl>').slice(1)) expect(table.split('</w:tbl>')[0]).toContain('<w:tr>');
});

test('job data, checklist, focal laws, reviewer and logo are in the Word file', async () => {
  const pipe = TEMPLATES.pipe(defaultProject('Line 4'));
  const flaw = { ...newFlaw(pipe, 'fusion', 'A'), y: 0 };
  const of: Project = {
    ...pipe,
    flaws: [flaw],
    job: {
      ...pipe.job,
      client: 'Client & Co',
      number: 'J-77',
      reviewer: 'R. Viewer',
      codes: ['ISO 13588:2019'],
      zero: '3',
      length: 6,
      passes: 2,
      pace: 0.05,
    },
    access: {
      sides: 'before',
      faces: 'both',
      obstructions: [{ name: 'Lug', face: 'top', from: 0.3, to: 0.35 }],
    },
  };
  const logo = `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
  const { files, xml } = await made(
    { ...all, sections: [...all.sections, 'laws'], pictures: [], logo },
    'ltr',
    of,
  );
  for (const text of [
    'Client &amp; Co',
    'J-77',
    'Reviewed by: R. Viewer',
    'ISO 13588:2019',
    '3:00',
    '4 min',
    'Lug',
    '300 mm … 350 mm',
    'Checklist: PAUT',
    'Focal laws: Group',
  ])
    expect(xml).toContain(text);
  expect([...files.keys()].some((name) => name.endsWith('.png'))).toBe(true);
  // The list of delays is long, so it is not in the full report.
  expect((await made(all, 'ltr', of)).xml).not.toContain('Focal laws');
});
