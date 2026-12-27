import { isChoice, missing, type Entry, type Field, type RecordType } from '@ultrasim/core';
import { Dialog } from 'radix-ui';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { plain, Window } from './Dialogs.tsx';
import {
  exportCsv,
  exportJson,
  filtered,
  importLibrary,
  isOwn,
  MAKERS,
  removeOwn,
  useOwn,
  putRecord,
} from '../library.ts';
import { groupAt, useProject, type Value } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';
import { valueText } from '../words.ts';
import { named } from '../i18n/index.ts';

const TYPES: RecordType[] = ['probe', 'wedge', 'material'];
/** The numbers that tell one record from another at a glance. */
const SHOWN: Record<RecordType, string[]> = {
  probe: [
    'probe.kind',
    'probe.frequency',
    'probe.elements',
    'probe.pitch',
    'probe.elevation',
    'probe.diameter',
  ],
  wedge: ['wedge.wave', 'wedge.nominal', 'wedge.angle', 'wedge.velocity', 'wedge.height'],
  material: ['material.cL', 'material.cT', 'material.density'],
};
/** Rows on the screen at once. Nobody reads more, and the search narrows it. */
const MOST = 100;

function Row({ entry }: { entry: Entry }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { type, record } = entry;
  const gaps = missing(entry);
  const values = SHOWN[type]
    .map((f) => [f, (record as unknown as Record<string, Value>)[f.split('.')[1] as string] ?? null] as const)
    .filter(([, v]) => v !== null);
  return (
    <li className="flex items-start gap-3 p-2.5">
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">
          {named(record.name)}
          {record.maker && <span className="ms-2 font-normal text-mute">{record.maker}</span>}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-4 text-mute">
          {values.map(([f, v]) => (
            <span key={f}>
              {!isChoice(f) && `${t(`field.${f as Field}`)} `}
              <bdi className={isChoice(f) ? '' : 'num text-ink'}>{valueText(t, f, v, unit)}</bdi>
            </span>
          ))}
        </p>
        {gaps.length > 0 && (
          <p className="mt-0.5 text-gap">
            {t('library.missing', { names: gaps.map((f) => t(`field.${f}`)).join(', ') })}
          </p>
        )}
        {record.note && <p className="mt-0.5 text-mute">{named(record.note)}</p>}
        {record.source && (
          <a
            className="text-xs text-mute underline hover:text-ink"
            href={record.source}
            target="_blank"
            rel="noreferrer"
          >
            {t('library.source', { date: record.date ?? t('value.unknown') })}
          </a>
        )}
      </div>
      {isOwn(entry) && (
        <button
          className={plain}
          aria-label={t('library.removeName', { name: named(record.name) })}
          onClick={() => void removeOwn(record.id)}
        >
          {t('library.remove')}
        </button>
      )}
      <button
        className={plain}
        aria-label={t('library.useName', { name: named(record.name) })}
        onClick={() => putRecord(entry)}
      >
        {t('library.use')}
      </button>
    </li>
  );
}

function Browser() {
  const { t } = useTranslation();
  const type = useUi((s) => s.library);
  const own = useOwn((s) => s.own);
  const group = useProject((s) => groupAt(s.project, s.active) ?? null);
  const probe = group?.probe ?? null;
  const [text, setText] = useState('');
  const [maker, setMaker] = useState('');
  const [complete, setComplete] = useState(false);
  const [onlyFitting, setOnlyFitting] = useState(true);
  const [forJob, setForJob] = useState(false);
  const canFit = type === 'wedge' && !!probe?.fits;
  const filter = useDeferredValue({
    type,
    text,
    maker,
    complete,
    fitting: canFit && onlyFitting ? probe.fits : null,
    group: forJob ? group : null,
  });
  const found = filtered(own, filter);
  const box = 'h-8 rounded border border-line bg-field px-2 pointer-coarse:h-11';
  const tick = 'flex items-center gap-1.5 pointer-coarse:min-h-11';
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t('library.table')} className="flex gap-1">
          {TYPES.map((x) => (
            <button
              key={x}
              aria-pressed={type === x}
              className={`${plain} aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink`}
              onClick={() => useUi.setState({ library: x })}
            >
              {t(`library.${x}`)}
            </button>
          ))}
        </div>
        <input
          type="search"
          className={`${box} min-w-40 flex-1`}
          aria-label={t('library.find')}
          placeholder={t('library.find')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <select
          className={box}
          aria-label={t('library.maker')}
          value={maker}
          onChange={(e) => setMaker(e.target.value)}
        >
          <option value="">{t('library.allMakers')}</option>
          <option value="own">{t('library.own')}</option>
          {MAKERS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
        <label className={tick}>
          <input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} />
          {t('library.complete')}
        </label>
        {canFit && (
          <label className={tick}>
            <input type="checkbox" checked={onlyFitting} onChange={(e) => setOnlyFitting(e.target.checked)} />
            {t('library.fitting', { name: named(probe.name) })}
          </label>
        )}
        {group && type !== 'material' && (
          <label className={tick}>
            <input type="checkbox" checked={forJob} onChange={(e) => setForJob(e.target.checked)} />
            {t('library.forGroup', { name: group.name, kind: t(`choice.group.kind.${group.kind}`) })}
          </label>
        )}
        <span role="status" className="ms-auto text-mute">
          {t('library.found', { count: found.length })}
        </span>
      </div>
      <ul
        tabIndex={0}
        aria-label={t(`library.${type}`)}
        className="mt-2 h-[48vh] divide-y divide-line overflow-auto rounded border border-line"
      >
        {found.slice(0, MOST).map((e) => (
          <Row key={e.record.id} entry={e} />
        ))}
        {found.length > MOST && (
          <li className="p-3 text-mute">{t('library.more', { count: found.length - MOST })}</li>
        )}
        {found.length === 0 && <li className="p-3 text-mute">{t('library.none')}</li>}
      </ul>
      <p className="mt-2 text-xs text-mute">{t('library.names')}</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button className={`${plain} me-auto`} onClick={importLibrary}>
          {t('library.import')}
        </button>
        <button className={plain} disabled={!found.length} onClick={() => exportCsv(type, found)}>
          {t('library.csv')}
        </button>
        <button className={plain} disabled={!found.length} onClick={() => exportJson(found)}>
          {t('library.json')}
        </button>
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </>
  );
}

export function LibraryWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'library');
  return (
    <Window
      open={open}
      className="top-[6vh] !w-[min(56rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('library.title')}</Dialog.Title>}
    >
      <Browser />
    </Window>
  );
}
