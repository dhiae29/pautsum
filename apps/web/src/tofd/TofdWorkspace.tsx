// TOFD workspace: probe pair, part and flaws on the left; cross-section, A-scan and D-scan in the centre; readouts on the right.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { MATERIALS, depthFromTime, optimalPcs, mm, MHz, deg, toDeg, toUs, type Flaw } from '@ultrasim/core';
import type { TofdReply, TofdRequest } from '../workers/tofd.worker.ts';
import { t, num, lang } from '../i18n/index.ts';
import { toLen, lenUnit, fmtLen, units, theme } from '../state.ts';
import { NumberField, LengthField, Readout, Panel, LegacyLink } from '../components.tsx';
import { palette } from '../ut/draw.ts';
import { DEFAULT_TOFD, SCAN_STEP, deriveTofd, readFlaw, sampleDepthStep, type TofdState } from './model.ts';
import { drawTofdSection, drawTofdAscan, drawDscan, type DscanLayout } from './draw.ts';

/** Latest worker reply, and whether a newer request is still running. */
function useTofdWorker(req: Omit<TofdRequest, 'id'> | null): { res: TofdReply | null; pending: boolean } {
  const [res, setRes] = useState<TofdReply | null>(null);
  const [sent, setSent] = useState(0);
  const ref = useRef<{ w: Worker; id: number } | null>(null);
  const key = req ? JSON.stringify(req) : '';
  useEffect(() => {
    const w = new Worker(new URL('../workers/tofd.worker.ts', import.meta.url), { type: 'module' });
    ref.current = { w, id: 0 };
    w.onmessage = (e: MessageEvent<TofdReply>) => { if (ref.current && e.data.id === ref.current.id) setRes(e.data); };
    return () => { w.terminate(); ref.current = null; };
  }, []);
  useEffect(() => {
    const r = ref.current;
    if (!r) return;
    if (!req) { setRes(null); return; }
    r.id++;
    setSent(r.id);
    r.w.postMessage({ ...req, id: r.id } satisfies TofdRequest);
  }, [key]);
  return { res, pending: req !== null && (res === null || res.id !== sent) };
}

const fmtUs = (s: number, d = 2): string => `${num(toUs(s), d)} µs`;

export function TofdWorkspace() {
  const [s, setS] = useState<TofdState>(DEFAULT_TOFD);
  const set = (p: Partial<TofdState>): void => setS((o) => ({ ...o, ...p }));
  const d = useMemo(() => deriveTofd(s), [s]);
  const { res } = useTofdWorker(d.request);
  const sectionRef = useRef<HTMLCanvasElement>(null), ascanRef = useRef<HTMLCanvasElement>(null), dscanRef = useRef<HTMLCanvasElement>(null);
  const layout = useRef<DscanLayout | null>(null);
  const gainLin = 10 ** (s.gain / 20), G = d.geometry;
  const row = res ? Math.max(0, Math.min(d.ys.length - 1, Math.round(s.y / SCAN_STEP))) : 0;

  useEffect(() => {
    const P = palette(document.documentElement);
    if (sectionRef.current) drawTofdSection(sectionRef.current, {
      thickness: s.thickness, blockLength: s.blockLength, G, dz: d.dz, angle: s.angle, wedgeAngle: d.wedgeAngle, crystalHeight: s.crystalHeight,
      flaws: s.flaws, y: s.y, crossDepth: d.crossDepth, fmt: fmtLen,
      labels: { lateral: t('tofd.lateral'), backwall: t('tofd.backwall'), deadZone: t('tofd.deadZones') },
    }, P);
    if (res && res.rows.length === res.samples * d.ys.length) {
      if (ascanRef.current) drawTofdAscan(ascanRef.current, {
        data: res.rows.subarray(row * res.samples, (row + 1) * res.samples), dt: res.dt, t0: res.t0, gainLin,
        marks: [
          { t: G.tLateral, label: 'LW', sign: 1 }, { t: G.tBackwall, label: 'BW', sign: -1 }, { t: G.tModeConverted, label: 'MC', sign: -1 },
        ],
        phaseMarks: s.phaseMarks, cursorT: s.cursor?.t ?? null, fmtT: (x) => num(toUs(x), 1),
      }, P);
      if (dscanRef.current) layout.current = drawDscan(dscanRef.current, {
        rows: res.rows, samples: res.samples, dt: res.dt, t0: res.t0, ys: d.ys, gainLin, y: s.y, cursor: s.cursor,
        S: G.S, c: d.cL, wedgeT0: d.t0, thickness: s.thickness,
        fmtY: (m) => num(toLen(m), units.value === 'mm' ? 0 : 1), fmtT: (x) => num(toUs(x), 1), fmtD: (m) => num(toLen(m), units.value === 'mm' ? 0 : 2),
      }, P);
    }
  });
  useEffect(() => { const f = (): void => setS((o) => ({ ...o })); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  void theme.value; void lang.value;

  const onDscan = (e: MouseEvent): void => {
    const L = layout.current, cv = dscanRef.current; if (!L || !cv) return;
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left - L.L, py = e.clientY - r.top - L.T;
    if (px < 0 || py < 0 || px > L.pw || py > L.ph || !res) return;
    const y = Math.round(((px / L.pw) * L.yMax) / SCAN_STEP) * SCAN_STEP, tt = res.t0 + (py / L.ph) * L.span;
    set({ cursor: { y, t: tt }, y });
  };
  const setFlaw = (i: number, p: Partial<Flaw>): void => set({ flaws: s.flaws.map((f, j) => (j === i ? { ...f, ...p } : f)) });
  // Peak |amplitude| on screen within one pulse duration of an expected arrival, at the current scan position.
  const peakAt = (tc: number): number | null => {
    if (!res || res.rows.length !== res.samples * d.ys.length) return null;
    const half = Math.max(d.dz.tau, 4 * res.dt), i0 = Math.max(0, Math.floor((tc - half - res.t0) / res.dt)), i1 = Math.min(res.samples, Math.ceil((tc + half - res.t0) / res.dt));
    let m = 0;
    for (let i = i0; i < i1; i++) m = Math.max(m, Math.abs(res.rows[row * res.samples + i] as number));
    return m * gainLin * 100;
  };
  const pct = (v: number | null): string => (v === null ? '…' : `${num(v, 0)} %`);
  const cursorDepth = s.cursor ? depthFromTime(s.cursor.t, G.S, d.cL, d.t0) : NaN;
  const xc = s.blockLength / 2;

  return (
    <div class="ut">
      <div class="ut-setup">
        <Panel title={t('tofd.pair')}>
          <NumberField label={t('probe.frequency')} value={s.frequency / MHz} unit="MHz" min={1} max={20} step={0.5} onChange={(v) => set({ frequency: v * MHz })} testId="tofd-frequency" />
          <LengthField label={t('probe.diameter')} metres={s.crystalD} minM={2 * mm} maxM={20 * mm} onChange={(v) => set({ crystalD: v })} />
          <NumberField label={t('ut.bandwidth')} value={s.bandwidth * 100} unit="%" min={20} max={120} step={5} onChange={(v) => set({ bandwidth: v / 100 })} testId="tofd-bandwidth" />
          <NumberField label={t('tofd.angle')} value={toDeg(s.angle)} unit="°" min={30} max={75} step={1} onChange={(v) => set({ angle: v * deg })} testId="tofd-angle" />
          <label class="field"><span>{t('ut.wedgeMaterial')}</span>
            <select value={s.wedgeMaterialId} onChange={(e) => set({ wedgeMaterialId: (e.target as HTMLSelectElement).value as TofdState['wedgeMaterialId'] })}>
              <option value="acrylic">{MATERIALS.find((m) => m.id === 'acrylic')?.name}</option><option value="rexolite">{MATERIALS.find((m) => m.id === 'rexolite')?.name}</option>
            </select></label>
          <LengthField label={t('ut.crystalHeight')} metres={s.crystalHeight} minM={2 * mm} maxM={30 * mm} onChange={(v) => set({ crystalHeight: v })} />
          <LengthField label={t('tofd.pcs')} metres={d.pcs} minM={5 * mm} maxM={Math.max(10 * mm, s.blockLength - 20 * mm)} onChange={(v) => set({ pcs: v })} testId="pcs" />
          <button type="button" onClick={() => set({ pcs: null })} disabled={s.pcs === null} data-testid="pcs-optimal">{t('tofd.pcsOptimal')}</button>
        </Panel>
        <Panel title={t('ut.part')}>
          <label class="field"><span>{t('probe.material')}</span>
            <select value={s.materialId} onChange={(e) => set({ materialId: (e.target as HTMLSelectElement).value })} data-testid="tofd-material">
              {MATERIALS.filter((m) => m.shear_m_s !== null && !['acrylic', 'rexolite'].includes(m.id)).map((m) => <option value={m.id}>{m.name}</option>)}
            </select></label>
          <LengthField label={t('tofd.thickness')} metres={s.thickness} minM={5 * mm} maxM={200 * mm} onChange={(v) => set({ thickness: v, flaws: s.flaws.map((f) => ({ ...f, z: Math.min(f.z, v - 0.5 * mm) })) })} testId="tofd-thickness" />
          <LengthField label={t('tofd.scanLength')} metres={s.scanLength} minM={20 * mm} maxM={400 * mm} onChange={(v) => set({ scanLength: v, y: Math.min(s.y, v) })} />
          <label class="check"><input type="checkbox" checked={s.attenuation} onChange={(e) => set({ attenuation: (e.target as HTMLInputElement).checked })} /> {t('ut.attenuation')}</label>
          <label class="check"><input type="checkbox" checked={s.grain} onChange={(e) => set({ grain: (e.target as HTMLInputElement).checked })} /> {t('ut.grain')}</label>
        </Panel>
        <Panel title={t('tofd.flaws')}>
          {s.flaws.map((f, i) => (
            <fieldset class="refl">
              <legend>{`${i + 1}`}</legend>
              <label class="field"><span>{t('ut.reflKind')}</span>
                <select value={f.kind} onChange={(e) => setFlaw(i, { kind: (e.target as HTMLSelectElement).value as Flaw['kind'] })} data-testid={`flaw-${i}-kind`}>
                  <option value="crack">{t('tofd.crack')}</option><option value="pore">{t('tofd.pore')}</option><option value="sdh">{t('ut.sdh')}</option>
                </select></label>
              <LengthField label={t('tofd.offset')} metres={f.x - xc} minM={-s.blockLength / 2 + 1 * mm} maxM={s.blockLength / 2 - 1 * mm} onChange={(v) => setFlaw(i, { x: xc + v })} testId={`flaw-${i}-offset`} />
              <LengthField label={f.kind === 'crack' ? t('tofd.topDepth') : t('ut.depth')} metres={f.z} minM={0} maxM={s.thickness} onChange={(v) => setFlaw(i, { z: v })} testId={`flaw-${i}-depth`} />
              <LengthField label={f.kind === 'crack' ? t('tofd.height') : t('ut.diameter')} metres={f.size} minM={0.5 * mm} maxM={s.thickness} onChange={(v) => setFlaw(i, { size: v })} testId={`flaw-${i}-size`} />
              <LengthField label={t('tofd.start')} metres={f.y0} minM={0} maxM={s.scanLength} onChange={(v) => setFlaw(i, { y0: v, y1: Math.max(v, f.y1) })} />
              <LengthField label={t('tofd.end')} metres={f.y1} minM={0} maxM={s.scanLength} onChange={(v) => setFlaw(i, { y1: v, y0: Math.min(v, f.y0) })} />
              <button type="button" onClick={() => set({ flaws: s.flaws.filter((_, j) => j !== i) })}>{t('ut.remove')}</button>
            </fieldset>
          ))}
          <button type="button" onClick={() => set({ flaws: [...s.flaws, { kind: 'crack', x: xc, z: s.thickness / 2, size: Math.min(4 * mm, s.thickness / 4), y0: s.scanLength / 3, y1: s.scanLength / 2 }] })} data-testid="tofd-add-flaw">{t('ut.add')}</button>
        </Panel>
      </div>

      <div class="ut-images" dir="ltr">
        {d.warnings.map((w) => <p class="warn" role="alert">{t(w)}</p>)}
        <figure class="plot">
          <canvas ref={sectionRef} class="section" role="img" aria-label={t('tofd.sectionLabel')} />
        </figure>
        <figure class="plot">
          <canvas ref={ascanRef} class="ascan" role="img" aria-label={t('tofd.ascanLabel')} data-testid="tofd-ascan" />
          <figcaption>{t('tofd.ascanAxis')}</figcaption>
        </figure>
        <figure class="plot">
          <canvas ref={dscanRef} class="dscan" role="img" aria-label={t('tofd.dscanLabel')} onClick={onDscan} data-testid="tofd-dscan" />
          <figcaption>{t('tofd.dscanAxis', { unit: lenUnit() })}</figcaption>
          <label class="field slider" dir={lang.value === 'ar' ? 'rtl' : 'ltr'}><span>{t('tofd.position')}: {fmtLen(s.y)}</span>
            <input type="range" min={0} max={s.scanLength} step={SCAN_STEP} value={s.y} onInput={(e) => set({ y: +(e.target as HTMLInputElement).value })} data-testid="tofd-position" /></label>
        </figure>
        <div class="instrument">
          <div class="row">
            <NumberField label={t('ut.gain')} value={s.gain} unit="dB" min={-20} max={40} step={1} onChange={(v) => set({ gain: v })} testId="tofd-gain" />
            <NumberField label={t('tofd.cursorTime')} value={s.cursor ? toUs(s.cursor.t) : toUs(G.tLateral)} unit="µs" min={0} max={200} step={0.01} onChange={(v) => set({ cursor: { y: s.y, t: v * 1e-6 } })} testId="tofd-cursor-t" />
          </div>
          <label class="check"><input type="checkbox" checked={s.phaseMarks} onChange={(e) => set({ phaseMarks: (e.target as HTMLInputElement).checked })} data-testid="tofd-phase" /> {t('tofd.phaseMarks')}</label>
          <p class="hint">{t('tofd.cursorHint')}</p>
        </div>
      </div>

      <div class="ut-results">
        <Panel title={t('tofd.cursor')}>
          {s.cursor ? <>
            <Readout label={t('tofd.time')} value={fmtUs(s.cursor.t)} testId="tofd-cursor-time" />
            <Readout label={t('ut.depth')} value={!Number.isFinite(cursorDepth) ? t('tofd.aboveLateral') : cursorDepth > s.thickness ? `${fmtLen(cursorDepth)} · ${t('tofd.belowBackwall')}` : fmtLen(cursorDepth)} testId="tofd-cursor-depth" />
            <Readout label={t('tofd.position')} value={fmtLen(s.cursor.y)} />
          </> : <p class="hint">{t('tofd.cursorNone')}</p>}
        </Panel>
        <Panel title={t('tofd.atPosition')}>
          <Readout label={t('tofd.position')} value={fmtLen(s.y)} />
          <Readout label={t('tofd.lwAmp')} value={pct(peakAt(G.tLateral))} testId="tofd-lw-amp" />
          <Readout label={t('tofd.bwAmp')} value={pct(peakAt(G.tBackwall))} testId="tofd-bw-amp" />
          <p class="hint">{t('tofd.shadowNote')}</p>
        </Panel>
        <Panel title={t('tofd.timing')}>
          <Readout label={t('tofd.pcs')} value={fmtLen(d.pcs)} testId="pcs-out" />
          <Readout label={t('tofd.crossDepth')} value={fmtLen(d.crossDepth)} />
          <Readout label={t('ut.wedgeAngle')} value={d.wedgeAngle === null ? t('ut.none') : `${num(toDeg(d.wedgeAngle), 1)}°`} />
          <Readout label={t('tofd.wedgeDelay')} value={fmtUs(d.t0)} testId="tofd-t0" />
          <Readout label={t('tofd.lateral')} value={fmtUs(G.tLateral - d.t0)} testId="t-lateral" />
          <Readout label={t('tofd.backwall')} value={fmtUs(G.tBackwall - d.t0)} testId="t-backwall" />
          <Readout label={t('tofd.modeConverted')} value={fmtUs(G.tModeConverted - d.t0)} />
          <Readout label={t('tofd.pulse')} value={fmtUs(d.dz.tau, 3)} />
          <Readout label={t('tofd.dzLateral')} value={fmtLen(d.dz.lateral)} testId="tofd-dz-lateral" />
          <Readout label={t('tofd.dzBackwall')} value={fmtLen(d.dz.backwall)} testId="tofd-dz-backwall" />
          <Readout label={t('tofd.resolution')} value={fmtLen(sampleDepthStep(d, Math.max(0.5 * mm, d.crossDepth)))} />
          <p class="hint">{t('tofd.timesNote')}</p>
        </Panel>
        <Panel title={t('tofd.flawReadings')}>
          {s.flaws.map((f, i) => {
            const r = readFlaw(f, d);
            return <div class="flawread">
              <Readout label={`${i + 1}: ${t('tofd.trueDepth')}`} value={fmtLen(r.trueTop)} />
              <Readout label={`${i + 1}: ${t('tofd.depthFromTime')}`} value={Number.isFinite(r.measuredTop) ? fmtLen(r.measuredTop) : t('tofd.noTip')} testId={`flaw-${i}-measured`} />
              {r.trueBottom !== null && r.measuredBottom !== null && <Readout label={`${i + 1}: ${t('tofd.heightFromTime')}`} value={Number.isFinite(r.measuredTop) ? fmtLen(r.measuredBottom - r.measuredTop) : fmtLen(r.measuredBottom)} testId={`flaw-${i}-height`} />}
              {r.hidden && <p class="warn">{t('tofd.inDeadZone')}</p>}
            </div>;
          })}
          <p class="hint">{t('tofd.offsetNote')}</p>
        </Panel>
        <details class="panel theory">
          <summary>{t('ut.theory')}</summary>
          <p dir="ltr" class="eq">t = 2√(S² + d²)/c + t₀ · d = √((c(t − t₀)/2)² − S²)</p><p>{t('tofd.th.depth')}</p>
          <p dir="ltr" class="eq">PCS = 2 · (2T/3) · tan θ = {fmtLen(optimalPcs(s.thickness, s.angle))}</p><p>{t('tofd.th.pcs')}</p>
          <p dir="ltr" class="eq">t(y) = 2√(S² + d² + (y − y₀)²)/c + t₀</p><p>{t('tofd.th.hyperbola')}</p>
          <p dir="ltr" class="eq">τ = 2σ√(2 ln 10) · d_LW = √((S + cτ/2)² − S²)</p><p>{t('tofd.th.deadZone')}</p>
          <p>{t('tofd.th.phase')} <a href="https://www.ndt.net/?id=28269" target="_blank" rel="noopener noreferrer">ndt.net/?id=28269</a></p>
          <h3>{t('ws.limits')}</h3><p>{t('tofd.th.limits')}</p>
          <p>{t('ut.th.validation')} <a href="#validation">{t('nav.validation')}</a> · <LegacyLink /></p>
        </details>
      </div>
    </div>
  );
}
