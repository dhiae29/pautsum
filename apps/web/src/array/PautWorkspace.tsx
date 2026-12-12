// PAUT page: scan and array on the left; S-scan (or linear scan), A-scan of one beam and its beam map in the centre; readouts on the right.
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { readGate, firingDelays, mm, deg, toDeg, type PautScan } from '@ultrasim/core';
import type { PautRequest } from '../workers/paut.worker.ts';
import type { FieldReply, FieldRequest } from '../workers/field.worker.ts';
import { useWorker } from '../useWorker.ts';
import { t, num, lang } from '../i18n/index.ts';
import { toLen, lenUnit, fmtLen, niceStep, units, theme } from '../state.ts';
import { NumberField, LengthField, Readout, Panel, LegacyLink, useResizeRedraw } from '../components.tsx';
import { blank, drawAscan, palette } from '../ut/draw.ts';
import { LOBE_WARN, arrayState, autoGain, beamAt, deriveArray, scanPicture, setArray } from './model.ts';
import { drawArrayView, heatImage, pointAt, type ArrayLayoutPx } from './draw.ts';
import { ArrayPanels, Select } from './ArrayPanels.tsx';

const FIELD_DB = 40;

export function PautWorkspace() {
  const s = arrayState.value, d = useMemo(() => deriveArray(s), [s]);
  const { res, pending } = useWorker<PautRequest, PautScan>(() => new Worker(new URL('../workers/paut.worker.ts', import.meta.url), { type: 'module' }), d.scan);
  const { res: field } = useWorker<FieldRequest, FieldReply>(() => new Worker(new URL('../workers/field.worker.ts', import.meta.url), { type: 'module' }), d.field);
  const scanRef = useRef<HTMLCanvasElement>(null), ascanRef = useRef<HTMLCanvasElement>(null), fieldRef = useRef<HTMLCanvasElement>(null);
  const layout = useRef<ArrayLayoutPx | null>(null);
  // While a new scan is computed, the old one no longer fits a changed beam list: show nothing rather than a wrong picture.
  const ready = res && res.env.length === res.samples * d.beams.length ? res : null;
  const gain = s.gain ?? (ready ? autoGain(ready.env) : 0), gainLin = 10 ** (gain / 20);
  const beam = d.beams[d.index], c = d.layout.c2;

  const picture = useMemo(() => (ready ? scanPicture(ready.env, ready.samples, ready.dt, c, d.beams, d.scanGrid) : null), [ready]);
  const image = useMemo(() => (picture && ready ? heatImage(picture, d.scanGrid, (v) => (v < 0 ? -1 : Math.min(1, v * gainLin)), theme.value) : null), [picture, gainLin, theme.value]);
  const fieldImage = useMemo(() => (field && field.peak > 0 ? heatImage(field.img, field.grid, (v) => Math.max(0, 1 + (20 * Math.log10(v / field.peak + 1e-9)) / FIELD_DB), theme.value) : null), [field, theme.value]);
  const row = (i: number): Float32Array | null => ready && ready.env.subarray(i * ready.samples, (i + 1) * ready.samples).map((v) => v * gainLin);
  const trace = useMemo(() => row(d.index), [ready, gainLin, d.index]);
  const reading = trace && ready && beam ? readGate(trace, ready.dt, c, s.gate, beam.angle, s.thickness, 'peak') : null;

  useEffect(() => {
    const P = palette(document.documentElement), base = {
      thickness: s.thickness, legs: s.legs, xs: d.layout.xs, hs: d.layout.hs, first: beam?.first ?? 0, count: beam?.count ?? s.elements, flaws: d.flaws,
      theme: theme.value, fmt: (m: number) => num(toLen(m), units.value === 'mm' ? 0 : 2), leg2: t('arr.leg2'), tick: niceStep(d.scanGrid.nx * d.scanGrid.dx),
    };
    const axis = beam ? [{ x: beam.exitX, angle: beam.angle, length: d.range, kind: 'beam' as const }] : [];
    const at = (l: number): { x: number; z: number } | null => (beam ? { x: beam.exitX + l * Math.sin(beam.angle), z: l * Math.cos(beam.angle) } : null);
    if (scanRef.current) layout.current = drawArrayView(scanRef.current, { ...base, grid: d.scanGrid, image, lines: axis, mark: reading ? at(reading.s) : null, scale: ['0 %', '100 %'] }, P);
    if (fieldRef.current) drawArrayView(fieldRef.current, {
      ...base, grid: d.field?.grid ?? d.scanGrid, image: fieldImage, flaws: [],
      lines: [...axis, ...(beam?.lobes ?? []).filter((l) => l.level > LOBE_WARN).map((l) => ({ x: beam?.exitX ?? 0, angle: l.angle, length: d.range, kind: 'lobe' as const }))],
      mark: beam && beam.focus > 0 ? at(beam.focus) : null, scale: [`−${FIELD_DB} dB`, '0 dB'],
    }, P);
    if (ascanRef.current) {
      if (!trace || !ready) blank(ascanRef.current, P);
      else drawAscan(ascanRef.current, {
        display: trace, rf: false, dt: ready.dt, c, range: d.range, gates: [{ ...s.gate, color: 'red', label: 'A' }], dac: [], tcg: false, gainLin,
        fmt: (m) => num(toLen(m), units.value === 'mm' ? 0 : 2), tickStep: niceStep(d.range),
      }, P);
    }
  });
  useResizeRedraw();
  void lang.value;

  const onScan = (e: MouseEvent): void => {
    const q = layout.current && scanRef.current ? pointAt(e, scanRef.current, layout.current, d.scanGrid) : null;
    if (q && d.beams.length) setArray({ beam: beamAt(d.beams, q.x, q.z) });
  };
  const toStrongest = (): void => {
    if (!ready) return;
    const amp = d.beams.map((b, i) => readGate(row(i) as Float32Array, ready.dt, c, { ...s.gate, threshold: 0 }, b.angle, s.thickness, 'peak')?.amplitude ?? 0);
    setArray({ beam: amp.indexOf(Math.max(...amp)) });
  };
  const beamName = beam ? (s.scan === 'sector' ? `${num(toDeg(beam.angle), 1)}°` : `${beam.first + 1}–${beam.first + beam.count}`) : t('ut.none');
  const lobe = beam?.lobes.filter((l) => l.level > 1e-3).sort((a, b) => b.level - a.level)[0];
  const delays = beam ? firingDelays(beam.law) : [];
  const ar = lang.value === 'ar' ? 'rtl' : 'ltr';

  return (
    <div class="ut">
      <ArrayPanels d={d}>
        <Panel title={t('paut.scan')}>
          <Select label={t('paut.scanType')} value={s.scan} options={[['sector', t('paut.sector')], ['linear', t('paut.linear')]]} onChange={(scan) => setArray({ scan, beam: null })} testId="paut-scan" />
          {s.scan === 'sector' ? <>
            <NumberField label={t('paut.angleMin')} value={toDeg(s.angleMin)} unit="°" min={-80} max={80} step={1} onChange={(v) => setArray({ angleMin: v * deg, beam: null })} testId="paut-angle-min" />
            <NumberField label={t('paut.angleMax')} value={toDeg(s.angleMax)} unit="°" min={-80} max={80} step={1} onChange={(v) => setArray({ angleMax: v * deg, beam: null })} testId="paut-angle-max" />
            <NumberField label={t('paut.angleStep')} value={toDeg(s.angleStep)} unit="°" min={0.5} max={5} step={0.5} onChange={(v) => setArray({ angleStep: v * deg, beam: null })} testId="paut-angle-step" />
          </> : <>
            <NumberField label={t('paut.aperture')} value={Math.min(s.aperture, s.elements)} unit="" min={1} max={s.elements} step={1} onChange={(v) => setArray({ aperture: Math.round(v), beam: null })} testId="paut-aperture" />
            <NumberField label={t('ut.nominal')} value={toDeg(s.linearAngle)} unit="°" min={-80} max={80} step={1} onChange={(v) => setArray({ linearAngle: v * deg })} testId="paut-linear-angle" />
          </>}
          <Select label={t('paut.focusMode')} value={s.focusMode} options={[['none', t('paut.focus.none')], ['path', t('paut.focus.path')], ['depth', t('paut.focus.depth')], ['projection', t('paut.focus.projection')]]} onChange={(focusMode) => setArray({ focusMode })} testId="paut-focus-mode" />
          {s.focusMode !== 'none' && <LengthField label={t(`paut.focusAt.${s.focusMode}`)} metres={s.focus} minM={2 * mm} maxM={500 * mm} onChange={(v) => setArray({ focus: v })} testId="paut-focus" />}
        </Panel>
      </ArrayPanels>

      <div class="ut-images" dir="ltr">
        {[...d.warnings, ...d.pautWarnings].map((w) => <p class="warn" role="alert" dir={ar}>{t(w)}</p>)}
        <figure class="plot">
          <canvas ref={scanRef} class="pick" role="img" aria-label={t('paut.scanLabel')} onClick={onScan} data-testid="paut-scan-image" data-ready={ready && !pending ? 'yes' : 'no'} />
          <figcaption dir={ar}>{t('paut.scanAxis', { unit: lenUnit() })}</figcaption>
          <label class="field slider" dir={ar}><span>{s.scan === 'sector' ? t('paut.beamAngle') : t('paut.beamElements')}: <bdi>{beamName}</bdi></span>
            <input type="range" min={0} max={Math.max(0, d.beams.length - 1)} step={1} value={d.index} onInput={(e) => setArray({ beam: +(e.target as HTMLInputElement).value })} data-testid="paut-beam" /></label>
        </figure>
        <figure class="plot">
          <canvas ref={ascanRef} class="ascan" role="img" aria-label={t('ut.ascanLabel')} data-testid="paut-ascan" />
          <figcaption dir={ar}>{t('paut.ascanAxis', { unit: lenUnit() })}</figcaption>
        </figure>
        <div class="instrument" dir={ar}>
          <div class="gainrow">
            <NumberField label={t('ut.gain')} value={gain} unit="dB" min={-40} max={100} step={0.5} onChange={(v) => setArray({ gain: v })} testId="paut-gain" />
            <button type="button" onClick={() => setArray({ gain: null })} disabled={s.gain === null} data-testid="paut-auto-gain">{t('paut.autoGain')}</button>
            <button type="button" onClick={toStrongest} data-testid="paut-strongest">{t('paut.strongest')}</button>
          </div>
          <fieldset class="gate gateA"><legend>{t('ut.gateA')}</legend>
            <LengthField label={t('ut.gateStart')} metres={s.gate.start} minM={0} maxM={400 * mm} onChange={(v) => setArray({ gate: { ...s.gate, start: v } })} testId="paut-gate-start" />
            <LengthField label={t('ut.gateWidth')} metres={s.gate.width} minM={0.5 * mm} maxM={400 * mm} onChange={(v) => setArray({ gate: { ...s.gate, width: v } })} testId="paut-gate-width" />
            <NumberField label={t('ut.threshold')} value={s.gate.threshold * 100} unit="%" min={1} max={100} step={1} onChange={(v) => setArray({ gate: { ...s.gate, threshold: v / 100 } })} />
          </fieldset>
          <div class="row">
            <LengthField label={t('ut.range')} metres={d.range} minM={10 * mm} maxM={400 * mm} onChange={(v) => setArray({ range: v })} testId="paut-range" />
            <button type="button" onClick={() => setArray({ range: null })} disabled={s.range === null}>{t('paut.autoRange')}</button>
          </div>
        </div>
        <figure class="plot">
          <canvas ref={fieldRef} role="img" aria-label={t('paut.fieldLabel')} data-testid="paut-field" data-ready={fieldImage ? 'yes' : 'no'} />
          <figcaption dir={ar}>{t('paut.fieldAxis')}</figcaption>
        </figure>
      </div>

      <div class="ut-results">
        <Panel title={t('ut.readA')}>
          {reading && beam ? <>
            <Readout label={t('ut.amplitude')} value={`${num(reading.amplitude * 100, 0)} %`} testId="paut-a-amp" />
            <Readout label={t('ut.soundPath')} value={fmtLen(reading.s)} testId="paut-a-s" />
            <Readout label={t('ut.depth')} value={fmtLen(reading.depth)} testId="paut-a-depth" />
            <Readout label={t('paut.fromCentre')} value={fmtLen(beam.exitX + reading.surface)} testId="paut-a-x" />
            <Readout label={t('ut.leg')} value={`${reading.leg}`} testId="paut-a-leg" />
            {reading.amplitude > 1 && <p class="warn">{t('paut.saturated')}</p>}
          </> : <p class="hint">{t('ut.noSignal')}</p>}
        </Panel>
        <Panel title={t('paut.beam')}>
          <Readout label={s.scan === 'sector' ? t('paut.beamAngle') : t('paut.beamElements')} value={beamName} testId="paut-beam-name" />
          {beam && <>
            <Readout label={t('paut.exit')} value={fmtLen(beam.exitX)} testId="paut-exit" />
            <Readout label={t('paut.natural')} value={d.layout.natural === null ? t('ut.none') : `${num(toDeg(d.layout.natural), 1)}°`} testId="paut-natural" />
            <Readout label={t('paut.nearField')} value={fmtLen(d.nearField)} testId="paut-near-field" />
            <Readout label={t('paut.maxDelay')} value={`${num(Math.max(...delays) * 1e9, 0)} ns`} testId="paut-max-delay" />
            <Readout label={t('paut.lobe')} value={lobe ? `${num(toDeg(lobe.angle), 1)}° (${num(20 * Math.log10(lobe.level), 0)} dB)` : t('ut.none')} testId="paut-lobe" />
            <details><summary>{t('paut.delays')}</summary><p class="hint" dir="ltr">{Array.from(delays, (v, i) => `${beam.first + i + 1}: ${num(v * 1e9, 0)} ns`).join(' · ')}</p></details>
          </>}
        </Panel>
        <details class="panel theory">
          <summary>{t('ut.theory')}</summary>
          <p dir="ltr" class="eq">τₙ = F/c₂ − tₙ · tₙ = min(d₁/c₁ + d₂/c₂)</p><p>{t('paut.th.law')}</p>
          <p dir="ltr" class="eq">sin ψ_g = sin ψ_s + m λ₁/p</p><p>{t('paut.th.lobes')}</p>
          <p dir="ltr" class="eq">N = A²/4λ − d₁ c₁/c₂</p><p>{t('paut.th.focus')}</p>
          <p>{t('paut.th.field')}</p>
          <h3>{t('ws.limits')}</h3><p>{t('arr.th.limits')}</p>
          <p>{t('ut.th.validation')} <a href="#validation">{t('nav.validation')}</a> · <LegacyLink /></p>
        </details>
      </div>
    </div>
  );
}
