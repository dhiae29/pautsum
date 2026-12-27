import { checklistOf, TECHNIQUE, withNote, type Technique } from '@ultrasim/core';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Window, plain } from './Dialogs.tsx';
import { groupAt, useProject } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';
import { valueText } from '../words.ts';

const TECHNIQUES: Technique[] = ['ut', 'pa', 'tofd', 'tfm'];
const input = 'min-h-8 w-full rounded border border-line bg-field px-2 pointer-coarse:min-h-11';

/** The set-up values of one technique, from the project. The clause and the limit are the user's own. */
export function Checklist() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'checklist');
  const [chosen, setChosen] = useState<Technique | null>(null);
  return (
    <Window
      open={open}
      className="top-[4vh] !w-[min(50rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('checklist.title')}</Dialog.Title>}
    >
      <Rows chosen={chosen} setChosen={setChosen} />
    </Window>
  );
}

/** Its own part, so that a closed window has no work while a probe is dragged. */
function Rows({ chosen, setChosen }: { chosen: Technique | null; setChosen: (k: Technique) => void }) {
  const { t } = useTranslation();
  const tr = t as unknown as (key: string) => string;
  const project = useProject((s) => s.project);
  const unit = usePrefs((s) => s.unit);
  const active = groupAt(project);
  const technique = chosen ?? (active ? TECHNIQUE[active.kind] : 'ut');
  const rows = checklistOf(project, technique);
  const missing = rows.filter((r) => r.value === null).length;

  const note = (id: string, change: { clause?: string; limit?: string }) =>
    useProject.getState().change(withNote(useProject.getState().project, technique, id, change));

  return (
    <>
      <p className="mt-2 text-base text-mute">{t('checklist.intro')}</p>
      <div role="group" aria-label={t('checklist.technique')} className="mt-3 flex flex-wrap gap-2">
        {TECHNIQUES.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === technique}
            onClick={() => setChosen(k)}
            className={`${plain} aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink`}
          >
            {t(`checklist.tech.${k}`)}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-base">{t('checklist.none')}</p>
      ) : (
        <>
          {missing > 0 && (
            <p role="status" className="mt-3 text-base font-medium text-serious">
              {t('checklist.missingCount', { count: missing })}
            </p>
          )}
          <div className="mt-3 max-h-[60vh] overflow-auto">
            <table className="w-full text-base">
              <tbody>
                {rows.map((r) => (
                  <tr key={`${technique}-${r.id}`} className="border-t border-line align-top">
                    <th scope="row" className="py-2 pe-3 text-start font-normal">
                      {tr(`checklist.row.${r.id}`)}
                    </th>
                    <td className="py-2 pe-3 text-start font-mono">
                      {r.value === null || r.field === null ? (
                        <span className="text-serious">{t('checklist.missing')}</span>
                      ) : (
                        valueText(t, r.field, r.value, unit)
                      )}
                    </td>
                    <td className="py-2 pe-2">
                      <label className="block text-sm text-mute">
                        {t('checklist.clause')}
                        <input
                          className={input}
                          key={`${technique}-${r.id}-c`}
                          defaultValue={r.note.clause}
                          onBlur={(e) => note(r.id, { clause: e.target.value })}
                        />
                      </label>
                    </td>
                    <td className="py-2">
                      <label className="block text-sm text-mute">
                        {t('checklist.limit')}
                        <input
                          className={input}
                          key={`${technique}-${r.id}-l`}
                          defaultValue={r.note.limit}
                          onBlur={(e) => note(r.id, { limit: e.target.value })}
                        />
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
