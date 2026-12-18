import {
  criticalAngle,
  lateralTime,
  legLength,
  nearFieldRound,
  pairsOf,
  pcsFor,
  refract,
  skipSpacing,
  tipTime,
} from '@ultrasim/physics';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Window, plain } from './Dialogs.tsx';
import { usePrefs, useUi } from './ui.ts';
import { numberText, readNumber, unitSign, valueText } from './words.ts';

/** A time in microseconds, as text in the page language. */
const micro = (seconds: number, lang: string) =>
  (seconds * 1e6).toLocaleString(lang, { maximumFractionDigits: 2 });
import type { TFunction } from 'i18next';

type Fields = Record<string, number>;
interface Lesson {
  id: 'snell' | 'near' | 'tofd' | 'skip' | 'tfm';
  /** Input fields, with their starting values in SI. */
  inputs: Fields;
  /** The result lines, from the inputs. Each has a field for its unit, and the text key for its label. */
  results: (v: Fields, t: TFunction, unit: 'mm' | 'inch', lang: string) => { key: string; text: string }[];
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
          text: `${micro(lateralTime(pair), lang)} ${t('lessons.us')}`,
        },
        {
          key: 'lessons.tofd.tip',
          text: `${micro(tipTime(pair, depth), lang)} ${t('lessons.us')}`,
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
];

/** Five short lessons. Each shows its model level and works with the user's own numbers. */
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
            className={`${plain} ${l.id === picked ? 'border-accent bg-accent/15' : ''}`}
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
            <dd className="font-mono">{r.text}</dd>
          </div>
        ))}
      </dl>
    </Window>
  );
}
