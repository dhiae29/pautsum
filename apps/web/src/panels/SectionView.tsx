import { FLAW_FIELDS, isPair, sectionOf, type Field, type Flaw, type Group } from '@ultrasim/core';
import { nearestTo, readBeam, surfaceOf, type Surface } from '@ultrasim/physics';
import {
  dimensions,
  drawBeams,
  drawCoverage,
  drawDimensions,
  drawField,
  drawFlaws,
  drawObstructions,
  drawSection,
  fitView,
  LABEL,
  metalPath,
  pick,
  pickFlaw,
  toScreen,
  pickShape,
  toPart,
  zoomView,
  type View,
} from '@ultrasim/render';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { noneCounted } from '../notes.ts';
import { NumberField } from '../NumberField.tsx';
import { drawnOf, useCoverage } from '../workers/plan.ts';
import {
  drawEchoes,
  echoesAt,
  placeNow,
  shownOf,
  useField,
  useSignals,
  wantSignals,
} from '../workers/signals.ts';
import { activeIndex, flawIndex, getField, useProject, withFlaw, withGroup } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';
import { colorsOf, steadyText, valueText } from '../words.ts';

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

/** Steps of a dragged probe: 0.1 mm. */
const snap = (v: number) => Math.round(v * 1e4) / 1e4;

/** A flaw that is being dragged: what it was when the drag began, and where it was taken. */
interface HeldFlaw {
  flaw: Flaw;
  at: readonly [number, number];
}
/** A flaw follows the pointer as far as its kind is free to: lack of fusion stays on its face. */
function moveFlaw({ flaw, at }: HeldFlaw, [x, z]: readonly [number, number]) {
  const { project, change } = useProject.getState();
  const free = FLAW_FIELDS[flaw.kind];
  change(
    withFlaw(project, (f) => ({
      ...f,
      x: free.includes('flaw.x') ? snap(flaw.x + x - at[0]) : f.x,
      z: free.includes('flaw.z') ? snap(flaw.z + z - at[1]) : f.z,
    })),
  );
}

/** A probe that is being dragged: what it was when the drag began. */
interface Held {
  surface: Surface;
  start: number;
  shape: number;
  group: Group;
}
/** One probe follows the pointer. Two probes keep their middle, and the distance between them changes. */
function follow({ start, shape, group }: Held, s: number) {
  const by = s - start;
  const { project, change } = useProject.getState();
  change(
    withGroup(project, (g) =>
      isPair(g.kind)
        ? { ...g, pcs: snap(group.pcs + (shape ? 2 : -2) * by) }
        : { ...g, offset: snap(group.offset + (g.side === 'before' ? -by : by)) },
    ),
  );
}

/** Cross-section, to scale, with the beams on it. Its dimension numbers are fields. */
export function SectionView({ readOnly = false, fixed = false }: { readOnly?: boolean; fixed?: boolean }) {
  const { t, i18n } = useTranslation();
  const project = useProject((s) => s.project);
  const { unit, theme, palette } = usePrefs();
  const selected = useUi((s) => s.selected);
  const { fit, show, beam, place: along } = useUi();
  const active = useProject(activeIndex);
  const flaw = useProject(flawIndex);
  const coverage = useCoverage((s) => s.coverage);
  const sound = useField();
  const signals = useSignals();
  useEffect(() => (show.echoes ? wantSignals() : undefined), [show.echoes]);
  /** The section of the active group: across the weld, or along it. */
  const { seen, along: turned, plans: lying } = useMemo(() => drawnOf(project, active), [project, active]);
  const plans = show.beams ? lying : [];
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  // null = fitted to the panel, and stays fitted when the panel or the part changes.
  const [own, setOwn] = useState<View | null>(null);
  const [fitSeen, setFitSeen] = useState(fit);
  const drag = useRef<{
    x: number;
    y: number;
    view: View;
    moved: boolean;
    held: Held | HeldFlaw | null;
  } | null>(null);

  if (fitSeen !== fit) {
    setFitSeen(fit);
    setOwn(null);
  }
  const label = readOnly ? LABEL.text : LABEL.field;
  const view = own ?? fitView(seen, size.w, size.h, label, lying);
  // Along the weld only the wall is a size of the part.
  const drawn = dimensions(seen, view, label).filter((d) => !turned || d.field === 'part.thickness');

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const o = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight, dpr: devicePixelRatio }),
    );
    o.observe(el);
    return () => o.disconnect();
  }, []);

  // In the same frame as the numbers on it, so that nothing trails behind a dragged probe.
  useLayoutEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !size.w) return;
    const [w, h] = [Math.round(size.w * size.dpr), Math.round(size.h * size.dpr)];
    // Setting the size makes a new picture, also when it is the same size.
    if (g.canvas.width !== w) g.canvas.width = w;
    if (g.canvas.height !== h) g.canvas.height = h;
    g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    g.clearRect(0, 0, size.w, size.h);
    const color = colorsOf(document.documentElement);
    drawSection(g, seen, view, color, selected);
    if (coverage && show.coverage && !turned && !noneCounted(project.groups))
      drawCoverage(g, coverage, view, color);
    // An old picture would lie beside the new beams, so only what belongs to this project is drawn.
    const shown = show.echoes && signals.of === project ? shownOf(signals, active) : null;
    if (shown) {
      g.save();
      g.clip(metalPath(seen, view), 'evenodd');
      drawEchoes(g, echoesAt([shown], placeNow(shown, along)), view);
      g.restore();
    }
    const { field } = sound;
    if (show.field && sound.of === project && sound.index === active && field && typeof field !== 'string')
      drawField(g, field, view, color, metalPath(seen, view));
    if (show.beams) drawBeams(g, lying, view, color, active, beam);
    // The frame of each TFM group: where its picture is worked out.
    project.groups.forEach((t, i) => {
      if (t.kind !== 'tfm' || !show.beams || turned) return;
      const [x1, y1] = toScreen(view, [t.frameLeft, t.frameTop]);
      const [x2, y2] = toScreen(view, [t.frameRight, t.frameBottom]);
      g.save();
      g.strokeStyle = color('accent');
      g.globalAlpha = i === active ? 1 : 0.5;
      g.lineWidth = 1.5;
      g.setLineDash([6, 4]);
      g.strokeRect(x1, y1, x2 - x1, y2 - y1);
      g.restore();
    });
    drawObstructions(g, seen, view, color);
    // Along the weld the list is another one: a flaw can be left out there.
    drawFlaws(g, seen, view, color, selected === 'flaws' && !turned ? flaw : -1, !!shown);
    drawDimensions(
      g,
      dimensions(seen, view, label).filter((d) => !turned || d.field === 'part.thickness'),
      color,
    );
    // `theme` is read through the CSS variables.
  }, [
    project,
    seen,
    turned,
    lying,
    view,
    label,
    size,
    selected,
    theme,
    coverage,
    show,
    active,
    beam,
    flaw,
    sound,
    signals,
    along,
    palette,
  ]);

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

  /** The place under the pointer, and the beam of the active group that passes there. */
  const readAt = (at: readonly [number, number]): string => {
    const n = (v: number) => steadyText(v, 'length', unit, 1, i18n.language);
    const here = t('section.cursor', { x: n(at[0]), z: n(at[1]), unit: unit.length });
    const [plan, group] = [plans[active], project.groups[active]];
    const found = plan && group && readBeam(plan, project.material, at, 8 / view.scale, beam);
    if (!found) return here;
    const angle = valueText(t, 'group.angle', plan.beams[found.beam]?.angle ?? null, unit);
    const parts = [
      here,
      t('section.beam', { angle, leg: found.leg + 1 }),
      t('section.path', { path: n(found.path), unit: unit.length }),
    ];
    // Two probes: the echo comes back on another beam, so twice the time would be wrong.
    if (found.time !== null && plan.shapes.length === 1 && !isPair(group.kind))
      parts.push(
        t('section.time', {
          time: steadyText(2 * found.time, 'time', unit, 2, i18n.language),
          unit: unit.time,
        }),
      );
    return parts.join(' · ');
  };
  const zoom = (f: number) => setOwn(zoomView(view, f, size.w / 2, size.h / 2));
  const place = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const holdFlaw = (at: readonly [number, number]): HeldFlaw | null => {
    if (turned) return null;
    const i = pickFlaw(seen, at, 6 / view.scale);
    if (i === null) return null;
    useProject.setState({ flaw: i });
    return { flaw: project.flaws[i] as Flaw, at };
  };
  /** The probe under the pointer. Its group becomes the one on the screen. */
  const hold = (at: readonly [number, number]): Held | null => {
    const found = pickShape(plans, at, active, 4 / view.scale);
    const group = found && project.groups[found.group];
    const surface = group && surfaceOf(sectionOf(seen), group.face);
    if (!found || !group || !surface) return null;
    if (found.group !== active) {
      useProject.setState({ active: found.group });
      useUi.setState({ beam: 0 });
    }
    return group.kind === 'tandem'
      ? null
      : { surface, start: nearestTo(surface, at), shape: found.shape, group };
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
            const at = toPart(view, ...place(e));
            const held = fixed ? null : (hold(at) ?? holdFlaw(at));
            if (held) useProject.getState().beginDrag();
            drag.current = { x: e.clientX, y: e.clientY, view, moved: false, held };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d) {
              const dx = e.clientX - d.x;
              const dy = e.clientY - d.y;
              if (d.moved || Math.hypot(dx, dy) > 4) {
                d.moved = true;
                // The drawing stands still while a probe moves over it.
                if (!d.held) setOwn({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
                else {
                  if (!own) setOwn(d.view);
                  const at = toPart(view, ...place(e));
                  if ('flaw' in d.held) moveFlaw(d.held, at);
                  else follow(d.held, nearestTo(d.held.surface, at));
                }
              }
            }
            if (readout.current) readout.current.textContent = readAt(toPart(view, ...place(e)));
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            if (d?.held) {
              useProject.getState().endDrag();
              if (!d.moved) useUi.setState({ selected: 'flaw' in d.held ? 'flaws' : 'group' });
              return;
            }
            const hit = d && !d.moved && !turned && pick(project, toPart(view, ...place(e)));
            if (hit) useUi.setState({ selected: hit });
          }}
          onPointerCancel={() => {
            if (drag.current?.held) useProject.getState().endDrag();
            drag.current = null;
          }}
        />
        <div aria-hidden className="pointer-events-none absolute top-2 left-2 text-xs text-mute">
          <div>{t(turned ? 'axis.scan' : 'axis.index')} →</div>
          <div>{t('axis.depth')} ↓</div>
        </div>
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
