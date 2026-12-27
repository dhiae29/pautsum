import { readPipe, type Pipe } from '@ultrasim/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { button } from '../form.tsx';
import { useProject } from '../store.ts';
import { say, usePrefs } from '../ui.ts';
import { problemText, valueText } from '../words.ts';

/** Pipe sizes of this device, typed by the user. The table of the standard may not be copied (decision 118). */
const usePipes = create<{ own: Pipe[] }>()(
  persist(() => ({ own: [] as Pipe[] }), {
    name: 'ultrasim-pipes',
    merge: (saved) => {
      const own = (saved as { own?: unknown } | null)?.own;
      return {
        own: (Array.isArray(own) ? own : []).flatMap((x) => readPipe(x) ?? []),
      };
    },
  }),
);

export function PipeSizes() {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const part = useProject((s) => s.project.part);
  const { own } = usePipes();
  const [name, setName] = useState('');
  if (!('od' in part) || !('thickness' in part) || part.kind === 'flange') return null;
  const { od, thickness } = part;
  const now = own.findIndex((p) => p.od === od && p.thickness === thickness);
  const use = (p: Pipe | undefined) => {
    if (!p) return;
    const { project, change } = useProject.getState();
    const problem = change({
      ...project,
      part: { ...project.part, od: p.od, thickness: p.thickness } as typeof part,
    });
    if (problem) say(problemText(t, problem, unit), true);
  };
  return (
    <section className="mt-4 border-t border-line pt-2">
      <h3 className="font-semibold">{t('pipe.title')}</h3>
      <p className="text-xs text-mute">{t('pipe.text')}</p>
      {own.length > 0 && (
        <div className="mt-2 flex gap-2">
          <select
            aria-label={t('pipe.choose')}
            className="h-8 min-w-0 flex-1 rounded border border-line bg-field px-1 pointer-coarse:h-11 pointer-coarse:text-base"
            value={now}
            onChange={(e) => use(own[Number(e.target.value)])}
          >
            <option value={-1}>{t('pipe.choose')}</option>
            {own.map((p, i) => (
              <option key={i} value={i}>
                {p.name}: {valueText(t, 'part.od', p.od, unit)} ×{' '}
                {valueText(t, 'part.thickness', p.thickness, unit)}
              </option>
            ))}
          </select>
          {now >= 0 && (
            <button className={button} onClick={() => usePipes.setState({ own: own.toSpliced(now, 1) })}>
              {t('job.remove')}
            </button>
          )}
        </div>
      )}
      {now < 0 && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) usePipes.setState({ own: [...own, { name: name.trim(), od, thickness }] });
            setName('');
          }}
        >
          <input
            aria-label={t('pipe.name')}
            placeholder={t('pipe.name')}
            dir="auto"
            maxLength={60}
            className="h-8 min-w-0 flex-1 rounded border border-line bg-field px-1.5 pointer-coarse:h-11 pointer-coarse:text-base"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className={button} disabled={!name.trim()}>
            {t('pipe.keep')}
          </button>
        </form>
      )}
    </section>
  );
}
