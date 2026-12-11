import { useEffect, useState } from 'preact/hooks';
import { MATERIALS, getMaterial, velocity, wavelength, nearFieldCircular, beamSpread6dB, optimalPcs, tofdGeometry, mm, MHz, deg, toDeg, toUs, type WaveMode, type Status } from '@ultrasim/core';
import { t, num, lang, LANGUAGES, setLang } from './i18n/index.ts';
import { units, setUnits, theme, setTheme, fmtLen } from './state.ts';
import { NumberField, LengthField, Readout, Panel, Limits, LegacyLink } from './components.tsx';

export function UtPage() {
  const [matId, setMat] = useState('carbon-steel');
  const [wave, setWave] = useState<WaveMode>('L');
  const [fMHz, setF] = useState(5);
  const [D, setD] = useState(10 * mm);
  const m = getMaterial(matId), hasS = m.shear_m_s !== null, w = hasS ? wave : 'L';
  const c = velocity(m, w), f = fMHz * MHz;
  return (
    <div class="grid">
      <Panel title={t('probe.title')}>
        <label class="field"><span>{t('probe.material')}</span>
          <select value={matId} onChange={(e) => setMat((e.target as HTMLSelectElement).value)} data-testid="material">
            {MATERIALS.map((x) => <option value={x.id}>{x.name}</option>)}
          </select></label>
        <label class="field"><span>{t('probe.wave')}</span>
          <select value={w} onChange={(e) => setWave((e.target as HTMLSelectElement).value as WaveMode)}>
            <option value="L">{t('probe.wave.L')}</option>{hasS && <option value="S">{t('probe.wave.S')}</option>}
          </select></label>
        <NumberField label={t('probe.frequency')} value={fMHz} unit="MHz" min={0.5} max={20} step={0.25} onChange={setF} testId="frequency" />
        <LengthField label={t('probe.diameter')} metres={D} minM={2 * mm} maxM={40 * mm} onChange={setD} testId="diameter" />
      </Panel>
      <Panel title={m.name}>
        <Readout label={t('probe.velocity')} value={`${num(c, 0)} m/s`} />
        <Readout label={t('probe.wavelength')} value={fmtLen(wavelength(c, f))} />
        <Readout label={t('probe.nearField')} value={fmtLen(nearFieldCircular(D, f, c))} testId="near-field" />
        <Readout label={t('probe.spread')} value={`±${num(toDeg(beamSpread6dB(D, f, c)), 2)}°`} />
        {m.unverified.length > 0 && <p class="warn" role="note">{t('probe.unverified', { fields: m.unverified.join(', ') })}</p>}
        <p class="src">{m.source}</p>
        <Limits text={t('probe.limits')} />
      </Panel>
      <p class="phase">{t('ws.phase', { phase: 1 })} <LegacyLink /></p>
    </div>
  );
}

export function TofdPage() {
  const [T, setT] = useState(25 * mm);
  const [aDeg, setA] = useState(60);
  const [pcs, setPcs] = useState<number | null>(null);
  const steel = getMaterial('carbon-steel'), p = pcs ?? optimalPcs(T, aDeg * deg);
  const G = tofdGeometry({ pcs: p, xc: 0, thickness: T, cL: steel.longitudinal_m_s, cS: steel.shear_m_s as number, angle: aDeg * deg, frequency: 5 * MHz });
  return (
    <div class="grid">
      <Panel title={t('tofd.title')}>
        <LengthField label={t('tofd.thickness')} metres={T} minM={5 * mm} maxM={200 * mm} onChange={setT} />
        <NumberField label={t('tofd.angle')} value={aDeg} unit="°" min={30} max={75} step={1} onChange={setA} />
        <LengthField label={t('tofd.pcs')} metres={p} minM={5 * mm} maxM={500 * mm} onChange={setPcs} testId="pcs" />
      </Panel>
      <Panel title={steel.name}>
        <Readout label={t('tofd.pcs')} value={fmtLen(p)} testId="pcs-out" />
        <Readout label={t('tofd.lateral')} value={`${num(toUs(G.tLateral), 2)} µs`} testId="t-lateral" />
        <Readout label={t('tofd.backwall')} value={`${num(toUs(G.tBackwall), 2)} µs`} testId="t-backwall" />
        <Limits text={t('tofd.limits')} />
      </Panel>
      <p class="phase">{t('ws.phase', { phase: 2 })} <LegacyLink /></p>
    </div>
  );
}

export function LaterPage(p: { phase: number }) {
  return <div class="grid"><p class="phase">{t('ws.phase', { phase: p.phase })} <LegacyLink /></p></div>;
}

interface Row { id: string; model: string; title: string; reference: string; tolerance: string; phase?: number; result: { status: Status; measured: string; expected: string } }

export function ValidationPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    const w = new Worker(new URL('./workers/validation.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Row[]>) => { setRows(e.data); w.terminate(); };
    w.postMessage('run');
    return () => w.terminate();
  }, []);
  const n = (s: Status): number => rows?.filter((r) => r.result.status === s).length ?? 0;
  return (
    <section class="panel wide">
      <h2>{t('val.title')}</h2>
      <p>{t('val.intro')}</p>
      {!rows ? <p aria-live="polite">{t('val.running')}</p> : <>
        <p class="summary" data-testid="val-summary" data-fail={n('fail')}>{t('val.summary', { pass: n('pass'), fail: n('fail'), planned: n('planned') })}</p>
        <div class="scroll"><table>
          <thead><tr>{['status', 'model', 'case', 'measured', 'expected', 'tolerance', 'reference'].map((k) => <th>{t(`val.col.${k}`)}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr class={r.result.status}>
            <td>{r.result.status === 'planned' ? t('val.status.planned', { phase: r.phase ?? '' }) : t(`val.status.${r.result.status}`)}</td>
            <td>{r.model}</td><td>{r.title}</td><td dir="ltr">{r.result.measured}</td><td dir="ltr">{r.result.expected}</td><td dir="ltr">{r.tolerance}</td><td>{r.reference}</td>
          </tr>)}</tbody>
        </table></div>
      </>}
    </section>
  );
}

export function SettingsPage() {
  return (
    <section class="panel">
      <h2>{t('set.title')}</h2>
      <label class="field"><span>{t('set.language')}</span>
        <select value={lang.value} onChange={(e) => setLang((e.target as HTMLSelectElement).value)} data-testid="language">
          {Object.entries(LANGUAGES).map(([k, v]) => <option value={k}>{v.name}</option>)}
        </select></label>
      <label class="field"><span>{t('set.units')}</span>
        <select value={units.value} onChange={(e) => setUnits((e.target as HTMLSelectElement).value as 'mm' | 'inch')} data-testid="units">
          <option value="mm">{t('set.units.mm')}</option><option value="inch">{t('set.units.inch')}</option>
        </select></label>
      <label class="field"><span>{t('set.theme')}</span>
        <select value={theme.value} onChange={(e) => setTheme((e.target as HTMLSelectElement).value as 'dark' | 'light')}>
          <option value="dark">{t('set.theme.dark')}</option><option value="light">{t('set.theme.light')}</option>
        </select></label>
      <p>{t('set.offline')}</p>
    </section>
  );
}
