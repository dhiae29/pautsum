import type { DockviewApi } from 'dockview-react';
import i18n, { direction } from './i18n/index.ts';
import { useUi } from './ui.ts';

const rtl = direction === 'rtl';

type Id = 'project' | 'section' | 'space' | 'properties' | 'checks' | 'signals' | 'wave';

/**
 * The ready-made arrangements. TOFD and TFM pictures live in the Signals panel, so what differs is the height of
 * that panel and which tab is on top. TOFD has no layout of its own: Analyse is the one for it (decision 98).
 */
export const LAYOUTS = {
  plan: { signals: 370, bottom: 'signals', top: 'section' },
  analyse: { signals: 520, bottom: 'signals', top: 'section' },
  tfm: { signals: 600, bottom: 'signals', top: 'section' },
  teach: { signals: 440, bottom: 'wave', top: 'section' },
} as const;
export type LayoutName = keyof typeof LAYOUTS;
/** Dock width in pixels from which the 3D view and Full wave get panels of their own. */
const WIDE = 1280;

// The starting arrangement of the panels. Kept apart from Dock.tsx, so that the commands do not load the dock.
export function defaultLayout(api: DockviewApi, name: LayoutName = 'plan') {
  const preset = LAYOUTS[name];
  const add = (
    id: Id,
    beside?: Id,
    side: 'left' | 'right' | 'below' | 'within' = 'right',
    size: { initialHeight?: number } = {},
  ) =>
    api.addPanel({
      id,
      component: id,
      title: i18n.t(`panel.${id}`),
      ...(beside && { position: { referencePanel: beside, direction: side } }),
      ...size,
    });
  add('section');
  add('project', 'section', rtl ? 'right' : 'left');
  add('properties', 'section', rtl ? 'left' : 'right');
  add('checks', 'properties', 'below', { initialHeight: 220 });
  add('signals', 'section', 'below', { initialHeight: preset.signals });
  // On a wide screen 3D and Full wave are open panels beside the signals (DESIGN_SYSTEM, layout). On a narrow one
  // they are tabs in the signals panel, so that the signals keep their width.
  if (api.width >= WIDE) {
    add('space', 'signals', 'right');
    add('wave', 'space', 'below');
  } else {
    add('space', 'signals', 'within');
    add('wave', 'signals', 'within');
  }
  api.getPanel(preset.bottom)?.api.setActive();
  // Each new panel takes room from the others, so the widths are set when all are there. The one on the far right
  // goes last: a panel takes its room from the neighbour on its right, if it has one.
  const widths: [Id, number][] = [
    ['project', 230],
    ['properties', 300],
  ];
  for (const [id, width] of rtl ? widths.reverse() : widths) api.getPanel(id)?.api.setSize({ width });
  api.getPanel(preset.top)?.api.setActive();
}

export function applyLayout(name: LayoutName) {
  const { dock } = useUi.getState();
  if (!dock) return;
  dock.clear();
  defaultLayout(dock, name);
}

export const resetLayout = () => applyLayout('plan');
