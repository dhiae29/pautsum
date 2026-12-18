import type { DockviewApi } from 'dockview-react';
import i18n, { direction } from './i18n/index.ts';
import { useUi } from './ui.ts';

const rtl = direction === 'rtl';

type Id = 'project' | 'section' | 'space' | 'properties' | 'checks' | 'signals' | 'wave';

// The starting arrangement of the panels. Kept apart from Dock.tsx, so that the commands do not load the dock.
export function defaultLayout(api: DockviewApi) {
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
  add('space', 'section', 'within');
  add('project', 'section', rtl ? 'right' : 'left');
  add('properties', 'section', rtl ? 'left' : 'right');
  add('checks', 'properties', 'below', { initialHeight: 220 });
  add('signals', 'section', 'below', { initialHeight: 370 });
  add('wave', 'signals', 'within');
  api.getPanel('signals')?.api.setActive();
  // Each new panel takes room from the others, so the widths are set when all are there. The one on the far right
  // goes last: a panel takes its room from the neighbour on its right, if it has one.
  const widths: [Id, number][] = [
    ['project', 230],
    ['properties', 300],
  ];
  for (const [id, width] of rtl ? widths.reverse() : widths) api.getPanel(id)?.api.setSize({ width });
  api.getPanel('section')?.api.setActive();
}

export function resetLayout() {
  const { dock } = useUi.getState();
  if (!dock) return;
  dock.clear();
  defaultLayout(dock);
}
