import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Window } from './Dialogs.tsx';
import { directionOf, language, LANGUAGES, loadLanguage, type Language } from '../i18n/index.ts';
import type en from '../i18n/en.json';
import { useUi } from '../ui.ts';

type Term = keyof typeof en.glossary.term;
const ALL = Object.keys(LANGUAGES) as Language[];

/** Each term in every language, with its meaning in the language of the page. */
export function Glossary() {
  const { t, i18n } = useTranslation();
  const open = useUi((s) => s.dialog === 'glossary');
  const [ready, setReady] = useState(false);
  const [search, setSearch] = useState('');
  useEffect(() => {
    if (open) void Promise.allSettled(ALL.map(loadLanguage)).then(() => setReady(true));
  }, [open]);
  const word = (term: Term, l: Language) => i18n.getFixedT(l)(`glossary.term.${term}`);
  const rows = (Object.keys(t('glossary.term', { returnObjects: true })) as Term[])
    .map((term) => ({ term, words: ALL.map((l) => word(term, l)), text: t(`glossary.text.${term}`) }))
    .filter((r) => [...r.words, r.text].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      (a.words[ALL.indexOf(language)] ?? '').localeCompare(b.words[ALL.indexOf(language)] ?? '', language),
    );
  return (
    <Window
      open={open}
      className="top-[6vh] !w-[min(64rem,94vw)]"
      title={<Dialog.Title className="text-lg font-semibold">{t('glossary.title')}</Dialog.Title>}
    >
      <p className="mt-1 text-mute">{t('language.draft')}</p>
      <input
        type="search"
        aria-label={t('glossary.search')}
        placeholder={t('glossary.search')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mt-3 min-h-8 w-full rounded border border-line bg-field px-2 pointer-coarse:min-h-11"
      />
      <div
        className="mt-3 max-h-[62vh] overflow-auto"
        tabIndex={0}
        role="region"
        aria-label={t('glossary.title')}
      >
        {ready && (
          <table className="w-full text-start">
            <thead className="sticky top-0 bg-panel text-mute">
              <tr>
                {ALL.map((l) => (
                  <th key={l} scope="col" lang={l} className="py-1 pe-3 text-start font-normal">
                    {LANGUAGES[l]}
                  </th>
                ))}
                <th scope="col" className="py-1 text-start font-normal">
                  {t('glossary.meaning')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.term} className="border-t border-line align-top">
                  {r.words.map((w, i) => {
                    const l = ALL[i] as Language;
                    return (
                      <td key={l} lang={l} className={`py-1.5 pe-3 ${l === language ? 'font-semibold' : ''}`}>
                        <bdi dir={directionOf(l)}>{w}</bdi>
                      </td>
                    );
                  })}
                  <td className="py-1.5">{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {ready && rows.length === 0 && <p className="p-2 text-mute">{t('glossary.none')}</p>}
      </div>
    </Window>
  );
}
