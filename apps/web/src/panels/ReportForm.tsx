import { REPORT_FIELDS, REPORT_PICTURES, REPORT_SECTIONS } from '@ultrasim/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDelete } from '../windows/Dialogs.tsx';
import { savePicture, saveWord } from '../exports.ts';
import { button, Choice, TextField } from '../form.tsx';
import { LANGUAGES, reportLanguage, setReportLanguage, type Language } from '../i18n/index.ts';
import { say } from '../ui.ts';
import {
  changeTemplate,
  chooseLogo,
  newTemplate,
  openTemplate,
  removeTemplate,
  saveTemplate,
  templateOf,
  useTemplates,
} from '../reportTemplates.ts';

/** Boxes to turn parts on and off. The parts keep the order of the page. */
function Parts<T extends string>(props: {
  title: string;
  all: readonly T[];
  on: readonly T[];
  text: (part: T) => string;
  onChange: (on: T[]) => void;
}) {
  const { all, on } = props;
  return (
    <fieldset className="mt-3">
      <legend className="text-mute">{props.title}</legend>
      {all.map((part) => (
        <label key={part} className="flex min-h-7 items-center gap-2 pointer-coarse:min-h-11">
          <input
            type="checkbox"
            checked={on.includes(part)}
            onChange={(e) =>
              props.onChange(all.filter((x) => (x === part ? e.target.checked : on.includes(x))))
            }
          />
          {props.text(part)}
        </label>
      ))}
    </fieldset>
  );
}

export function ReportForm() {
  const { t } = useTranslation();
  const templates = useTemplates();
  const { own, chosen } = templates;
  const template = templateOf(templates);
  const [busy, setBusy] = useState(false);
  const [language, setLanguage] = useState(reportLanguage);
  const word = async () => {
    setBusy(true);
    await saveWord(template);
    setBusy(false);
  };
  return (
    <>
      <p className="max-w-prose text-mute">{t('report.text')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button} onClick={() => print()}>
          {t('report.print')}
        </button>
        <button className={button} disabled={busy} onClick={() => void word()}>
          {t('report.word')}
        </button>
        <button className={button} onClick={savePicture}>
          {t('report.picture')}
        </button>
      </div>
      <div className="mt-3">
        <Choice
          id="report-language"
          label={t('language.report')}
          value={language}
          options={Object.entries(LANGUAGES)}
          onChange={(l) =>
            void setReportLanguage(l as Language).then(
              () => setLanguage(l as Language),
              () => say(t('language.failed'), true),
            )
          }
        />
      </div>
      <h3 className="mt-5 font-semibold">{t('report.template')}</h3>
      <Choice
        id="report-template"
        label={t('report.use')}
        value={chosen === null ? '' : String(chosen)}
        options={[['', t('report.full')], ...own.map((x, i): [string, string] => [String(i), x.name])]}
        onChange={(v) => useTemplates.setState({ chosen: v === '' ? null : Number(v) })}
      />
      {chosen === null ? (
        <p className="text-mute">{t('report.fullText')}</p>
      ) : (
        <>
          <TextField
            key={chosen}
            id="report-template-name"
            label={t('report.name')}
            value={template.name}
            most={120}
            onChange={(name) => changeTemplate({ name })}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-mute">{t('report.logo')}</span>
            {template.logo && (
              <img src={template.logo} alt={t('report.logo')} className="max-h-12 max-w-40 bg-white p-1" />
            )}
            <button className={button} onClick={chooseLogo}>
              {t('report.chooseLogo')}
            </button>
            {template.logo && (
              <button className={button} onClick={() => changeTemplate({ logo: null })}>
                {t('report.removeLogo')}
              </button>
            )}
          </div>
          <Parts
            title={t('report.lines')}
            all={REPORT_FIELDS}
            on={template.fields}
            text={(f) => t(`report.${f}`)}
            onChange={(fields) => changeTemplate({ fields })}
          />
          <Parts
            title={t('report.pictures')}
            all={REPORT_PICTURES}
            on={template.pictures}
            text={(p) => t(`panel.${p}`)}
            onChange={(pictures) => changeTemplate({ pictures })}
          />
          <Parts
            title={t('report.sections')}
            all={REPORT_SECTIONS}
            on={template.sections}
            text={(s) => (s === 'groups' || s === 'flaws' || s === 'job' ? t(`step.${s}`) : t(`report.${s}`))}
            onChange={(sections) => changeTemplate({ sections })}
          />
          <p className="mt-2 text-mute">{t('report.always')}</p>
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button} onClick={() => newTemplate(t('report.newName', { n: own.length + 1 }))}>
          {t('report.new')}
        </button>
        <button className={button} onClick={openTemplate}>
          {t('report.open')}
        </button>
        {chosen !== null && (
          <>
            <button className={button} onClick={saveTemplate}>
              {t('report.save')}
            </button>
            <ConfirmDelete
              label={t('projects.deleteLabel', { name: template.name })}
              name={template.name}
              text={t('report.removeText')}
              onDelete={removeTemplate}
            />
          </>
        )}
      </div>
    </>
  );
}
