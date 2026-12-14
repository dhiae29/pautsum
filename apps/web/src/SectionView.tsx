import { toUnit, type Field } from '@ultrasim/core';
import {
  dimensions,
  drawDimensions,
  drawSection,
  fitView,
  LABEL,
  pick,
  toPart,
  zoomView,
  type View,
} from '@ultrasim/render';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { NumberField } from './NumberField.tsx';
import { getField, useProject } from './store.ts';
import { usePrefs, useUi } from './ui.ts';
import { valueText } from './words.ts';

/** The number on a dimension line where it cannot be typed on: phone and tablet. */
function ValueLabel({ field }: { field: Field }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const value = useProject((s) => getField(s.project, field));
  return (
    <span className="rounded bg-field px-1 whitespace-nowrap text-mute">
      {t(`short.${field}` as 'short.weld.haz', { defaultValue: t(`field.${field}`) })}{' '}
      <span className="num text-ink">{valueText(t, field, value, unit)}</span>
    </span>
  );
}

/** Cross-section, to scale. Its dimension numbers are fields. */
export function SectionView({ readOnly = false }: { readOnly?: boolean }) {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const { unit, theme } = usePrefs();
  const selected = useUi((s) => s.selected);
  const fit = useUi((s) => s.fit);
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  // null = fitted to the panel, and stays fitted when the panel or the part changes.
  const [own, setOwn] = useState<View | null>(null);
  const [fitSeen, setFitSeen] = useState(fit);
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);

  if (fitSeen !== fit) {
    setFitSeen(fit);
    setOwn(null);
  }
  const label = readOnly ? LABEL.text : LABEL.field;
  const view = own ?? fitView(project, size.w, size.h, label);
  const drawn = dimensions(project, view, label);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const o = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight, dpr: devicePixelRatio }),
    );
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !size.w) return;
    g.canvas.width = Math.round(size.w * size.dpr);
    g.canvas.height = Math.round(size.h * size.dpr);
    g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(`--${name}`);
    drawSection(g, project, view, color, selected);
    drawDimensions(g, dimensions(project, view, label), color);
    // `theme` is read through the CSS variables.
  }, [project, view, label, size, selected, theme]);

  // React listens to the wheel passively, and then the page would scroll too.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setOwn(zoomView(view, Math.exp(-e.deltaY / 500), e.offsetX, e.offsetY));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [view]);

  const zoom = (f: number) => setOwn(zoomView(view, f, size.w / 2, size.h / 2));
  const place = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (by) setOwn({ ...view, x: view.x + (by[0] as number), y: view.y + (by[1] as number) });
    else if (e.key === '+' || e.key === '=') zoom(1.25);
    else if (e.key === '-') zoom(0.8);
    else if (e.key === '0') setOwn(null);
    else return;
    e.preventDefault();
  };

  const button =
    'grid size-8 place-items-center rounded border border-line bg-panel hover:border-accent pointer-coarse:size-11';
  return (
    // Drawings do not mirror in right-to-left languages.
    <div dir="ltr" className="flex h-full flex-col bg-field">
      <div ref={holder} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvas}
          role="img"
          tabIndex={0}
          aria-label={t('section.label', {
            part: t(`part.${project.part.kind}`),
            weld: project.weld ? t(`part.${project.weld.kind}`) : t('step.noWeld'),
            values: drawn
              .map(
                (d) => `${t(`field.${d.field}`)} ${valueText(t, d.field, getField(project, d.field), unit)}`,
              )
              .join(', '),
          })}
          className="absolute inset-0 size-full cursor-grab touch-none -outline-offset-2 active:cursor-grabbing"
          onKeyDown={keys}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, view, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d) {
              const dx = e.clientX - d.x;
              const dy = e.clientY - d.y;
              if (d.moved || Math.hypot(dx, dy) > 4) {
                d.moved = true;
                setOwn({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
              }
            }
            const [x, z] = toPart(view, ...place(e));
            const n = (v: number) => toUnit(v, unit).toFixed(unit === 'mm' ? 1 : 3);
            if (readout.current)
              readout.current.textContent = t('section.cursor', { x: n(x), z: n(z), unit });
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            const hit = d && !d.moved && pick(project, toPart(view, ...place(e)));
            if (hit) useUi.setState({ selected: hit });
          }}
          onPointerCancel={() => (drag.current = null)}
        />
        {size.w > 0 &&
          drawn.map((d) => (
            <div
              key={d.field}
              className={`absolute -translate-x-1/2 -translate-y-1/2 ${readOnly ? 'pointer-events-none' : ''}`}
              style={{ left: d.at[0], top: d.at[1] }}
            >
              {readOnly ? (
                <ValueLabel field={d.field} />
              ) : (
                <NumberField field={d.field} look="drawing" up={d.side === 'below'} />
              )}
            </div>
          ))}
      </div>
      <div className="flex items-center gap-2 border-t border-line bg-panel px-2 py-1 text-xs text-mute">
        <span ref={readout} className="num min-w-0 flex-1 truncate">
          {t('section.point')}
        </span>
        <button className={button} aria-label={t('section.zoomOut')} onClick={() => zoom(0.8)}>
          <span aria-hidden>−</span>
        </button>
        <button className={button} aria-label={t('section.zoomIn')} onClick={() => zoom(1.25)}>
          <span aria-hidden>+</span>
        </button>
        <button className={`${button} w-auto px-2 pointer-coarse:w-auto`} onClick={() => setOwn(null)}>
          {t('section.fit')}
        </button>
      </div>
    </div>
  );
}
