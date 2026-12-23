import {
  defaultReportTemplate,
  readReportTemplate,
  writeReportTemplate,
  type ReportTemplate,
} from '@ultrasim/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { pickFile, saveText } from './files.ts';
import i18n from './i18n/index.ts';
import { say } from './ui.ts';

interface Templates {
  own: ReportTemplate[];
  /** Place in the list. null: the full report, which cannot be changed. */
  chosen: number | null;
}

/** Report templates of this device. They are not part of a project. */
export const useTemplates = create<Templates>()(
  persist((): Templates => ({ own: [], chosen: null }), {
    name: 'ultrasim-reports',
    merge: (saved) => {
      const s = (saved ?? {}) as Partial<Templates>;
      const own = (Array.isArray(s.own) ? s.own : []).flatMap((x) => {
        const read = readReportTemplate(JSON.stringify(x));
        return read.ok ? [read.template] : [];
      });
      return { own, chosen: typeof s.chosen === 'number' && own[s.chosen] ? s.chosen : null };
    },
  }),
);

export const templateOf = ({ own, chosen }: Templates): ReportTemplate =>
  (chosen === null ? null : own[chosen]) ?? defaultReportTemplate('-');

const add = (template: ReportTemplate) =>
  useTemplates.setState(({ own }) => ({ own: [...own, template], chosen: own.length }));

/** A copy of the template on the screen, to change. */
export const newTemplate = (name: string) => add({ ...templateOf(useTemplates.getState()), name });

export const changeTemplate = (change: Partial<ReportTemplate>) =>
  useTemplates.setState(({ own, chosen }) => ({
    own: own.map((x, i) => (i === chosen ? { ...x, ...change } : x)),
  }));

export const removeTemplate = () =>
  useTemplates.setState(({ own, chosen }) => ({ own: own.filter((_, i) => i !== chosen), chosen: null }));

/** Any picture the browser can read becomes a PNG of 600 x 220 pixels at most. */
export function chooseLogo() {
  pickFile('image/png,image/jpeg,image/webp', async (file) => {
    const image = await createImageBitmap(file).catch(() => null);
    if (!image) return say(i18n.t('report.logoFailed'), true);
    const scale = Math.min(1, 600 / image.width, 220 / image.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const logo = canvas.toDataURL('image/png');
    const read = readReportTemplate(writeReportTemplate({ ...templateOf(useTemplates.getState()), logo }));
    if (read.ok) changeTemplate({ logo });
    else say(i18n.t('report.logoFailed'), true);
  });
}

export function saveTemplate() {
  const template = templateOf(useTemplates.getState());
  saveText(`${template.name}.json`, writeReportTemplate(template), 'application/json');
}

export function openTemplate() {
  pickFile('.json,application/json', async (file) => {
    const read = readReportTemplate(await file.text());
    if (!read.ok) return say(i18n.t(`report.read.${read.reason}`), true);
    add(read.template);
    say(i18n.t('message.opened', { name: read.template.name }));
  });
}
