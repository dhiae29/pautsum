import {
  checkProject,
  needsFlat,
  type Check,
  type Field,
  type Group,
  type Project,
  type Units,
} from '@ultrasim/core';
import {
  review,
  reviewSetup,
  reviewFlaws,
  type Coverage,
  type FlawNote,
  type GroupPlan,
  type Note,
  type SetupNote,
} from '@ultrasim/physics';
import type { TFunction } from 'i18next';
import type { Section } from './store.ts';
import { factText, marked, valueText } from './words.ts';

export type AnyNote = Check | Note | FlawNote | SetupNote | { code: 'gap'; share: number };

/** Does no group count for the coverage? Such as a scan along the weld alone. */
export const noneCounted = (groups: readonly Group[]) =>
  groups.length > 0 &&
  groups.every((g) => ['tfm', 'zonal', 'through', 'surface'].includes(g.kind) || needsFlat(g));

/** Only TFM groups: nothing counts as coverage, the sensitivity map shows what they see. */
export const tfmOnly = (groups: readonly { kind: string }[]) =>
  groups.length > 0 && groups.every((g) => g.kind === 'tfm');

/** Everything worth knowing about this project, from the geometry to the coverage. */
export const notesOf = (
  project: Project,
  plans: readonly GroupPlan[],
  coverage: Coverage | null,
): AnyNote[] => [
  ...checkProject(project),
  ...review(project, plans),
  ...reviewSetup(project, plans),
  ...reviewFlaws(project),
  // Nothing is counted, so there is no gap to name either.
  ...(coverage && coverage.weld < 1 && !noneCounted(project.groups)
    ? [{ code: 'gap' as const, share: 1 - coverage.weld }]
    : []),
];

const ON_SIGNALS: string[] = ['prfHigh', 'samplingLow', 'transferOff', 'filterOff', 'pulseOff', 'rangeShort'];

/** Where a click on a note leads. */
export function placeOf(n: AnyNote): Section {
  if ('step' in n) return n.step;
  if (n.code === 'gap') return 'coverage';
  if ('flaw' in n) return 'flaws';
  if (n.code === 'noAccess' || n.code === 'obstructed') return 'job';
  if (n.code === 'paceHigh') return 'job';
  if (ON_SIGNALS.includes(n.code)) return 'signals';
  if (n.code === 'noSpeed') return 'material';
  return n.code === 'noProbe' || n.code === 'needs' || n.code === 'exitPoint' ? 'probe' : 'group';
}

export function noteText(t: TFunction, n: AnyNote, project: Project, unit: Units, language: string) {
  const angle = (v: number) => factText(v, 'angle', unit, language);
  /** A loss without its minus. */
  const loss = (v: number) => factText(Math.abs(v), 'level', unit, language);
  const hertz = (v: number) => valueText(t, 'signal.prf', Math.floor(v), unit, language);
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
      case 'prfHigh':
        return [t('check.prfHigh'), t('check.prfHighDo', { most: hertz(n.most) })];
      case 'paceHigh': {
        const most = valueText(t, 'job.pace', Math.floor(n.most * 1e4) / 1e4, unit, language);
        return [t('check.paceHigh', { lost: Math.round(n.lost * 100) }), t('check.paceHighDo', { most })];
      }
      case 'samplingLow':
      case 'filterOff':
        return [
          t(`check.${n.code}`, { level: loss(n.level) }),
          t(`check.${n.code}Do`, { level: loss(n.level) }),
        ];
      case 'transferOff': {
        const code = n.level > 0 ? 'transferLow' : 'transferHigh';
        return [t(`check.${code}`, { level: loss(n.level) }), t(`check.${code}Do`)];
      }
      case 'deadElements':
        return [
          t('check.deadElements', { count: n.count, of: n.of }),
          t('check.deadElementsDo', { level: loss(n.level) }),
        ];
      case 'steerWeak':
        return [t('check.steerWeak', { count: n.count, level: loss(n.level) }), t('check.steerWeakDo')];
      case 'noFocus':
        return [
          t('check.noFocus'),
          t('check.noFocusDo', { near: factText(n.near, 'length', unit, language) }),
        ];
      case 'pulseOff': {
        const best = factText(n.best, 'time', unit, language);
        return [t('check.pulseOff', { level: loss(n.level) }), t('check.pulseOffDo', { best })];
      }
      case 'rangeShort':
        return [
          t('check.rangeShort'),
          t('check.rangeShortDo', { need: factText(n.need, 'length', unit, language) }),
        ];
      case 'zoneFar':
        return n.count
          ? [t('check.zoneFar', { count: n.count }), t('check.zoneFarDo')]
          : [t('check.zoneNone'), t('check.zoneNoneDo')];
      case 'zoneOff':
        return [t('check.zoneOff', { count: n.count, worst: angle(n.worst) }), t('check.zoneOffDo')];
      case 'layerShort':
        return [
          t('check.layerShort'),
          t('check.layerShortDo', { least: factText(n.least, 'length', unit, language) }),
        ];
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
