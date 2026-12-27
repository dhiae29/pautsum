import { depthApart, heightApart, MOST_INDICATIONS, type Drop, type Indication } from '@ultrasim/core';
import { indicationsOf } from '@ultrasim/physics';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { button } from '../form.tsx';
import type { Shown } from '../workers/signals.ts';
import { useProject } from '../store.ts';
import { say, usePrefs, useUi } from '../ui.ts';
import { factText, numberText, readNumber } from '../words.ts';

const cell = 'px-2 py-1 text-end whitespace-nowrap';
const COLUMNS = ['height', 'angle', 'across', 'depth', 'middle', 'long', 'tall', 'ligament', 'hint'] as const;

/** What the drop is measured with. The same choice for the readings and for the list. */
export function DropChoice() {
  const { t } = useTranslation();
  const drop = useUi((s) => s.drop);
  return (
    <span role="group" aria-label={t('indications.drop')} className="flex gap-1">
      {([6, 12] as Drop[]).map((d) => (
        <button
          key={d}
          aria-pressed={d === drop}
          className={`min-h-6 rounded border px-1.5 pointer-coarse:min-h-11 ${d === drop ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:border-accent'}`}
          onClick={() => useUi.setState({ drop: d })}
        >
          {t('indications.dB', { n: d })}
        </button>
      ))}
    </span>
  );
}

const REAL = ['realHeight', 'realDepth', 'apart'] as const;
/** What a real instrument showed for a kept echo, and how far ours is from it. */
function Real({ of, at }: { of: Indication; at: number }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const set = (now: Partial<NonNullable<Indication['real']>>) => {
    const { project, change } = useProject.getState();
    const real = { height: null, z: null, ...of.real, ...now };
    change({ ...project, indications: project.indications.map((k, j) => (j === at ? { ...k, real } : k)) });
  };
  const input = (key: 'height' | 'z', field: string, label: string) => {
    const v = of.real?.[key] ?? null;
    const shown = v === null ? '' : numberText(field, v, unit, i18n.language);
    return (
      <td className="px-1">
        <input
          key={shown}
          aria-label={t('indications.of', { what: label, name: of.name })}
          className="num h-7 w-16 rounded border border-line bg-field px-1 text-end pointer-coarse:h-11"
          inputMode="decimal"
          defaultValue={shown}
          onBlur={(e) => {
            const text = e.target.value.trim();
            const next = text ? readNumber(field, text, unit) : null;
            // Not a number: the old one comes back.
            if (text && (next === null || (key === 'height' && next <= 0))) e.target.value = shown;
            else if (next !== v) set({ [key]: next });
          }}
        />
      </td>
    );
  };
  const [dB, mm] = [heightApart(of), depthApart(of)];
  return (
    <>
      {input('height', 'group.gateALevel', t('indications.realHeight'))}
      {input('z', 'part.thickness', t('indications.realDepth'))}
      <td dir="ltr" className={`num ${cell}`} data-testid="apart">
        {[
          dB !== null && factText(dB, 'level', unit, i18n.language),
          mm !== null && factText(mm, 'length', unit, i18n.language),
        ]
          .filter(Boolean)
          .join(', ') || '–'}
      </td>
    </>
  );
}

/** The echoes of this group that go over gate A, with their sizes, and those the user keeps for the report. */
export function Indications({ shown, stale }: { shown: Shown; stale: boolean }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const drop = useUi((s) => s.drop);
  const kept = useProject((s) => s.project.indications);
  const change = useProject((s) => s.change);
  const { project, group, plan, screen, scans } = shown;
  const found = useMemo(
    () => indicationsOf(project, group, plan, screen, scans, drop),
    [project, group, plan, screen, scans, drop],
  );
  const text = (v: number | null, as: 'length' | 'angle') =>
    v === null ? '–' : factText(v, as, unit, i18n.language);
  const values = (r: Omit<Indication, 'name' | 'group'>) => [
    `${Math.round(r.height)} %`,
    text(r.angle, 'angle'),
    text(r.x, 'length'),
    text(r.z, 'length'),
    text(r.along, 'length'),
    r.length === null ? t('indications.whole') : text(r.length, 'length'),
    r.depths ? text(r.depths[1] - r.depths[0], 'length') : '–',
    text(r.ligament, 'length'),
  ];
  const [name, setName] = useState('');
  const next = () => {
    for (let n = 1; ; n++) if (!kept.some((k) => k.name === `I${n}`)) return `I${n}`;
  };
  const headOf = (more: readonly (typeof REAL)[number][]) => (
    <thead>
      <tr className="text-mute">
        <th scope="col" className="px-2 text-start font-normal">
          {t('indications.name')}
        </th>
        {COLUMNS.map((c) => (
          <th key={c} scope="col" className={`${cell} font-normal ${c === 'hint' ? 'text-start' : ''}`}>
            {t(`indications.${c}`)}
          </th>
        ))}
        {more.map((c) => (
          <th key={c} scope="col" className={`${cell} font-normal`}>
            {t(`indications.${c}`)}
          </th>
        ))}
        <td />
      </tr>
    </thead>
  );
  const head = headOf([]);
  const row = (r: Omit<Indication, 'name' | 'group'>) => (
    <>
      {values(r).map((v, i) => (
        <td key={COLUMNS[i]} dir="ltr" className={`num ${cell}`}>
          {v}
        </td>
      ))}
      <td className="px-2 whitespace-nowrap">{t(`indications.hints.${r.hint}`)}</td>
    </>
  );
  return (
    <div tabIndex={0} className="min-h-0 flex-1 overflow-auto p-2 text-xs -outline-offset-2">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-semibold">{t('indications.found', { count: found.length })}</h3>
        <DropChoice />
        <label className="flex items-center gap-2">
          <span className="text-mute">{t('indications.keepAs')}</span>
          <input
            className="h-7 w-24 rounded border border-line bg-field px-2 pointer-coarse:h-11"
            maxLength={40}
            placeholder={next()}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      </div>
      {found.length > 0 && (
        <table className="mt-1">
          <caption className="sr-only">{t('indications.found', { count: found.length })}</caption>
          {head}
          <tbody>
            {found.map((f, i) => {
              const { beam, place, path, ...size } = f;
              return (
                <tr key={`${beam} ${place}`} className="border-t border-line">
                  <th scope="row" className="px-2 text-start font-normal">
                    <button
                      className={button}
                      onClick={() => useUi.setState({ beam, place, marks: [path, path], scan: 'sector' })}
                    >
                      {t('indications.show', { n: i + 1 })}
                    </button>
                  </th>
                  {row(size)}
                  <td className="px-2">
                    <button
                      className={button}
                      disabled={stale || kept.length >= MOST_INDICATIONS}
                      onClick={() => {
                        const { project: now } = useProject.getState();
                        change({
                          ...now,
                          indications: [
                            ...now.indications,
                            { ...size, name: name.trim() || next(), group: group.name.slice(0, 40) },
                          ],
                        });
                        setName('');
                        say(t('indications.keptOne'));
                      }}
                    >
                      {t('indications.keep')}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="mt-1 text-mute">{t('indications.text')}</p>
      {kept.length > 0 && <p className="mt-1 text-mute">{t('indications.realText')}</p>}
      {kept.length > 0 && (
        <>
          <h3 className="mt-3 font-semibold">{t('indications.kept')}</h3>
          <table>
            <caption className="sr-only">{t('indications.kept')}</caption>
            {headOf(REAL)}
            <tbody>
              {kept.map((k, i) => (
                <tr key={i} className="border-t border-line">
                  <th scope="row" className="px-2 text-start font-normal whitespace-nowrap">
                    {k.name} ({t('indications.by', { group: k.group, drop: k.drop })})
                  </th>
                  {row(k)}
                  <Real of={k} at={i} />
                  <td className="px-2">
                    <button
                      className={button}
                      aria-label={t('indications.removeOne', { name: k.name })}
                      onClick={() => {
                        const { project: now } = useProject.getState();
                        change({ ...now, indications: now.indications.filter((_, j) => j !== i) });
                      }}
                    >
                      {t('indications.remove')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
