import {
  criticalAngle,
  grainBend,
  grainSpeed,
  lateralTime,
  legLength,
  nearFieldRound,
  pairsOf,
  pcsFor,
  platePulse,
  plateSpeed,
  refract,
  skipSpacing,
  tipTime,
} from '@ultrasim/physics';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Window, plain } from './Dialogs.tsx';
import { usePrefs, useUi } from '../ui.ts';
import { factText, numberText, readNumber, unitSign, valueText } from '../words.ts';

import type { Units } from '@ultrasim/core';
import type { TFunction } from 'i18next';

type Fields = Record<string, number>;
interface Lesson {
  id: 'snell' | 'near' | 'tofd' | 'skip' | 'tfm' | 'grain' | 'htha' | 'plate';
  /** Input fields, with their starting values in SI. */
  inputs: Fields;
  /** The result lines, from the inputs. Each has a field for its unit, and the text key for its label. */
  results: (v: Fields, t: TFunction, unit: Units, lang: string) => { key: string; text: string }[];
}

// Formulas: the physics functions named here have their source comments and golden tests (VALIDATION.md).
const LESSONS: Lesson[] = [
  {
    id: 'snell',
    inputs: { 'wedge.velocity': 2330, 'material.cL': 5900, 'wedge.angle': 20 },
    results: (v, t, unit) => {
      const bent = refract(v['wedge.angle'] ?? 0, v['wedge.velocity'] ?? 1, v['material.cL'] ?? 1);
      const critical = criticalAngle(v['wedge.velocity'] ?? 1, v['material.cL'] ?? 1);
      return [
        {
          key: 'lessons.snell.angle',
          text: bent === null ? t('lessons.snell.none') : valueText(t, 'group.angle', bent, unit),
        },
        {
          key: 'lessons.snell.critical',
          text: critical === null ? '-' : valueText(t, 'group.angle', critical, unit),
        },
      ];
    },
  },
  {
    id: 'near',
    inputs: { 'probe.frequency': 5e6, 'probe.diameter': 0.01, 'material.cL': 5900 },
    results: (v, t, unit) => {
      const wave = (v['material.cL'] ?? 0) / (v['probe.frequency'] ?? 1);
      return [
        { key: 'lessons.near.wavelength', text: valueText(t, 'part.thickness', wave, unit) },
        {
          key: 'lessons.near.length',
          text: valueText(t, 'part.thickness', nearFieldRound(v['probe.diameter'] ?? 0, wave), unit),
        },
      ];
    },
  },
  {
    id: 'tofd',
    inputs: { 'part.thickness': 0.02, 'group.angle': 60, 'material.cL': 5900 },
    results: (v, t, unit, lang) => {
      const depth = (v['part.thickness'] ?? 0) / 2;
      const pair = { pcs: pcsFor(depth, v['group.angle'] ?? 0), c: v['material.cL'] ?? 1 };
      return [
        { key: 'lessons.tofd.pcs', text: valueText(t, 'part.thickness', pair.pcs, unit) },
        {
          key: 'lessons.tofd.lateral',
          text: factText(lateralTime(pair), 'time', unit, lang),
        },
        {
          key: 'lessons.tofd.tip',
          text: factText(tipTime(pair, depth), 'time', unit, lang),
        },
      ];
    },
  },
  {
    id: 'skip',
    inputs: { 'part.thickness': 0.02, 'group.angle': 60 },
    results: (v, t, unit) => [
      {
        key: 'lessons.skip.leg',
        text: valueText(
          t,
          'part.thickness',
          legLength(v['part.thickness'] ?? 0, v['group.angle'] ?? 0),
          unit,
        ),
      },
      {
        key: 'lessons.skip.spacing',
        text: valueText(
          t,
          'part.thickness',
          skipSpacing(v['part.thickness'] ?? 0, v['group.angle'] ?? 0),
          unit,
        ),
      },
    ],
  },
  {
    id: 'tfm',
    inputs: { 'probe.elements': 16 },
    results: (v) => [{ key: 'lessons.tfm.pairs', text: String(pairsOf(v['probe.elements'] ?? 0)) }],
  },
  {
    id: 'grain',
    inputs: { 'group.angle': 20 },
    results: (v, _t, unit, lang) => {
      const angle = v['group.angle'] ?? 0;
      return (['L', 'T'] as const).flatMap((wave) => [
        {
          key: `lessons.grain.speed${wave}`,
          text: factText(grainSpeed(angle, wave), 'speed', unit, lang),
        },
        // Adding zero turns -0 into 0.
        {
          key: `lessons.grain.bend${wave}`,
          text: factText(Math.round(10 * grainBend(angle, wave)) / 10 + 0, 'angle', unit, lang),
        },
      ]);
    },
  },
  {
    // Published ratios of steel, sound and far gone: https://pmc.ncbi.nlm.nih.gov/articles/PMC9267232.
    id: 'htha',
    inputs: { 'part.thickness': 0.02, 'material.cL': 5900, 'material.cT': 3240 },
    results: (v, _t, unit, lang) => {
      const [d, cL, cT] = [v['part.thickness'] ?? 0, v['material.cL'] ?? 1, v['material.cT'] ?? 1];
      return [
        { key: 'lessons.htha.timeL', text: factText((2 * d) / cL, 'time', unit, lang) },
        { key: 'lessons.htha.timeT', text: factText((2 * d) / cT, 'time', unit, lang) },
        {
          key: 'lessons.htha.ratio',
          text: factText(Math.round((1e3 * cT) / cL) / 1e3, 'ratio', unit, lang),
        },
      ];
    },
  },
  {
    id: 'plate',
    inputs: { 'part.thickness': 0.006, 'probe.frequency': 0.3e6, 'material.cL': 5900, 'material.cT': 3240 },
    results: (v, t, unit, lang) => {
      const fd = (v['part.thickness'] ?? 0) * (v['probe.frequency'] ?? 0);
      const [cL, cT] = [v['material.cL'] ?? 0, v['material.cT'] ?? 0];
      const speed = (c: number | null) =>
        c === null ? t('lessons.plate.none') : factText(c, 'speed', unit, lang);
      return (['S', 'A'] as const).flatMap((family) => [
        { key: `lessons.plate.speed${family}`, text: speed(plateSpeed(family, fd, cL, cT)) },
        { key: `lessons.plate.pulse${family}`, text: speed(platePulse(family, fd, cL, cT)) },
      ]);
    },
  },
];

/** Eight short lessons. Each shows its model level and works with the user's own numbers. */
export function Lessons() {
  const { t, i18n } = useTranslation();
  const tr = t as unknown as (key: string) => string;
  const open = useUi((s) => s.dialog === 'lessons');
  const unit = usePrefs((s) => s.unit);
  const [picked, setPicked] = useState<Lesson['id']>('snell');
  const [values, setValues] = useState<Record<Lesson['id'], Fields>>(
    () => Object.fromEntries(LESSONS.map((l) => [l.id, l.inputs])) as Record<Lesson['id'], Fields>,
  );
  const lesson = LESSONS.find((l) => l.id === picked) ?? (LESSONS[0] as Lesson);
  const v = values[lesson.id];
  const set = (field: string, si: number) =>
    setValues((all) => ({ ...all, [lesson.id]: { ...all[lesson.id], [field]: si } }));

  return (
    <Window
      open={open}
      className="top-[4vh] !w-[min(50rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('lessons.title')}</Dialog.Title>}
    >
      <div role="group" aria-label={t('lessons.pick')} className="mt-3 flex flex-wrap gap-2">
        {LESSONS.map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={l.id === picked}
            onClick={() => setPicked(l.id)}
            className={`${plain} aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink`}
          >
            {t(`lessons.${l.id}.name`)}
          </button>
        ))}
      </div>
      <h3 className="mt-4 text-base font-semibold">{t(`lessons.${lesson.id}.name`)}</h3>
      <p className="text-sm text-mute">
        {t('lessons.model')}: {t(`lessons.${lesson.id}.model`)}
      </p>
      <ol className="mt-2 list-decimal space-y-1 ps-5 text-base">
        {[1, 2, 3].map((n) => (
          <li key={n}>{tr(`lessons.${lesson.id}.step${n}`)}</li>
        ))}
      </ol>
      <h4 className="mt-4 text-sm font-semibold text-mute">{t('lessons.inputs')}</h4>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Object.keys(lesson.inputs).map((field) => (
          <label key={`${lesson.id}-${field}-${unit}`} className="block text-sm">
            {tr(`field.${field}`)}
            <input
              className={`${plain} mt-1 w-full num`}
              inputMode="decimal"
              defaultValue={numberText(field, v[field] ?? 0, unit)}
              aria-describedby={`${lesson.id}-${field}-unit`}
              onChange={(e) => {
                const si = readNumber(field, e.target.value, unit);
                if (si !== null) set(field, si);
              }}
            />
            <span id={`${lesson.id}-${field}-unit`} className="text-mute">
              {unitSign(field, unit)}
            </span>
          </label>
        ))}
      </div>
      <h4 className="mt-4 text-sm font-semibold text-mute">{t('lessons.results')}</h4>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
        {lesson.results(v, t, unit, i18n.language).map((r) => (
          <div key={r.key} className="contents">
            <dt className="text-mute">{tr(r.key)}</dt>
            <dd className="font-mono">
              <bdi>{r.text}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </Window>
  );
}
