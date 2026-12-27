import { formatNumber, type Project } from '@ultrasim/core';
import { asTechnique, COMPARED, type TechniqueName } from '@ultrasim/physics';
import { drawBeams, drawSection, fitView, toScreen } from '@ultrasim/render';
import { Dialog } from 'radix-ui';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCompare } from '../workers/compare.ts';
import { plain, Window } from './Dialogs.tsx';
import { plansOf } from '../workers/plan.ts';
import { useProject } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';
import { colorsOf, factText, percent } from '../words.ts';

const HEIGHT = 230;

/** The same part, probes and positions with each technique, side by side. */
export function Compare() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'compare');
  return (
    <Window
      open={open}
      className="top-[3vh] max-h-[94vh] !w-[min(84rem,calc(100vw-2rem))] overflow-auto"
      title={<Dialog.Title className="text-lg font-semibold">{t('compare.title')}</Dialog.Title>}
    >
      <Techniques />
      <div className="mt-4 flex justify-end">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </Window>
  );
}

function Techniques() {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const all = useMemo(() => COMPARED.map((name) => ({ name, own: asTechnique(project, name) })), [project]);
  const compared = all[0]?.own.groups.length ?? 0;
  if (!compared) return <p className="mt-3 text-base">{t('compare.noGroups')}</p>;
  return (
    <>
      <p className="mt-1 text-base text-mute">{t('compare.intro')}</p>
      {compared < project.groups.length && <p className="mt-1 text-base">{t('compare.leftOut')}</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {all.map((a) => (
          <Technique key={a.name} project={project} {...a} />
        ))}
      </div>
      <ul className="mt-3 list-disc space-y-1 ps-5 text-mute">
        <li>{t('compare.sizes')}</li>
        <li>{t('compare.coverage')}</li>
        <li>{t('compare.model')}</li>
      </ul>
    </>
  );
}

function Technique({ project, name, own }: { project: Project; name: TechniqueName; own: Project }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { rows, of, ready } = useCompare();
  const row = of === project ? rows[name] : undefined;
  const busy = !row && !(ready && of === project);
  const title = t(`choice.group.kind.${name}`);
  const count = (v: number) => formatNumber(v, 0, i18n.language);
  const length = (v: number) => factText(v, 'small', unit, i18n.language);
  // TFM has no beams and no coverage (decision 81), so it has no lines for them.
  const lines: [string, number | null | undefined, (v: number) => string][] = [
    ...(name === 'tfm'
      ? []
      : ([
          [t('compare.beams'), row?.beams, count],
          [t('coverage.weld'), row?.coverage, (v) => percent(v / 100, unit, i18n.language)],
        ] as typeof lines)),
    [t(name === 'tfm' ? 'compare.spot' : 'compare.focus'), row?.focalSize, length],
    [t('compare.firings'), row?.firings, count],
  ];
  return (
    <section aria-label={title} aria-busy={busy} className="min-w-0 rounded border border-line p-2">
      <h3 className="text-base font-semibold">{title}</h3>
      <Drawing own={own} label={t('compare.drawing', { name: title })} />
      {row?.firings === null ? (
        <p className="mt-2">{t('compare.notWith')}</p>
      ) : (
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
          {lines.map(([label, value, text]) => (
            <div key={label} className="contents">
              <dt className="text-mute">{label}</dt>
              <dd className="num text-end">
                {busy
                  ? t('compare.busy')
                  : value == null
                    ? t(label === t('compare.focus') ? 'compare.noFocus' : 'compare.none')
                    : text(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function Drawing({ own, label }: { own: Project; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = canvas.current as HTMLCanvasElement;
    const o = new ResizeObserver(() => setWidth(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g || !width) return;
    const dpr = devicePixelRatio;
    [el.width, el.height] = [Math.round(width * dpr), Math.round(HEIGHT * dpr)];
    g.scale(dpr, dpr);
    const color = colorsOf(el);
    const plans = plansOf(own);
    const view = fitView(own, width, HEIGHT, null, plans);
    drawSection(g, own, view, color, '');
    drawBeams(g, plans, view, color, 0, 0);
    g.strokeStyle = color('accent');
    g.lineWidth = 1.5;
    g.setLineDash([6, 4]);
    for (const f of own.groups) {
      if (f.kind !== 'tfm') continue;
      const [x1, y1] = toScreen(view, [f.frameLeft, f.frameTop]);
      const [x2, y2] = toScreen(view, [f.frameRight, f.frameBottom]);
      g.strokeRect(x1, y1, x2 - x1, y2 - y1);
    }
  }, [own, width]);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      style={{ height: HEIGHT }}
      className="mt-1 block w-full rounded bg-field"
    />
  );
}
