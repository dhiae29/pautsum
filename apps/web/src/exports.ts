import type { Group, Project } from '@ultrasim/core';
import { delaysOf, type GroupPlan } from '@ultrasim/physics';
import {
  dimensions,
  drawBeams,
  drawCoverage,
  drawDimensions,
  drawFlaws,
  drawSection,
  fitView,
  LABEL,
} from '@ultrasim/render';
import { saveBlob, saveText } from './files.ts';
import i18n from './i18n/index.ts';
import { plansOf, useCoverage } from './plan.ts';
import { activeIndex, getField, useProject } from './store.ts';
import { usePrefs, useUi } from './ui.ts';
import { colorsOf, valueText } from './words.ts';

/** Firing delays of every beam, one row for each element. Times without the cable. */
export function saveLaws(project: Project, group: Group, plan: GroupPlan) {
  const rows = plan.beams.flatMap((beam, i) =>
    (delaysOf(project, group, beam) ?? []).map((delay, k) =>
      [i + 1, beam.angle, (beam.elements?.[0] ?? 1) + k, (delay * 1e9).toFixed(1)].join(','),
    ),
  );
  const text = `beam,angle_deg,element,delay_ns\n${rows.join('\n')}\n`;
  saveText(`${project.name}-${group.name}-focal-laws.csv`, text, 'text/csv');
}

/** The section as on the screen, fitted, in the light colours of a printed page and twice as sharp. */
export function picture(project: Project, width: number, height: number): HTMLCanvasElement {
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
  const plans = show.beams ? plansOf(project) : [];
  const view = fitView(project, width, height, LABEL.field, plans);
  drawSection(g, project, view, color, '');
  const { coverage, of } = useCoverage.getState();
  if (coverage && of === project && show.coverage) drawCoverage(g, coverage, view, color);
  drawBeams(g, plans, view, color, activeIndex(useProject.getState()), beam);
  drawFlaws(g, project, view, color, -1);
  const list = dimensions(project, view);
  drawDimensions(g, list, color);
  const { unit } = usePrefs.getState();
  g.font = '12px "Inter Variable", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const { field, at } of list) {
    const name = i18n.t(`short.${field}` as 'short.weld.haz', { defaultValue: i18n.t(`field.${field}`) });
    const text = `${name} ${valueText(i18n.t, field, getField(project, field), unit)}`;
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
