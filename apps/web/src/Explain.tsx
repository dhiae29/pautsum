import { Popover } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import type { Fact, FactId } from './facts.ts';
import { usePrefs } from './ui.ts';
import { factText } from './words.ts';

/** A small button beside a number: where it comes from, with the numbers of this moment. */
export function Explain({
  id,
  from = [],
}: {
  id: FactId | 'coverage' | 'bevel' | 'hole' | 'halfDrop' | 'tipHeight' | 'dgs';
  from?: Fact['from'];
}) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const name = t(`explain.${id}.name`);
  const row = 'mt-2 text-xs text-mute';
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={t('explain.open', { name })}
        className="grid size-6 shrink-0 place-items-center rounded-full border border-line text-xs text-mute hover:border-accent hover:text-ink pointer-coarse:size-11"
      >
        <span aria-hidden>?</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          collisionPadding={8}
          aria-label={name}
          className="z-[1000] w-80 max-w-[calc(100vw-1rem)] rounded border border-line bg-panel p-3 shadow-[0_8px_24px_rgb(0_0_0/0.35)]"
        >
          <p className="font-semibold">{name}</p>
          <p className="mt-1">{t(`explain.${id}.what`)}</p>
          <p className={row}>{t('explain.formula')}</p>
          <p dir="ltr" className="num">
            {t(`explain.${id}.formula`)}
          </p>
          {from.length > 0 && (
            <>
              <p className={row}>{t('explain.from')}</p>
              <p dir="ltr" className="num">
                {from.map(([sign, v, as]) => `${sign} = ${factText(v, as, unit, i18n.language)}`).join(', ')}
              </p>
            </>
          )}
          <p className={row}>
            {t('explain.source')}: {t(`explain.${id}.source`)}
          </p>
          <p className="text-xs text-mute">
            {t('explain.test')}: {t(`explain.${id}.test`)}
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
