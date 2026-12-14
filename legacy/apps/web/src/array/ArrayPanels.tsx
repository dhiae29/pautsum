// Left column shared by the PAUT and TFM pages: examples, probe, wedge, part and flaws. Both pages edit the same set-up.
import type { ComponentChildren } from 'preact';
import { getMaterial, missingFields, mm, MHz, deg, toDeg, type Flaw } from '@ultrasim/core';
import { t } from '../i18n/index.ts';
import { NumberField, LengthField, MaterialField, Panel } from '../components.tsx';
import { ARRAY_LIBRARY, ARRAY_PRESETS, DEFAULT_ARRAY, applyArrayProbe, arrayState, setArray, type ArrayDerived, type ArrayState } from './model.ts';

export function Select<T extends string>(p: { label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (v: T) => void; testId: string }) {
  return (
    <label class="field"><span>{p.label}</span>
      <select value={p.value} onChange={(e) => p.onChange((e.target as HTMLSelectElement).value as T)} data-testid={p.testId}>
        {p.options.map(([v, text]) => <option value={v}>{text}</option>)}
      </select></label>
  );
}

/** `children`: the panel of the page itself (scan or image), placed first after the examples. */
export function ArrayPanels({ d, children }: { d: ArrayDerived; children: ComponentChildren }) {
  const s = arrayState.value, wedge = s.coupling === 'wedge';
  const setFlaw = (i: number, p: Partial<Flaw>): void => setArray({ flaws: s.flaws.map((f, j) => (j === i ? { ...f, ...p } : f)) });
  const rec = ARRAY_LIBRARY.find((r) => r.id === s.libraryId), missing = rec ? missingFields(rec).filter((k) => k === 'element_width_mm' || k === 'bandwidth_pct') : [];
  // A contact array sends longitudinal waves only, and its useful angles are centred on 0°; a shear wedge's are not.
  const couple = (coupling: ArrayState['coupling']): void => setArray({ coupling, beam: null, x0: null, x1: null, ...(coupling === 'contact' ? { waveMode: 'L', angleMin: -40 * deg, angleMax: 40 * deg } : { waveMode: 'S', angleMin: 40 * deg, angleMax: 70 * deg }) });
  return (
    <div class="ut-setup">
      <Panel title={t('ut.presets')}>
        <div class="chips">{ARRAY_PRESETS.map((p) => <button type="button" onClick={() => { arrayState.value = { ...DEFAULT_ARRAY, ...p.state }; }} data-testid={`arr-preset-${p.id}`}>{t(`arr.preset.${p.id}`)}</button>)}</div>
      </Panel>
      {children}
      <Panel title={t('arr.probe')}>
        <Select label={t('ut.library')} value={s.libraryId ?? ''} options={[['', t('ut.library.custom')], ...ARRAY_LIBRARY.map((r) => [r.id, [r.manufacturer, r.name].filter(Boolean).join(' ')] as const)]}
          onChange={(id) => { const r = ARRAY_LIBRARY.find((q) => q.id === id); setArray(r ? applyArrayProbe(r) : { libraryId: null }); }} testId="arr-library" />
        {rec && missing.length > 0 && <p class="warn">{t('ut.library.missing', { fields: missing.join(', ') })}</p>}
        {rec && <p class="src"><a href={rec.source} target="_blank" rel="noopener noreferrer">{rec.source}</a></p>}
        <NumberField label={t('probe.frequency')} value={s.frequency / MHz} unit="MHz" min={1} max={15} step={0.5} onChange={(v) => setArray({ frequency: v * MHz, libraryId: null })} testId="arr-frequency" />
        <NumberField label={t('arr.elements')} value={s.elements} unit="" min={2} max={128} step={1} onChange={(v) => setArray({ elements: Math.round(v), libraryId: null, beam: null })} testId="arr-elements" />
        <LengthField label={t('arr.pitch')} metres={s.pitch} minM={0.1 * mm} maxM={5 * mm} onChange={(v) => setArray({ pitch: v, libraryId: null })} testId="arr-pitch" />
        <LengthField label={t('arr.width')} metres={d.setup.width} minM={0.05 * mm} maxM={s.pitch} onChange={(v) => setArray({ width: v })} testId="arr-width" />
        <NumberField label={t('ut.bandwidth')} value={s.bandwidth * 100} unit="%" min={20} max={120} step={5} onChange={(v) => setArray({ bandwidth: v / 100 })} />
      </Panel>
      <Panel title={t('arr.coupling')}>
        <Select label={t('arr.mount')} value={s.coupling} options={[['contact', t('arr.contact')], ['wedge', t('arr.onWedge')]]} onChange={couple} testId="arr-coupling" />
        {wedge && <>
          <Select label={t('ut.wedgeMaterial')} value={s.wedgeMaterialId} options={(['rexolite', 'acrylic', 'water'] as const).map((id) => [id, id === 'water' ? t('arr.water') : getMaterial(id).name] as const)} onChange={(v) => setArray({ wedgeMaterialId: v })} testId="arr-wedge-material" />
          <NumberField label={t('ut.wedgeAngle')} value={toDeg(s.wedgeAngle)} unit="°" min={0} max={60} step={0.5} onChange={(v) => setArray({ wedgeAngle: v * deg })} testId="arr-wedge-angle" />
          <LengthField label={t('arr.firstHeight')} metres={s.firstHeight} minM={1 * mm} maxM={100 * mm} onChange={(v) => setArray({ firstHeight: v })} testId="arr-first-height" />
          <Select label={t('probe.wave')} value={s.waveMode} options={[['S', t('probe.wave.S')], ['L', t('probe.wave.L')]]} onChange={(v) => setArray({ waveMode: v })} testId="arr-wave" />
        </>}
      </Panel>
      <Panel title={t('ut.part')}>
        <MaterialField value={s.materialId} onChange={(id) => setArray({ materialId: id })} testId="arr-material" />
        <LengthField label={t('tofd.thickness')} metres={s.thickness} minM={5 * mm} maxM={200 * mm} onChange={(v) => setArray({ thickness: v })} testId="arr-thickness" />
        <Select label={t('ut.legs')} value={String(s.legs) as '1' | '2'} options={[['1', t('arr.legs1')], ['2', t('arr.legs2')]]} onChange={(v) => setArray({ legs: v === '2' ? 2 : 1 })} testId="arr-legs" />
        <label class="check"><input type="checkbox" checked={s.attenuation} onChange={(e) => setArray({ attenuation: (e.target as HTMLInputElement).checked })} /> {t('ut.attenuation')}</label>
      </Panel>
      <Panel title={t('tofd.flaws')}>
        {d.flaws.map((f, i) => (
          <fieldset class="refl">
            <legend>{`${i + 1}`}</legend>
            <Select label={t('ut.reflKind')} value={f.kind} options={[['sdh', t('ut.sdh')], ['pore', t('tofd.pore')], ['crack', t('tofd.crack')]]} onChange={(kind) => setFlaw(i, { kind })} testId={`arr-flaw-${i}-kind`} />
            <LengthField label={t('arr.flawX')} metres={f.x} minM={-300 * mm} maxM={300 * mm} onChange={(x) => setFlaw(i, { x })} testId={`arr-flaw-${i}-x`} />
            <LengthField label={f.kind === 'crack' ? t('tofd.topDepth') : t('ut.depth')} metres={f.z} minM={0} maxM={s.thickness} onChange={(z) => setFlaw(i, { z })} testId={`arr-flaw-${i}-z`} />
            <LengthField label={f.kind === 'crack' ? t('tofd.height') : t('ut.diameter')} metres={f.size} minM={0.5 * mm} maxM={f.kind === 'crack' ? s.thickness : 10 * mm} onChange={(size) => setFlaw(i, { size })} testId={`arr-flaw-${i}-size`} />
            <button type="button" onClick={() => setArray({ flaws: s.flaws.filter((_, j) => j !== i) })}>{t('ut.remove')}</button>
          </fieldset>
        ))}
        <button type="button" onClick={() => setArray({ flaws: [...s.flaws, { kind: 'sdh', x: wedge ? 30 * mm : 0, z: s.thickness / 2, size: 2 * mm, y0: 0, y1: 0 }] })} data-testid="arr-add-flaw">{t('ut.add')}</button>
      </Panel>
    </div>
  );
}
