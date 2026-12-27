import { ask, nextTopic, TOPIC_NAMES, type Given, type Question, type Topic } from '@ultrasim/physics';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { plain, Window } from './Dialogs.tsx';
import { usePrefs, useUi } from '../ui.ts';
import { readNumber, unitSign, valueText } from '../words.ts';

type Done = Partial<Record<Topic, { right: number; all: number }>>;
/** Answers so far, on this device only. */
const useDone = create<{ done: Done }>()(
  persist(() => ({ done: {} as Done }), { name: 'ultrasim-questions' }),
);

/** Small sums an inspector does every day, with new numbers each time. */
export function Questions() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'questions');
  return (
    <Window
      open={open}
      className="top-[4vh] max-h-[92vh] overflow-auto !w-[min(44rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('questions.title')}</Dialog.Title>}
    >
      <Practice />
    </Window>
  );
}

function Practice() {
  const { t } = useTranslation();
  const tr = t as unknown as (key: string, values?: object) => string;
  const unit = usePrefs((s) => s.unit);
  const done = useDone((s) => s.done);
  const [q, setQ] = useState<Question>(() => ask(nextTopic(useDone.getState().done), Math.random));
  const [typed, setTyped] = useState('');
  const [good, setGood] = useState<boolean | null>(null);
  const text = ({ as, value }: Given) => valueText(t, as, value, unit);
  const value = typed.trim() ? readNumber(q.answer.as, typed, unit) : null;
  const next = (topic = nextTopic(useDone.getState().done, q.topic)) => {
    setQ(ask(topic, Math.random));
    setTyped('');
    setGood(null);
  };
  const check = () => {
    if (value === null || good !== null) return;
    const right = Math.abs(value - q.answer.value) <= q.within;
    setGood(right);
    useDone.setState((s) => {
      const old = s.done[q.topic] ?? { right: 0, all: 0 };
      return { done: { ...s.done, [q.topic]: { right: old.right + Number(right), all: old.all + 1 } } };
    });
  };
  const given = Object.fromEntries(Object.entries(q.given).map(([k, g]) => [k, text(g)]));
  return (
    <>
      <p className="mt-2 text-mute">{t('questions.intro')}</p>
      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (good === null) check();
          else next();
        }}
      >
        <p className="text-base font-medium" data-testid="question" data-topic={q.topic}>
          {tr(`questions.ask.${q.topic}`, given)}
        </p>
        <label className="mt-3 flex items-center gap-2">
          {t('questions.answer')}
          <input
            className="num min-h-8 w-32 rounded border border-line bg-field px-2 pointer-coarse:min-h-11"
            inputMode="decimal"
            readOnly={good !== null}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <span className="text-mute">{unitSign(q.answer.as, unit)}</span>
          <button type="submit" className={plain} disabled={good === null && value === null}>
            {t(good === null ? 'questions.check' : 'questions.next')}
          </button>
        </label>
        <div role="status">
          {good !== null && (
            <div className="mt-3 border-s-4 border-line ps-3 text-base">
              <p className={`font-medium ${good ? 'text-ok' : 'text-gap'}`}>
                {t(good ? 'questions.good' : 'questions.notYet', { answer: text(q.answer) })}
              </p>
              <p dir="ltr" className="num mt-1 text-start">
                {t(`questions.how.${q.topic}`)}
              </p>
            </div>
          )}
        </div>
      </form>
      <h3 className="mt-5 font-semibold">{t('questions.progress')}</h3>
      <ul className="mt-1 grid gap-1 sm:grid-cols-2">
        {TOPIC_NAMES.map((k) => (
          <li key={k}>
            <button
              className={`${plain} flex w-full items-center justify-between gap-2 text-start`}
              onClick={() => next(k)}
            >
              <span>{t(`questions.topic.${k}`)}</span>
              <span className="num text-mute">
                {t('questions.score', { right: done[k]?.right ?? 0, all: done[k]?.all ?? 0 })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
