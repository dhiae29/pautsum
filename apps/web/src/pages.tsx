import { useEffect, useState } from 'preact/hooks';
import type { Status } from '@ultrasim/core';
import { t, lang, LANGUAGES, setLang } from './i18n/index.ts';
import { units, setUnits, theme, setTheme } from './state.ts';
import { LegacyLink } from './components.tsx';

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
