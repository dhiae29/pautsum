import { canSkewBeam, type Group, type Project, type ReportTemplate } from '@ultrasim/core';
import { rowDelays, type GroupPlan } from '@ultrasim/physics';
import {
  dimensions,
  drawBeams,
  drawCoverage,
  drawDimensions,
  drawFlaws,
  drawObstructions,
  drawSection,
  fitView,
  LABEL,
} from '@ultrasim/render';
import type { TFunction } from 'i18next';
import { noneCounted } from './notes.ts';
import { saveBlob, saveText } from './files.ts';
import i18n, { directionOf, named, reportLanguage } from './i18n/index.ts';
import { drawnOf, useCoverage } from './workers/plan.ts';
import { activeIndex, getField, useProject } from './store.ts';
import { reportOf } from './reportData.ts';
import { reportDocx } from './reportDocx.ts';
import { say, usePrefs, useUi } from './ui.ts';
import { colorsOf, valueText } from './words.ts';

/** Firing delays of every beam, one row for each element. Times without the cable. */
export function saveLaws(project: Project, group: Group, plan: GroupPlan) {
  // A matrix probe has a delay for each row too.
  const matrix = canSkewBeam(group);
  const rows = plan.beams.flatMap((beam, i) =>
    (rowDelays(project, group, plan, i) ?? []).flatMap((delays, r) =>
      delays.map((delay, k) =>
        [
          i + 1,
          beam.angle,
          ...(matrix ? [group.steer, r + 1] : []),
          (beam.elements?.[0] ?? 1) + k,
          (delay * 1e9).toFixed(1),
        ].join(','),
      ),
    ),
  );
  const text = `beam,angle_deg,${matrix ? 'skew_deg,row,' : ''}element,delay_ns\n${rows.join('\n')}\n`;
  saveText(`${project.name}-${group.name}-focal-laws.csv`, text, 'text/csv');
}

/** The section as on the screen, fitted, in the light colours of a printed page and twice as sharp. */
export function picture(
  project: Project,
  width: number,
  height: number,
  t: TFunction = i18n.t,
  language?: string,
): HTMLCanvasElement {
  const paper = document.createElement('div');
  paper.dataset.paper = '';
  document.body.append(paper);
  const color = colorsOf(paper);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width * 2, height * 2];
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  g.scale(2, 2);
  g.fillStyle = color('field');
  g.fillRect(0, 0, width, height);
  const { show, beam } = useUi.getState();
  const active = activeIndex(useProject.getState());
  const { seen, along, plans: lying } = drawnOf(project, active);
  const plans = show.beams ? lying : [];
  const view = fitView(seen, width, height, LABEL.field, plans);
  drawSection(g, seen, view, color, '');
  const { coverage, of } = useCoverage.getState();
  if (coverage && of === project && show.coverage && !along && !noneCounted(project.groups))
    drawCoverage(g, coverage, view, color);
  drawBeams(g, plans, view, color, active, beam);
  drawObstructions(g, seen, view, color);
  drawFlaws(g, seen, view, color, -1);
  const list = dimensions(seen, view).filter((d) => !along || d.field === 'part.thickness');
  drawDimensions(g, list, color);
  const { unit } = usePrefs.getState();
  g.font = '12px "Inter Variable", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const { field, at } of list) {
    const name = t(`short.${field}` as 'short.weld.haz', { defaultValue: t(`field.${field}`) });
    // The isolate keeps the number and its unit in order beside an Arabic name.
    const text = `${name} \u2066${valueText(t, field, getField(project, field), unit, language)}`;
    const w = g.measureText(text).width + 8;
    g.fillStyle = color('field');
    g.fillRect(at[0] - w / 2, at[1] - 9, w, 18);
    g.fillStyle = color('ink');
    g.fillText(text, ...at);
  }
  paper.remove();
  return canvas;
}

export function savePicture() {
  const { project } = useProject.getState();
  picture(project, 1200, 700).toBlob((b) => b && saveBlob(`${project.name}.png`, b));
}

/** Size of the drawing in a report, printed or in Word. */
export const REPORT_PICTURE = [960, 460] as const;

export async function saveWord(template: ReportTemplate) {
  const { project } = useProject.getState();
  const { coverage, of } = useCoverage.getState();
  try {
    const language = reportLanguage();
    const t = i18n.getFixedT(language);
    const canvas = picture(project, ...REPORT_PICTURE, t, language);
    const png = await new Promise<Blob | null>((done) => canvas.toBlob(done));
    if (!png) throw new Error('picture');
    const report = reportOf(
      project,
      of === project ? coverage : null,
      t,
      usePrefs.getState().unit,
      language,
      (n) => named(n, language),
    );
    const section = new Uint8Array(await png.arrayBuffer());
    saveBlob(
      `${project.name}.docx`,
      await reportDocx(report, template, { section }, t, directionOf(language)),
    );
  } catch {
    // The Word part could not be loaded, or no memory is left for the picture.
    say(i18n.t('report.wordFailed'), true);
  }
}
