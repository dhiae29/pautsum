// TFM page: same array, wedge, part and flaws as the PAUT page; the image focused at every pixel, spot sizes and cost.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { spotSize, mm } from '@ultrasim/core';
import type { TfmReply, TfmRequest } from '../workers/tfm.worker.ts';
import { useWorker } from '../useWorker.ts';
import { t, num, lang } from '../i18n/index.ts';
import { toLen, lenUnit, fmtLen, niceStep, units, theme } from '../state.ts';
import { NumberField, LengthField, Readout, Panel, LegacyLink, useResizeRedraw } from '../components.tsx';
import { palette } from '../ut/draw.ts';
import { arrayState, deriveArray, setArray } from './model.ts';
import { drawArrayView, heatImage, pointAt, type ArrayLayoutPx } from './draw.ts';
import { ArrayPanels } from './ArrayPanels.tsx';

export function TfmWorkspace() {
  const s = arrayState.value, d = useMemo(() => deriveArray(s), [s]);
  const { res, pending } = useWorker<TfmRequest, TfmReply>(() => new Worker(new URL('../workers/tfm.worker.ts', import.meta.url), { type: 'module' }), d.tfm);
  const ref = useRef<HTMLCanvasElement>(null), layout = useRef<ArrayLayoutPx | null>(null);
  const [cursor, setCursor] = useState<{ x: number; z: number } | null>(null);
  const g = res?.grid ?? d.tfmGrid, db = (v: number): number => (res && res.peak > 0 ? 20 * Math.log10(v / res.peak + 1e-9) : -Infinity);
  const image = useMemo(() => (res ? heatImage(res.img, res.grid, (v) => Math.max(0, 1 + db(v) / s.dynamic), theme.value) : null), [res, s.dynamic, theme.value]);

  useEffect(() => {
    if (ref.current) layout.current = drawArrayView(ref.current, {
      image, grid: g, thickness: s.thickness, legs: s.legs, xs: d.layout.xs, hs: d.layout.hs, first: 0, count: s.elements, flaws: d.flaws, lines: [], mark: cursor,
      scale: [`−${s.dynamic} dB`, '0 dB'], theme: theme.value, fmt: (m) => num(toLen(m), units.value === 'mm' ? 0 : 2), leg2: t('arr.leg2'), tick: niceStep(g.nx * g.dx),
    }, palette(document.documentElement));
  });
  useResizeRedraw();

  const onImage = (e: MouseEvent): void => { if (layout.current && ref.current) setCursor(pointAt(e, ref.current, layout.current, g)); };
  const at = cursor && res ? res.img[Math.min(g.nz - 1, Math.floor(cursor.z / g.dx)) * g.nx + Math.min(g.nx - 1, Math.floor((cursor.x - g.x0) / g.dx))] : undefined;
  // Brightest place near each flaw (within 3 mm, or its own size when larger) and how wide the spot is there.
  const spots = useMemo(() => d.flaws.map((f) => {
    const z = f.kind === 'crack' ? f.z + Math.min(f.size, s.thickness - f.z) / 2 : f.z;
    return res ? spotSize(res.img, res.grid, f.x, z, Math.max(3 * mm, f.size)) : null;
  }), [res, d.flaws]);
  const len = (m: number): string => (Number.isFinite(m) ? fmtLen(m) : '…');
  const ar = lang.value === 'ar' ? 'rtl' : 'ltr', current = !!res && !pending;

  return (
    <div class="ut">
      <ArrayPanels d={d}>
        <Panel title={t('tfm.image')}>
          <LengthField label={t('tfm.pixel')} metres={s.pixel} minM={0.1 * mm} maxM={2 * mm} onChange={(v) => setArray({ pixel: v })} testId="tfm-pixel" />
          <LengthField label={t('tfm.from')} metres={d.tfmGrid.x0} minM={-300 * mm} maxM={300 * mm} onChange={(v) => setArray({ x0: v })} testId="tfm-x0" />
          <LengthField label={t('tfm.to')} metres={d.tfmGrid.x0 + d.tfmGrid.nx * d.tfmGrid.dx} minM={-300 * mm} maxM={500 * mm} onChange={(v) => setArray({ x1: v })} testId="tfm-x1" />
          <button type="button" onClick={() => setArray({ x0: null, x1: null })} disabled={s.x0 === null && s.x1 === null}>{t('tfm.autoArea')}</button>
          <NumberField label={t('tfm.dynamic')} value={s.dynamic} unit="dB" min={6} max={60} step={1} onChange={(v) => setArray({ dynamic: v })} testId="tfm-dynamic" />
        </Panel>
      </ArrayPanels>

      <div class="ut-images" dir="ltr">
        {[...d.warnings, ...d.tfmWarnings].map((w) => <p class="warn" role="alert" dir={ar}>{t(w)}</p>)}
        <figure class="plot">
          <canvas ref={ref} class="pick" role="img" aria-label={t('tfm.imageLabel')} onClick={onImage} data-testid="tfm-image" data-ready={current ? 'yes' : 'no'} />
          <figcaption dir={ar} aria-live="polite">{pending ? t('tfm.working') : t('tfm.imageAxis', { unit: lenUnit() })}</figcaption>
        </figure>
      </div>

      <div class="ut-results">
        <Panel title={t('tofd.flawReadings')}>
          {spots.map((q, i) => (
            <div class="flawread">
              {q ? <>
                <Readout label={`${i + 1}: ${t('tfm.spotX')}`} value={fmtLen(q.x)} testId={`tfm-spot-${i}-x`} />
                <Readout label={`${i + 1}: ${t('ut.depth')}`} value={fmtLen(q.z)} testId={`tfm-spot-${i}-z`} />
                <Readout label={`${i + 1}: ${t('tfm.level')}`} value={`${num(db(q.value), 1)} dB`} testId={`tfm-spot-${i}-db`} />
                <Readout label={`${i + 1}: ${t('tfm.spot')}`} value={`${len(q.width)} × ${len(q.height)}`} testId={`tfm-spot-${i}-size`} />
              </> : <p class="hint">{`${i + 1}: ${t('tfm.outside')}`}</p>}
            </div>
          ))}
          <p class="hint">{t('tfm.spotNote')}</p>
        </Panel>
        <Panel title={t('tofd.cursor')}>
          {cursor && at !== undefined ? <>
            <Readout label={t('paut.fromCentre')} value={fmtLen(cursor.x)} />
            <Readout label={t('ut.depth')} value={cursor.z > s.thickness && s.legs === 2 ? `${fmtLen(2 * s.thickness - cursor.z)} · ${t('arr.leg2')}` : fmtLen(cursor.z)} testId="tfm-cursor-z" />
            <Readout label={t('tfm.level')} value={`${num(db(at), 1)} dB`} testId="tfm-cursor-db" />
          </> : <p class="hint">{t('tfm.cursorNone')}</p>}
        </Panel>
        <Panel title={t('tfm.cost')}>
          <Readout label={t('tfm.signals')} value={num(d.cost.signals, 0)} testId="tfm-signals" />
          <Readout label={t('tfm.pixels')} value={num(d.cost.pixels, 0)} testId="tfm-pixels" />
          <Readout label={t('tfm.sums')} value={`${num(d.cost.sums / 1e6, 1)} M`} />
          <Readout label={t('tfm.memory')} value={`${num(d.cost.bytes / 1e6, 1)} MB`} />
          <Readout label={t('tfm.time')} value={current ? `${num(res.ms / 1000, 2)} s` : '…'} testId="tfm-time" />
        </Panel>
        <details class="panel theory">
          <summary>{t('ut.theory')}</summary>
          <p dir="ltr" class="eq">I(r) = |Σᵢ Σⱼ hᵢⱼ(tᵢ(r) + tⱼ(r))|</p><p>{t('tfm.th.sum')}</p>
          <p>{t('tfm.th.spot')}</p><p>{t('tfm.th.legs')}</p>
          <p class="src">Holmes, Drinkwater, Wilcox, NDT&amp;E International 38(8), 2005</p>
          <h3>{t('ws.limits')}</h3><p>{t('arr.th.limits')}</p>
          <p>{t('ut.th.validation')} <a href="#validation">{t('nav.validation')}</a> · <LegacyLink /></p>
        </details>
      </div>
    </div>
  );
}
