import { examKinds, PLACE_FIELDS, type FlawKind } from '@ultrasim/core';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { plain, Window } from './Dialogs.tsx';
import { answerExam, startExam, useExam, usePast, type Given } from '../exam.ts';
import { useProject } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';
import { factText, readNumber, unitSign } from '../words.ts';

/** A hidden flaw to find with the own plan. The window never holds the answer before the learner gives theirs. */
export function ExamWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'exam');
  const { running, result } = useExam();
  return (
    <Window
      open={open}
      className="top-[4vh] max-h-[92vh] overflow-auto !w-[min(44rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('exam.title')}</Dialog.Title>}
    >
      {running ? <Answer /> : <Start again={!!result} />}
    </Window>
  );
}

function Start({ again }: { again: boolean }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const groups = useProject((s) => s.project.groups.length);
  const past = usePast((s) => s.past);
  const mean = (k: 'top' | 'along') => {
    const all = past.flatMap((p) => p[k] ?? []);
    return all.length
      ? factText(all.reduce((s, v) => s + v, 0) / all.length, 'length', unit, i18n.language)
      : '–';
  };
  return (
    <>
      {again && <Result />}
      <p className="mt-3 text-base">{t('exam.intro')}</p>
      <p className="mt-2 text-base text-mute">{t('exam.copy')}</p>
      {!groups && <p className="mt-2 text-gap">{t('exam.noGroup')}</p>}
      <button className={`${plain} mt-3`} disabled={!groups} onClick={() => void startExam()}>
        {t(again ? 'exam.next' : 'exam.start')}
      </button>
      {past.length > 0 && (
        <p className="mt-3 text-mute" data-testid="past">
          {t('exam.past', {
            count: past.length,
            kinds: past.filter((p) => p.kind).length,
            top: mean('top'),
            along: mean('along'),
          })}
        </p>
      )}
    </>
  );
}

const box = 'min-h-8 w-full rounded border border-line bg-field px-2 pointer-coarse:min-h-11';

function Answer() {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const project = useProject((s) => s.project);
  const [kind, setKind] = useState<FlawKind | 'none' | ''>('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const read = (k: string) => (typed[k]?.trim() ? readNumber('part.thickness', typed[k], unit) : null);
  const bad = PLACE_FIELDS.filter((k) => typed[k]?.trim() && read(k) === null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!kind || bad.length) return;
        const numbers = Object.fromEntries(PLACE_FIELDS.map((k) => [k, kind === 'none' ? null : read(k)]));
        answerExam({ kind: kind === 'none' ? null : kind, ...numbers } as Given);
      }}
    >
      <p className="mt-3 text-base">{t('exam.running')}</p>
      <label className="mt-3 block">
        {t('exam.kind')}
        <select
          className={`${box} mt-1`}
          value={kind}
          onChange={(e) => setKind(e.target.value as FlawKind | 'none' | '')}
        >
          <option value="">{t('exam.choose')}</option>
          <option value="none">{t('exam.nothing')}</option>
          {examKinds(project).map((k) => (
            <option key={k} value={k}>
              {t(`choice.flaw.kind.${k}`)}
            </option>
          ))}
        </select>
      </label>
      {kind && kind !== 'none' && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PLACE_FIELDS.map((k) => (
            <label key={k} className="block">
              {t(`exam.place.${k}`)}
              <span className="flex items-center gap-1">
                <input
                  className={`${box} num mt-1`}
                  inputMode="decimal"
                  aria-invalid={bad.includes(k) || undefined}
                  value={typed[k] ?? ''}
                  onChange={(e) => setTyped({ ...typed, [k]: e.target.value })}
                />
                <span className="text-mute">{unitSign('part.thickness', unit)}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      {kind && kind !== 'none' && <p className="mt-2 text-mute">{t('exam.empty')}</p>}
      <button type="submit" className={`${plain} mt-4`} disabled={!kind || bad.length > 0}>
        {t('exam.show')}
      </button>
    </form>
  );
}

function Result() {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const result = useExam((s) => s.result);
  if (!result) return null;
  const { given, truth } = result;
  const word = (k: FlawKind | null | undefined) => (k ? t(`choice.flaw.kind.${k}`) : t('exam.nothing'));
  const long = (v: number | null | undefined) =>
    v == null ? '–' : factText(v, 'length', unit, i18n.language);
  const cell = 'num px-2 py-1 text-end';
  return (
    <section data-testid="exam-result" className="mt-3 border-b border-line pb-3">
      <table className="w-full text-base">
        <caption className="text-start font-semibold">{t('exam.result')}</caption>
        <thead>
          <tr className="text-mute">
            <td />
            {(['yours', 'real', 'apart'] as const).map((c) => (
              <th key={c} scope="col" className="px-2 text-end font-normal">
                {t(`exam.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-line">
            <th scope="row" className="text-start font-normal">
              {t('exam.kind')}
            </th>
            <td className="px-2 py-1 text-end">{word(given.kind)}</td>
            <td className="px-2 py-1 text-end">{word(truth?.kind)}</td>
            <td className="px-2 py-1 text-end">
              {t(given.kind === (truth?.kind ?? null) ? 'exam.same' : 'exam.other')}
            </td>
          </tr>
          {truth &&
            PLACE_FIELDS.map((k) => {
              const mine = given[k];
              return (
                <tr key={k} className="border-t border-line">
                  <th scope="row" className="text-start font-normal">
                    {t(`exam.place.${k}`)}
                  </th>
                  <td dir="ltr" className={cell}>
                    {long(mine)}
                  </td>
                  <td dir="ltr" className={cell}>
                    {long(truth[k])}
                  </td>
                  <td dir="ltr" className={cell}>
                    {long(mine === null ? null : mine - truth[k])}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
      <p className="mt-2 text-mute">{t(truth ? 'exam.shown' : 'exam.wasNothing')}</p>
    </section>
  );
}
