import { podOf, type Try } from '@ultrasim/physics';
import { sizeOf } from '@ultrasim/core';
import { Dialog } from 'radix-ui';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { plain, Window } from './Dialogs.tsx';
import { drawAxes, inside, Plot } from '../Plot.tsx';
import { usePrefs, useUi } from '../ui.ts';
import { factText, readNumber } from '../words.ts';

/** What was typed. On this device only. */
const useTyped = create<{ text: string }>()(persist(() => ({ text: '' }), { name: 'ultrasim-pod' }));

/** Probability of detection from readings that the user made. Nothing of it comes from the simulation. */
export function PodWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'pod');
  return (
    <Window
      open={open}
      className="top-[4vh] max-h-[92vh] overflow-auto !w-[min(60rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('pod.title')}</Dialog.Title>}
    >
      <Calculator />
      <div className="mt-4 flex justify-end">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </Window>
  );
}

function Calculator() {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { text } = useTyped();
  const { tries, wrong } = useMemo(() => {
    const tries: Try[] = [];
    const wrong: number[] = [];
    text.split('\n').forEach((line, i) => {
      if (!line.trim()) return;
      const [, first, last] = /^(.+?)[\s;,]+([01])\s*$/.exec(line.trim()) ?? [];
      const size = first ? readNumber('flaw.height', first, unit) : null;
      if (size !== null && size > 0) tries.push({ size, found: last === '1' });
      else wrong.push(i + 1);
    });
    return { tries, wrong };
  }, [text, unit]);
  const pod = useMemo(() => podOf(tries), [tries]);
  const most = Math.max(...tries.map((v) => v.size));
  /** Past the largest flaw of the trial the curve is only a guess. */
  const small = (v: number) =>
    v > most
      ? t('pod.above', { size: factText(most, 'length', unit, i18n.language) })
      : factText(v, 'length', unit, i18n.language);
  const hits = tries.filter((v) => v.found).length;
  return (
    <>
      <p className="mt-2 max-w-prose text-mute">{t('pod.intro')}</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-[14rem_1fr]">
        <label className="flex flex-col gap-1">
          {t('pod.typed', { unit: unit.length })}
          <textarea
            dir="ltr"
            className="num h-72 rounded border border-line bg-field p-2"
            placeholder={'1.5 0\n2.0 1\n3.0 1'}
            value={text}
            onChange={(e) => useTyped.setState({ text: e.target.value })}
          />
        </label>
        <div className="min-w-0">
          <p>{t('pod.count', { all: tries.length, hits, missed: tries.length - hits })}</p>
          {wrong.length > 0 && (
            <p className="font-medium text-gap">{t('pod.wrong', { lines: wrong.slice(0, 8).join(', ') })}</p>
          )}
          {typeof pod === 'string' ? (
            <p role="status" className="mt-2">
              {t(`pod.none.${pod}`)}
            </p>
          ) : (
            <>
              <Curve tries={tries} at={pod.at} />
              <dl className="mt-2 grid max-w-md grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                <dt className="text-mute">{t('pod.a50')}</dt>
                <dd className="num text-end">
                  <bdi>{small(pod.a50)}</bdi>
                </dd>
                <dt className="text-mute">{t('pod.a90')}</dt>
                <dd className="num text-end">
                  <bdi>{small(pod.a90)}</bdi>
                </dd>
                <dt className="text-mute">{t('pod.a9095')}</dt>
                <dd className="num text-end">
                  <bdi>{pod.a9095 === null ? t('pod.open') : small(pod.a9095)}</bdi>
                </dd>
              </dl>
            </>
          )}
          <ul className="mt-3 max-w-prose list-disc space-y-1 ps-5 text-mute">
            <li>{t('pod.fewer')}</li>
            <li>{t('pod.model')}</li>
            <li>{t('pod.valid')}</li>
          </ul>
        </div>
      </div>
    </>
  );
}

/** The curve, its lower limit, and the readings: found on top, missed below. */
function Curve({ tries, at }: { tries: Try[]; at: (size: number) => { chance: number; low: number } }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const paint = useCallback(
    (g: CanvasRenderingContext2D, w: number, h: number, color: (name: string) => string) => {
      const f = inside(w, h, 12);
      const most = 1.05 * Math.max(...tries.map((v) => v.size));
      const [x, y] = [(v: number) => f.x + (v / most) * f.w, (v: number) => f.y + (1 - v) * f.h];
      g.clearRect(0, 0, w, h);
      drawAxes(
        g,
        f,
        color,
        { from: 0, to: most / sizeOf('length', unit), title: `${t('pod.size')}, ${unit.length}` },
        { from: 100, to: 0, title: t('pod.found') },
        true,
      );
      const line = (key: 'chance' | 'low', name: string, dash: number[]) => {
        g.strokeStyle = color(name);
        g.lineWidth = 2;
        g.setLineDash(dash);
        g.beginPath();
        for (let i = 1; i <= 200; i++) g.lineTo(x((most * i) / 200), y(at((most * i) / 200)[key]));
        g.stroke();
      };
      line('chance', 'accent', []);
      line('low', 'mute', [6, 4]);
      g.setLineDash([3, 3]);
      g.strokeStyle = color('ink');
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(f.x, y(0.9));
      g.lineTo(f.x + f.w, y(0.9));
      g.stroke();
      g.setLineDash([]);
      for (const { size, found } of tries) {
        g.beginPath();
        g.arc(x(size), y(found ? 1 : 0), 4, 0, 2 * Math.PI);
        g.fillStyle = color(found ? 'ok' : 'flaw');
        g.fill();
      }
    },
    [tries, at, unit, t],
  );
  return (
    <figure className="mt-2">
      <div dir="ltr" className="flex h-64 rounded bg-field">
        <Plot label={t('pod.curve')} paint={paint} onPoint={() => {}} />
      </div>
      <figcaption className="mt-1 text-mute">{t('pod.legend')}</figcaption>
    </figure>
  );
}
