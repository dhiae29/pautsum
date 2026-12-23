import { checkProject, type Check, type Field, type Project, type Units } from '@ultrasim/core';
import {
  review,
  reviewFlaws,
  type Coverage,
  type FlawNote,
  type GroupPlan,
  type Note,
} from '@ultrasim/physics';
import type { TFunction } from 'i18next';
import type { Section } from './store.ts';
import { factText, marked } from './words.ts';

export type AnyNote = Check | Note | FlawNote | { code: 'gap'; share: number };

/** Everything worth knowing about this project, from the geometry to the coverage. */
/** Only TFM groups: nothing counts as coverage, the sensitivity map shows what they see. */
export const tfmOnly = (groups: readonly { kind: string }[]) =>
  groups.length > 0 && groups.every((g) => g.kind === 'tfm');

export const notesOf = (
  project: Project,
  plans: readonly GroupPlan[],
  coverage: Coverage | null,
): AnyNote[] => [
  ...checkProject(project),
  ...review(project, plans),
  ...reviewFlaws(project),
  // Only TFM groups: nothing is counted, so there is no gap to name either.
  ...(coverage && coverage.weld < 1 && !tfmOnly(project.groups)
    ? [{ code: 'gap' as const, share: 1 - coverage.weld }]
    : []),
];

/** Where a click on a note leads. */
export function placeOf(n: AnyNote): Section {
  if ('step' in n) return n.step;
  if (n.code === 'gap') return 'coverage';
  if ('flaw' in n) return 'flaws';
  if (n.code === 'noAccess' || n.code === 'obstructed') return 'job';
  if (n.code === 'noSpeed') return 'material';
  return n.code === 'noProbe' || n.code === 'needs' || n.code === 'exitPoint' ? 'probe' : 'group';
}

export function noteText(t: TFunction, n: AnyNote, project: Project, unit: Units, language: string) {
  const angle = (v: number) => factText(v, 'angle', unit, language);
  const names = 'fields' in n ? n.fields.map((f: Field) => t(`field.${f}`)).join(', ') : '';
  const of = 'group' in n && n.group !== undefined ? project.groups[n.group]?.name : undefined;
  const group =
    'flaw' in n
      ? t('flaw.ofFlaw', { name: project.flaws[n.flaw]?.name })
      : of === undefined
        ? null
        : t('check.needsGroup', { name: of });
  const words = (): [title: string, text: string] => {
    switch (n.code) {
      case 'missing':
        return [t('check.missing', { what: t(`record.${n.type}`) }), t('check.missingDo', { names })];
      case 'needs':
        return [t('check.needs'), t('check.needsDo', { names })];
      case 'noWave':
        return [t('check.noWave', { count: n.count }), t('check.noWaveDo')];
      case 'lobe': {
        const level = factText(n.level, 'level', unit, language);
        return [t('check.lobe', { angle: angle(n.angle) }), t('check.lobeDo', { level })];
      }
      case 'modeChange': {
        const share = Math.round(n.share * 100);
        return [t('check.modeChange', { angle: angle(n.angle) }), t('check.modeChangeDo', { share })];
      }
      case 'flawSmall':
        return [
          t('check.flawSmall'),
          t('check.flawSmallDo', { least: factText(n.least, 'length', unit, language) }),
        ];
      case 'gap': {
        const share = n.share < 0.001 ? '< 0.1' : (Math.ceil(n.share * 1000) / 10).toFixed(1);

        return [t('check.gap', { share: marked(share, unit, language) }), t('check.gapDo')];
      }
      default:
        return [t(`check.${n.code}`), t(`check.${n.code}Do`)];
    }
  };
  const [title, text] = words();
  return { title, text, group };
}
