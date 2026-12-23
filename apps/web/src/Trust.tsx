import { readingsOf } from '@ultrasim/core';
import { Popover } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { useProject } from './store.ts';
import { usePrefs } from './ui.ts';
import { factText } from './words.ts';

/** How far a number can be trusted: what the model was checked against, what not, and the own readings of the user. */
export function Trust({ of }: { of: 'beams' | 'echoes' | 'tfm' | 'wave' | 'space' }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const kept = useProject((s) => s.project.indications);
  const { height, depth } = readingsOf(kept);
  const level = (v: number) => factText(v, 'level', unit, i18n.language);
  const long = (v: number) => factText(v, 'length', unit, i18n.language);
  const row = 'mt-2 text-xs text-mute';
  return (
    <Popover.Root>
      <Popover.Trigger className="rounded-full border border-line px-2 text-xs text-mute hover:border-accent hover:text-ink pointer-coarse:min-h-11">
        {t('trust.badge', { grade: t(`trust.${of}.grade`) })}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          collisionPadding={8}
          aria-label={t('trust.title')}
          className="z-[1000] w-80 max-w-[calc(100vw-1rem)] rounded border border-line bg-panel p-3 text-sm shadow-[0_8px_24px_rgb(0_0_0/0.35)]"
        >
          <p className="font-semibold">{t('trust.title')}</p>
          <p className={row}>{t('trust.checked')}</p>
          <p>{t(`trust.${of}.checked`)}</p>
          <p className={row}>{t('trust.open')}</p>
          <p>{t(`trust.${of}.open`)}</p>
          {of !== 'wave' && of !== 'space' && (
            <>
              <p className={row}>{t('trust.own')}</p>
              {height || depth ? (
                <ul data-testid="own-readings">
                  {height && (
                    <li>
                      {t('trust.height', {
                        count: height.n,
                        mean: level(height.mean),
                        most: level(height.most),
                      })}
                    </li>
                  )}
                  {depth && (
                    <li>
                      {t('trust.depth', { count: depth.n, mean: long(depth.mean), most: long(depth.most) })}
                    </li>
                  )}
                </ul>
              ) : (
                <p>{t('trust.noOwn')}</p>
              )}
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
