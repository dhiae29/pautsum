import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { MATERIALS, BLOCKS, LIBRARY, missingFields, readGate, dacAt, tcgGainDb, skipDistance, mm, MHz, deg, toDeg, toUs, type ConventionalSetup, type Reflector, type GateReading } from '@ultrasim/core';
import type { UtReply, UtRequest } from '../workers/ut.worker.ts';
import { t, num, lang } from '../i18n/index.ts';
import { units, toLen, fromLen, lenUnit, fmtLen, theme } from '../state.ts';
import { NumberField, LengthField, Readout, Panel, LegacyLink } from '../components.tsx';
import { DEFAULT_STATE, PRESETS, PROBE_RECORDS, derive, fromRecord, setupToJson, setupFromJson, type UtState } from './model.ts';
import { drawSection, drawAscan, palette } from './draw.ts';

/** Latest worker reply, and whether a newer request is still running (the reply then belongs to an older setup). */
function useUtWorker(setup: ConventionalSetup | null): { res: UtReply | null; pending: boolean } {
  const [res, setRes] = useState<UtReply | null>(null);
  const [sent, setSent] = useState(0);
  // Re-run only when the physics input changes, not on display-only edits (gain, gates, DAC).
  const key = setup ? JSON.stringify(setup) : '';
  const ref = useRef<{ w: Worker; id: number } | null>(null);
  useEffect(() => {
    const w = new Worker(new URL('../workers/ut.worker.ts', import.meta.url), { type: 'module' });
    ref.current = { w, id: 0 };
    w.onmessage = (e: MessageEvent<UtReply>) => { if (ref.current && e.data.id === ref.current.id) setRes(e.data); };
    return () => { w.terminate(); ref.current = null; };
  }, []);
  useEffect(() => {
    const r = ref.current;
    if (!r) return;
    if (!setup) { setRes(null); return; }
    r.id++;
    setSent(r.id);
    const msg: UtRequest = { id: r.id, setup };
    r.w.postMessage(msg);
  }, [key]);
  return { res, pending: setup !== null && (res === null || res.id !== sent) };
}

/** A tick step of 1, 2 or 5 × 10^n display units giving about five ticks. */
function niceStep(rangeM: number): number {
  const r = toLen(rangeM) / 5, p = 10 ** Math.floor(Math.log10(r)), m = r / p;
  return fromLen((m < 1.5 ? 1 : m < 3.5 ? 2 : 5) * p);
}

const db = (x: number): number => 20 * Math.log10(x);
/** Screen saturation level, as on most flaw detectors (fraction of full screen height). */
const SATURATION = 1.1;

export function UtWorkspace() {
  const [s, setS] = useState<UtState>(DEFAULT_STATE);
  const set = (p: Partial<UtState>): void => setS((o) => ({ ...o, ...p }));
  const d = useMemo(() => derive(s), [s]);
  const { res, pending } = useUtWorker(d.setup);
  const sectionRef = useRef<HTMLCanvasElement>(null), ascanRef = useRef<HTMLCanvasElement>(null);
  const angle = s.probeKind === 'angle';
  const gainLin = 10 ** (s.gain / 20);

  // Display trace (gain and TCG applied) and gate readings. Cheap per-sample work on the main thread.
  const view = useMemo(() => {
    if (!res) return null;
    const n = res.data.length, disp = new Float32Array(n), rect = new Float32Array(n), sPer = (d.cPart * res.dt) / 2;
    const useTcg = s.tcg && s.dac.length > 0;
    for (let i = 0; i < n; i++) {
      const g = gainLin * (useTcg ? 10 ** (tcgGainDb(s.dac, i * sPer) / 20) : 1), v = (res.data[i] as number) * g;
      disp[i] = s.rf ? v : Math.abs(v); rect[i] = Math.abs(v);
    }
    const read = (g: UtState['gateA']): GateReading | null => readGate(rect, res.dt, d.cPart, g, d.beta, d.thickness, s.gateMode);
    return { disp, rect, a: read(s.gateA), b: read(s.gateB), useTcg };
  }, [res, s.gain, s.tcg, s.dac, s.rf, s.gateA, s.gateB, s.gateMode, d.thickness, d.cPart, d.beta]);

  const rawAt = (r: GateReading): number => r.amplitude / (gainLin * (view?.useTcg ? 10 ** (tcgGainDb(s.dac, r.s) / 20) : 1));

  useEffect(() => {
    const P = palette(document.documentElement);
    if (sectionRef.current) drawSection(sectionRef.current, {
      thickness: d.thickness, blockLength: d.blockLength, profile: d.profile, indexX: s.indexX, beta: d.beta, range: s.range, spread6: d.spread6,
      nearField: res?.nearField ?? 0, reflectors: d.profile ? [] : s.reflectors, angle, wedgeAngle: d.wedgeAngle, indexOffset: d.wedge?.indexOffset ?? 0,
      crystalHeight: s.crystalHeight, fmt: fmtLen, labels: { nearField: 'N', index: t('ut.index') },
    }, P);
    if (ascanRef.current && view && res) drawAscan(ascanRef.current, {
      display: view.disp, rf: s.rf, dt: res.dt, c: d.cPart, range: s.range,
      gates: [{ ...s.gateA, color: 'red', label: 'A' }, { ...s.gateB, color: 'blue', label: 'B' }],
      dac: s.dac, tcg: view.useTcg, gainLin, fmt: (m) => num(toLen(m), units.value === 'mm' ? 0 : 1), tickStep: niceStep(s.range),
    }, P);
  });
  useEffect(() => { const f = (): void => setS((o) => ({ ...o })); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  void theme.value; void lang.value;

  const autoGain = (): void => {
    if (!res || !view) return;
    const r = readGate(view.rect, res.dt, d.cPart, { ...s.gateA, threshold: 0 }, d.beta, d.thickness, 'peak');
    if (r && r.amplitude > 0) set({ gain: Math.min(110, Math.max(0, Math.round((s.gain + db(0.8 / r.amplitude)) * 2) / 2)) });
  };
  // After loading a preset, set gate A to 80 % once the new A-scan arrives (as an inspector would).
  const pendingAuto = useRef(false);
  useEffect(() => { if (pendingAuto.current && res && view) { pendingAuto.current = false; autoGain(); } }, [res]);
  const saturated = (r: GateReading | null): boolean => r !== null && r.amplitude > SATURATION;
  const recordDac = (): void => { if (!pending && view?.a && !view.useTcg && !saturated(view.a)) set({ dac: [...s.dac, { s: view.a.s, amp: rawAt(view.a) }] }); };
  const setRef = (i: number, p: Partial<Reflector>): void => set({ reflectors: s.reflectors.map((r, j) => (j === i ? { ...r, ...p } as Reflector : r)) });

  const rec = s.libraryId ? LIBRARY.find((r) => r.id === s.libraryId) : undefined;
  const libMissing = rec ? missingFields(rec) : [];
  const [fileError, setFileError] = useState(false);
  const saveSetup = (): void => {
    const url = URL.createObjectURL(new Blob([setupToJson(s)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'ultrasim-ut-setup.json'; a.click();
    // Revoking too early cancels the download on slow devices (seen under load in e2e).
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const loadSetup = (e: Event): void => {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    if (!f) return;
    void f.text().then((txt) => { try { setS(setupFromJson(txt)); setFileError(false); } catch { setFileError(true); } input.value = ''; });
  };

  const g = view?.a ?? null, gb = view?.b ?? null;
  const pctDac = g && s.dac.length ? db(rawAt(g) / dacAt(s.dac, g.s)) : null;
  const fmtDeg = (r: number | null): string => (r === null ? t('ut.none') : `${num(toDeg(r), 1)}°`);

  return (
    <div class="ut">
      <div class="ut-setup">
        <Panel title={t('ut.presets')}>
          <div class="chips">{PRESETS.map((p) => <button type="button" onClick={() => { pendingAuto.current = true; setS({ ...DEFAULT_STATE, ...p.state }); }} data-testid={`preset-${p.id}`}>{t(`ut.preset.${p.id}`)}</button>)}</div>
        </Panel>
        <Panel title={t('ut.part')}>
          <label class="field"><span>{t('ut.block')}</span>
            <select value={d.block.id} onChange={(e) => { const id = (e.target as HTMLSelectElement).value, b = BLOCKS.find((x) => x.id === id)?.profile?.(); set({ blockId: id, ...(b ? { indexX: Math.min(s.indexX, b.width) } : {}) }); }} data-testid="ut-block">
              {BLOCKS.map((b) => <option value={b.id} disabled={!b.profile}>{t(`block.${b.id}`)}</option>)}
            </select></label>
          {d.block.id !== 'plate-generic' && <p class="note" data-testid="ut-block-note">{t(`block.note.${d.block.id}`)}</p>}
          <label class="field"><span>{t('probe.material')}</span>
            <select value={s.materialId} onChange={(e) => set({ materialId: (e.target as HTMLSelectElement).value, cLOverride: null, cSOverride: null })} data-testid="ut-material">
              {MATERIALS.filter((m) => m.shear_m_s !== null && !['acrylic', 'rexolite'].includes(m.id)).map((m) => <option value={m.id}>{m.name}</option>)}
            </select></label>
          <NumberField label={t('ut.cL')} value={d.cL} unit="m/s" min={1000} max={12000} step={10} onChange={(v) => set({ cLOverride: v })} testId="ut-cl" />
          {d.cS !== null && <NumberField label={t('ut.cS')} value={d.cS} unit="m/s" min={500} max={8000} step={10} onChange={(v) => set({ cSOverride: v })} testId="ut-cs" />}
          {!d.profile && <LengthField label={t('tofd.thickness')} metres={s.thickness} minM={2 * mm} maxM={400 * mm} onChange={(v) => set({ thickness: v })} testId="ut-thickness" />}
          <label class="check"><input type="checkbox" checked={s.attenuation} onChange={(e) => set({ attenuation: (e.target as HTMLInputElement).checked })} /> {t('ut.attenuation')}</label>
          <label class="check"><input type="checkbox" checked={s.grain} onChange={(e) => set({ grain: (e.target as HTMLInputElement).checked })} /> {t('ut.grain')}</label>
          {s.grain && <NumberField label={t('ut.seed')} value={s.seed} unit="#" min={1} max={99999} step={1} onChange={(v) => set({ seed: Math.round(v) })} />}
        </Panel>
        <Panel title={t('ut.probe')}>
          <label class="field"><span>{t('ut.library')}</span>
            <select value={s.libraryId ?? ''} onChange={(e) => { const r = LIBRARY.find((x) => x.id === (e.target as HTMLSelectElement).value); set(r ? fromRecord(r) : { libraryId: null }); }} data-testid="ut-library">
              <option value="">{t('ut.library.custom')}</option>
              {PROBE_RECORDS.map((r) => <option value={r.id}>{r.name}</option>)}
            </select></label>
          {libMissing.length > 0 && <p class="warn">{t('ut.library.missing', { fields: libMissing.join(', ') })}</p>}
          <p class="note">{t('ut.library.later', { n: String(LIBRARY.length - PROBE_RECORDS.length) })}</p>
          <label class="field"><span>{t('ut.probeKind')}</span>
            <select value={s.probeKind} onChange={(e) => set({ probeKind: (e.target as HTMLSelectElement).value as UtState['probeKind'] })} data-testid="ut-kind">
              <option value="straight">{t('ut.kind.straight')}</option><option value="angle">{t('ut.kind.angle')}</option>
            </select></label>
          <NumberField label={t('probe.frequency')} value={s.frequency / MHz} unit="MHz" min={0.5} max={20} step={0.25} onChange={(v) => set({ frequency: v * MHz })} testId="ut-frequency" />
          <label class="field"><span>{t('ut.crystalShape')}</span>
            <select value={s.crystalShape} onChange={(e) => set({ crystalShape: (e.target as HTMLSelectElement).value as UtState['crystalShape'], libraryId: null })} data-testid="ut-shape">
              <option value="circular">{t('ut.shape.circular')}</option><option value="rect">{t('ut.shape.rect')}</option>
            </select></label>
          <LengthField label={s.crystalShape === 'rect' ? t('ut.crystalA') : t('probe.diameter')} metres={s.crystalD} minM={3 * mm} maxM={40 * mm} onChange={(v) => set({ crystalD: v, libraryId: null })} testId="ut-diameter" />
          {s.crystalShape === 'rect' && <LengthField label={t('ut.crystalB')} metres={s.crystalB} minM={3 * mm} maxM={40 * mm} onChange={(v) => set({ crystalB: v, libraryId: null })} testId="ut-crystal-b" />}
          <NumberField label={t('ut.bandwidth')} value={s.bandwidth * 100} unit="%" min={20} max={120} step={5} onChange={(v) => set({ bandwidth: v / 100 })} />
          {angle && <>
            <NumberField label={t('ut.nominal')} value={toDeg(s.nominalAngle)} unit="°" min={0} max={85} step={1} onChange={(v) => set({ nominalAngle: v * deg })} testId="ut-angle" />
            <label class="field"><span>{t('probe.wave')}</span>
              <select value={s.waveMode} onChange={(e) => set({ waveMode: (e.target as HTMLSelectElement).value as 'S' | 'L' })}>
                <option value="S">{t('probe.wave.S')}</option><option value="L">{t('probe.wave.L')}</option>
              </select></label>
            <label class="field"><span>{t('ut.wedgeMaterial')}</span>
              <select value={s.wedgeMaterialId} onChange={(e) => set({ wedgeMaterialId: (e.target as HTMLSelectElement).value as UtState['wedgeMaterialId'] })}>
                <option value="acrylic">{MATERIALS.find((m) => m.id === 'acrylic')?.name}</option><option value="rexolite">{MATERIALS.find((m) => m.id === 'rexolite')?.name}</option>
              </select></label>
            <LengthField label={t('ut.crystalHeight')} metres={s.crystalHeight} minM={2 * mm} maxM={40 * mm} onChange={(v) => set({ crystalHeight: v })} />
            <NumberField label={t('ut.legs')} value={s.legs} unit="" min={1} max={4} step={1} onChange={(v) => set({ legs: Math.round(v) })} />
          </>}
        </Panel>
        <Panel title={t('ut.reflectors')}>
          {d.profile ? <p class="note">{t('ut.block.reflectorsOff')}</p> : <>
          {s.reflectors.map((r, i) => (
            <fieldset class="refl">
              <legend>{`${i + 1}`}</legend>
              <label class="field"><span>{t('ut.reflKind')}</span>
                <select value={r.kind} onChange={(e) => setRef(i, { kind: (e.target as HTMLSelectElement).value as Reflector['kind'] })}>
                  <option value="sdh">{t('ut.sdh')}</option><option value="fbh">{t('ut.fbh')}</option>
                </select></label>
              <LengthField label={t('ut.posX')} metres={r.x} minM={0} maxM={s.blockLength} onChange={(v) => setRef(i, { x: v })} />
              <LengthField label={t('ut.depth')} metres={r.z} minM={0.5 * mm} maxM={s.thickness} onChange={(v) => setRef(i, { z: v })} />
              <LengthField label={t('ut.diameter')} metres={r.d} minM={0.5 * mm} maxM={10 * mm} onChange={(v) => setRef(i, { d: v })} />
              <button type="button" onClick={() => set({ reflectors: s.reflectors.filter((_, j) => j !== i) })}>{t('ut.remove')}</button>
            </fieldset>
          ))}
          <button type="button" onClick={() => set({ reflectors: [...s.reflectors, { kind: 'sdh', x: s.indexX + (s.thickness / 2) * Math.tan(d.beta), z: s.thickness / 2, d: 2 * mm }] })} data-testid="ut-add-reflector">{t('ut.add')}</button>
          </>}
        </Panel>
        <Panel title={t('ut.file')}>
          <div class="row">
            <button type="button" onClick={saveSetup} data-testid="ut-save">{t('ut.save')}</button>
            <label class="button">{t('ut.load')}<input type="file" accept="application/json,.json" class="visually-hidden" onChange={loadSetup} data-testid="ut-load" /></label>
          </div>
          {fileError && <p class="warn" role="alert">{t('ut.loadError')}</p>}
        </Panel>
      </div>

      <div class="ut-images" dir="ltr">
        {d.warnings.filter((w) => w !== 'ut.warn.unverified').map((w) => <p class="warn" role="alert">{t(w)}</p>)}
        <figure class="plot">
          <canvas ref={sectionRef} class="section" role="img" aria-label={t('ut.sectionLabel')} />
          <label class="field slider" dir={lang.value === 'ar' ? 'rtl' : 'ltr'}><span>{t('ut.position')}: {fmtLen(s.indexX)}</span>
            <input type="range" min={0} max={d.blockLength} step={0.0005} value={s.indexX} onInput={(e) => set({ indexX: +(e.target as HTMLInputElement).value })} data-testid="ut-position" /></label>
        </figure>
        <figure class="plot">
          <canvas ref={ascanRef} class="ascan" role="img" aria-label={t('ut.ascanLabel')} data-testid="ut-ascan" />
          <figcaption>{t('ut.axis', { unit: lenUnit() })}</figcaption>
        </figure>
        <div class="instrument" dir={lang.value === 'ar' ? 'rtl' : 'ltr'}>
          <div class="gainrow">
            <NumberField label={t('ut.gain')} value={s.gain} unit="dB" min={0} max={110} step={0.5} onChange={(v) => set({ gain: v })} testId="ut-gain" />
            <button type="button" onClick={() => set({ gain: Math.max(0, s.gain - 6) })}>−6 dB</button>
            <button type="button" onClick={() => set({ gain: Math.min(110, s.gain + 6) })}>+6 dB</button>
            <button type="button" onClick={autoGain} data-testid="ut-auto80">{t('ut.auto80')}</button>
          </div>
          <div class="gainrow">
            <LengthField label={t('ut.range')} metres={s.range} minM={10 * mm} maxM={1000 * mm} onChange={(v) => set({ range: v })} testId="ut-range" />
            <label class="field"><span>{t('ut.gateMode')}</span>
              <select value={s.gateMode} onChange={(e) => set({ gateMode: (e.target as HTMLSelectElement).value as 'peak' | 'flank' })}>
                <option value="peak">{t('ut.peak')}</option><option value="flank">{t('ut.flank')}</option>
              </select></label>
            <label class="check"><input type="checkbox" checked={s.rf} onChange={(e) => set({ rf: (e.target as HTMLInputElement).checked })} /> {t('ut.rf')}</label>
          </div>
          <div class="gates">
            {(['gateA', 'gateB'] as const).map((k) => (
              <fieldset class={`gate ${k}`}><legend>{t(k === 'gateA' ? 'ut.gateA' : 'ut.gateB')}</legend>
                <LengthField label={t('ut.gateStart')} metres={s[k].start} minM={0} maxM={s.range} onChange={(v) => set({ [k]: { ...s[k], start: v } })} testId={`${k}-start`} />
                <LengthField label={t('ut.gateWidth')} metres={s[k].width} minM={0.5 * mm} maxM={s.range} onChange={(v) => set({ [k]: { ...s[k], width: v } })} testId={`${k}-width`} />
                <NumberField label={t('ut.threshold')} value={s[k].threshold * 100} unit="%" min={1} max={100} step={1} onChange={(v) => set({ [k]: { ...s[k], threshold: v / 100 } })} />
              </fieldset>
            ))}
          </div>
          <div class="gainrow">
            <button type="button" onClick={recordDac} disabled={pending || !g || !!view?.useTcg || saturated(g)} data-testid="ut-dac-record">{t('ut.dacRecord')}</button>
            <button type="button" onClick={() => set({ dac: [], tcg: false })} disabled={!s.dac.length}>{t('ut.dacClear')}</button>
            <label class="check"><input type="checkbox" checked={s.tcg} disabled={!s.dac.length} onChange={(e) => set({ tcg: (e.target as HTMLInputElement).checked })} data-testid="ut-tcg" /> TCG</label>
          </div>
          <p class="hint">{t('ut.dacHint', { n: s.dac.length })}</p>
        </div>
      </div>

      <div class="ut-results">
        <Panel title={t('ut.readA')}>
          {g ? <>
            <Readout label={t('ut.amplitude')} value={saturated(g) ? `> ${num(SATURATION * 100, 0)} %` : `${num(g.amplitude * 100, 0)} %`} testId="ut-a-amp" />
            {saturated(g) && <p class="warn" role="note">{t('ut.saturated')}</p>}
            <Readout label={t('ut.soundPath')} value={fmtLen(g.s)} testId="ut-a-s" />
            <Readout label={t('ut.depth')} value={fmtLen(g.depth)} testId="ut-a-depth" />
            {angle && <Readout label={t('ut.surface')} value={fmtLen(g.surface)} testId="ut-a-surface" />}
            {angle && <Readout label={t('ut.leg')} value={`${g.leg}`} />}
            {pctDac !== null && <Readout label={t('ut.toDac')} value={`${pctDac >= 0 ? '+' : ''}${num(pctDac, 1)} dB`} testId="ut-a-dac" />}
          </> : <p class="hint" data-testid="ut-a-none">{t('ut.noSignal')}</p>}
          {gb && <Readout label={`${t('ut.gateB')}: ${t('ut.soundPath')}`} value={fmtLen(gb.s)} />}
          {g && gb && <Readout label="B − A" value={fmtLen(gb.s - g.s)} />}
        </Panel>
        <Panel title={t('ut.beam')}>
          {angle && <>
            <Readout label={t('ut.wedgeAngle')} value={fmtDeg(d.wedgeAngle)} testId="ut-wedge-angle" />
            <Readout label={t('ut.refractedL')} value={fmtDeg(d.wedge?.angleL ?? null)} />
            <Readout label={t('ut.refractedS')} value={fmtDeg(d.wedge?.angleS ?? null)} />
            <Readout label={t('ut.crit1')} value={fmtDeg(d.wedge?.firstCritical ?? null)} testId="ut-crit1" />
            <Readout label={t('ut.crit2')} value={fmtDeg(d.wedge?.secondCritical ?? null)} testId="ut-crit2" />
            {d.wedge && <Readout label={t('ut.indexOffset')} value={fmtLen(d.wedge.indexOffset)} />}
            {d.wedge && <Readout label={t('ut.wedgeDelay')} value={`${num(toUs(d.wedge.wedgeDelay), 2)} µs`} />}
            <Readout label={t('ut.transmission')} value={d.transmissionKnown ? `${num(db(d.transmission), 1)} dB` : t('ut.none')} />
            <Readout label={t('ut.skip')} value={fmtLen(skipDistance(d.thickness, d.beta))} />
          </>}
          <Readout label={t('probe.wavelength')} value={fmtLen(d.cPart / s.frequency)} />
          <Readout label={t('probe.nearField')} value={res ? fmtLen(res.nearField) : '…'} testId="ut-near-field" />
          <Readout label={t('ut.spread6')} value={d.spread6 === null ? t('ut.none') : `±${num(toDeg(d.spread6), 1)}°`} />
          <Readout label={t('ut.spread20')} value={d.spread20 === null ? t('ut.none') : `±${num(toDeg(d.spread20), 1)}°`} />
          {d.warnings.includes('ut.warn.unverified') && <p class="warn">{t('probe.unverified', { fields: d.material.unverified.join(', ') })}</p>}
        </Panel>
        <details class="panel theory">
          <summary>{t('ut.theory')}</summary>
          <p dir="ltr" class="eq">sin θ₁ / c₁ = sin θ₂ / c₂</p><p>{t('ut.th.snell')}</p>
          <p dir="ltr" class="eq">N = D² f / 4c − l_w c_w / c</p><p>{t('ut.th.nearField')}</p>
          <p dir="ltr" class="eq">D(θ) = [2 J₁(x)/x]², x = π D sin θ / λ</p><p>{t('ut.th.beam')}</p>
          <p dir="ltr" class="eq">BW ∝ 1/s · SDH ∝ s^−1.5 · FBH ∝ 1/s²</p><p>{t('ut.th.laws')}</p>
          <p>{t('ut.th.transmission')}</p>
          <h3>{t('ws.limits')}</h3><p>{t('ut.th.limits')}</p>
          <p>{t('ut.th.validation')} <a href="#validation">{t('nav.validation')}</a> · <LegacyLink /></p>
        </details>
      </div>
    </div>
  );
}
