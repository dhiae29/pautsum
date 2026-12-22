import type { Project, ReportSection, Units } from '@ultrasim/core';
import type { Coverage } from '@ultrasim/physics';
import type { TFunction } from 'i18next';
import { factsOf } from './facts.ts';
import { noteText, notesOf } from './notes.ts';
import { plansOf } from './plan.ts';
import { fieldsOf, getField, type Section } from './store.ts';
import { factText, percent, valueText } from './words.ts';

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
): ReportData {
  const plans = plansOf(project);
  const values = (section: Section, index?: number): Rows =>
    fieldsOf(project, section, index).map((f) => [
      t(`field.${f}` as 'field.weld.haz'),
      valueText(t, f, getField(project, f, index), unit),
    ]);
  const { part, weld, material, groups, flaws } = project;
  const blocks: ReportBlock[] = [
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
      rows: values('weld'),
    },
    { section: 'material', title: t('report.material'), name: material.name, rows: values('material') },
    ...groups.map((g, i): ReportBlock => ({
      section: 'groups',
      title: t('report.group', { name: g.name }),
      name: [g.probe?.name, g.wedge?.name].filter(Boolean).join(', '),
      rows: [
        ...values('group', i),
        ...values('probe', i),
        ...factsOf(project, g, plans[i] as (typeof plans)[number], 0).map((f): Rows[number] => [
          t(`explain.${f.id}.name`),
          factText(f.value, f.as, unit, language),
        ]),
      ],
    })),
    ...flaws.map((f, i): ReportBlock => ({
      section: 'flaws',
      title: t('flaw.ofFlaw', { name: f.name }),
      name: t(`choice.flaw.kind.${f.kind}`),
      rows: values('flaws', i),
    })),
  ];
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
  return {
    title: `${t('report.heading')}: ${project.name}`,
    date: new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date()),
    blocks,
    notes: notesOf(project, plans, coverage).map((n) => {
      const { title, text, group } = noteText(t, n, project, unit, language);
      return `${group ? `${group}: ` : ''}${title}. ${text}`;
    }),
  };
}
