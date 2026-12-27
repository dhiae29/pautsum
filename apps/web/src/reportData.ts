import {
  checklistOf,
  clockOf,
  clockText,
  idleFields,
  pulserFields,
  scanTime,
  SIMPLE_FLAWS,
  TECHNIQUE,
  type Project,
  type ReportSection,
  type Units,
} from '@ultrasim/core';
import { rowDelays, type Coverage } from '@ultrasim/physics';
import type { TFunction } from 'i18next';
import { factsOf } from './facts.ts';
import { noteText, notesOf } from './notes.ts';
import { plansOf } from './workers/plan.ts';
import { fieldsOf, getField, SPEED_FIELDS, type Section } from './store.ts';
import { factText, marked, percent, timeText, valueText } from './words.ts';

type Rows = [name: string, value: string][];
export interface ReportBlock {
  section: ReportSection;
  title: string;
  name: string;
  rows: Rows;
}
export interface ReportData {
  title: string;
  date: string;
  /** Name of the reviewer. '': a line to write on. */
  reviewer: string;
  blocks: ReportBlock[];
  notes: string[];
}

/** The words and numbers of the report, for the printed page and the Word file. */
export function reportOf(
  project: Project,
  coverage: Coverage | null,
  t: TFunction,
  unit: Units,
  language: string,
  /** Names of the built-in library in the language of the report. */
  name: (text: string) => string = (n) => n,
): ReportData {
  const plans = plansOf(project);
  const rowsOf = (fields: readonly string[], index?: number): Rows =>
    fields.map((f) => [
      t(`field.${f}` as 'field.weld.haz'),
      valueText(t, f, getField(project, f, index), unit, language),
    ]);
  const values = (section: Section, index?: number) => rowsOf(fieldsOf(project, section, index), index);
  const { part, weld, material, groups, flaws, job, access } = project;
  const jobRows = jobOf();
  const blocks: ReportBlock[] = [
    ...(jobRows.length ? [{ section: 'job' as const, title: t('step.job'), name: '', rows: jobRows }] : []),
    {
      section: 'component',
      title: t('report.component'),
      name: t(`part.${part.kind}`),
      rows: values('part'),
    },
    {
      section: 'weld',
      title: t('report.weld'),
      name: weld ? t(`part.${weld.kind}`) : t('step.noWeld'),
      rows: rowsOf(fieldsOf(project, 'weld').filter((f) => !idleFields(weld ?? {}).includes(f))),
    },
    { section: 'material', title: t('report.material'), name: name(material.name), rows: values('material') },
    ...groups.map((g, i): ReportBlock => ({
      section: 'groups',
      title: t('report.group', { name: g.name }),
      name: [g.probe?.name, g.wedge?.name].flatMap((n) => (n ? name(n) : [])).join(', '),
      rows: [
        ...values('group', i),
        ...values('probe', i),
        ...rowsOf([...pulserFields(g), ...SPEED_FIELDS, 'signal.surfaceLoss', 'signal.transfer'], i),
        ...(g.dead.length ? [[t('group.dead'), g.dead.join(', ')] as Rows[number]] : []),
        ...factsOf(project, g, plans[i] as (typeof plans)[number], 0).map((f): Rows[number] => [
          t(`explain.${f.id}.name`),
          factText(f.value, f.as, unit, language),
        ]),
      ],
    })),
    ...flaws.map((f, i): ReportBlock => ({
      section: 'flaws',
      title: t('flaw.ofFlaw', { name: f.name }),
      name:
        t(`choice.flaw.kind.${f.kind}`) +
        (SIMPLE_FLAWS.includes(f.kind) ? ` (${t('flaw.simpleShort')})` : ''),
      rows: [...values('flaws', i), ...clockRow(f.y)],
    })),
  ];
  if (project.indications.length)
    blocks.push({
      section: 'indications',
      title: t('indications.kept'),
      name: t('indications.text'),
      rows: project.indications.map((k): Rows[number] => {
        const long = (v: number | null) => (v === null ? null : factText(v, 'length', unit, language));
        const parts = [
          ['height', `${Math.round(k.height)} %`],
          ['angle', factText(k.angle, 'angle', unit, language)],
          ['across', long(k.x)],
          ['depth', long(k.z)],
          ['middle', long(k.along)],
          ['long', long(k.length) ?? t('indications.whole')],
          ['tall', k.depths && long(k.depths[1] - k.depths[0])],
          ['ligament', long(k.ligament)],
          ['hint', t(`indications.hints.${k.hint}`)],
          ['realHeight', k.real?.height ? `${Math.round(k.real.height)} %` : null],
          ['realDepth', long(k.real?.z ?? null)],
        ] as const;
        return [
          `${k.name} (${t('indications.by', { group: k.group, drop: k.drop })})`,
          parts.flatMap(([w, v]) => (v ? [`${t(`indications.${w}`)}: ${v}`] : [])).join('; '),
        ];
      }),
    });
  if (coverage)
    blocks.push({
      section: 'coverage',
      title: t('report.coverage'),
      name: t('coverage.meaning'),
      rows: [
        [t('coverage.weld'), percent(coverage.weld, unit, language)],
        ...(coverage.haz === null
          ? []
          : ([[t('coverage.haz'), percent(coverage.haz, unit, language)]] as Rows)),
      ],
    });
  for (const technique of new Set(groups.map((g) => TECHNIQUE[g.kind])))
    blocks.push({
      section: 'checklist',
      title: `${t('checklist.title')}: ${t(`checklist.tech.${technique}`)}`,
      name: t('report.checklistText'),
      rows: checklistOf(project, technique).map(({ id, field, value, note }) => [
        t(`checklist.row.${id}` as 'checklist.row.material'),
        [
          field === null ? t('checklist.missing') : valueText(t, field, value, unit, language),
          note.clause && `${t('checklist.clause')}: ${note.clause}`,
          note.limit && `${t('checklist.limit')}: ${note.limit}`,
        ]
          .filter(Boolean)
          .join('; '),
      ]),
    });
  groups.forEach((g, i) => {
    const plan = plans[i] as (typeof plans)[number];
    const rows = plan.beams.flatMap((beam, n): Rows => {
      const { elements } = beam;
      const laws = rowDelays(project, g, plan, n);
      if (!laws || !elements) return [];
      const words = {
        n: n + 1,
        angle: factText(beam.angle, 'angle', unit, language),
        from: elements[0],
        to: elements[1],
      };
      return laws.map((delays, r) => [
        laws.length > 1
          ? t('report.lawRow', { ...words, row: r + 1, skew: factText(g.steer, 'angle', unit, language) })
          : t('report.law', words),
        delays.map((d) => marked((d * 1e9).toFixed(0), unit, language)).join('  '),
      ]);
    });
    if (rows.length)
      blocks.push({
        section: 'laws',
        title: `${t('report.laws')}: ${t('report.group', { name: g.name })}`,
        name: t('report.lawsText'),
        rows,
      });
  });
  return {
    reviewer: job.reviewer,
    title: `${t('report.heading')}: ${project.name}`,
    date: new Intl.DateTimeFormat(language, { dateStyle: 'medium', numberingSystem: 'latn' }).format(
      new Date(),
    ),
    blocks,
    notes: notesOf(project, plans, coverage).map((n) => {
      const { title, text, group } = noteText(t, n, project, unit, language);
      return `${group ? `${group}: ` : ''}${title}. ${text}`;
    }),
  };

  /** Only what is filled in. */
  function jobOf(): Rows {
    const rows: Rows = [];
    for (const k of ['client', 'number', 'revision'] as const) if (job[k]) rows.push([t(`job.${k}`), job[k]]);
    if (job.codes.length) rows.push([t('job.codes'), job.codes.join('; ')]);
    for (const k of ['process', 'position'] as const)
      if (job[k] !== 'unknown')
        rows.push([t(`field.job.${k}`), valueText(t, `job.${k}`, job[k], unit, language)]);
    for (const k of ['sides', 'faces'] as const)
      if (access[k] !== 'both')
        rows.push([t(`field.access.${k}`), valueText(t, `access.${k}`, access[k], unit, language)]);
    for (const o of access.obstructions)
      rows.push([
        `${o.name} (${t(`choice.access.face.${o.face}`)})`,
        `${valueText(t, 'access.from', o.from, unit, language)} … ${valueText(t, 'access.to', o.to, unit, language)}`,
      ]);
    const time = scanTime(job);
    if (time !== null) rows.push([t('job.time'), timeText(t, time, unit, language)]);
    return rows;
  }
  function clockRow(y: number): Rows {
    const clock = clockOf(project, y);
    return clock === null ? [] : [[t('flaw.clock'), clockText(clock)]];
  }
}
