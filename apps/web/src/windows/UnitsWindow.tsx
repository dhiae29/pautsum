import { DECIMALS, MEASURES, SCALES, type Units } from '@ultrasim/core';
import { Dialog } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { Window, plain } from './Dialogs.tsx';
import { PROFILES, setUnits, usePrefs, useUi } from '../ui.ts';

const input = 'min-h-8 rounded border border-line bg-field px-2 pointer-coarse:min-h-11';

/** The units of this person on this device. No project is changed by them. */
export function UnitsWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'units');
  const { unit, profile } = usePrefs();
  // One unit of its own makes the whole list the user's own.
  const own = (change: Partial<Units>) => setUnits('own', { ...unit, ...change });
  return (
    <Window
      open={open}
      className="top-[10vh]"
      title={<Dialog.Title className="text-lg font-semibold">{t('units.title')}</Dialog.Title>}
    >
      <p className="mt-2 text-mute">{t('units.note')}</p>
      <div role="group" aria-label={t('units.profile')} className="mt-3 flex flex-wrap gap-2">
        {PROFILES.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={p === profile}
            onClick={() => setUnits(p)}
            className={`${plain} aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink`}
          >
            {t(`units.${p}`)}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        {MEASURES.map((m) => (
          <label key={m} className="flex items-center justify-between gap-3">
            {t(`units.${m}`)}
            <select
              className={`${input} num`}
              dir="ltr"
              value={unit[m]}
              onChange={(e) => own({ [m]: e.target.value })}
            >
              {Object.keys(SCALES[m]).map((sign) => (
                <option key={sign}>{sign}</option>
              ))}
            </select>
          </label>
        ))}
        <label className="flex items-center justify-between gap-3">
          {t('units.decimal')}
          <select
            className={input}
            value={unit.decimal}
            onChange={(e) => own({ decimal: e.target.value as Units['decimal'] })}
          >
            {DECIMALS.map((d) => (
              <option key={d} value={d}>
                {t(`units.${d}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={unit.fractions}
            disabled={unit.length !== 'in'}
            onChange={(e) => own({ fractions: e.target.checked })}
          />
          {t('units.fractions')}
        </label>
      </div>
    </Window>
  );
}
