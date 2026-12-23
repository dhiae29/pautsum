import { formatNumber } from '@ultrasim/core';
import { echoColor } from '@ultrasim/render';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import i18n from './i18n/index.ts';
import { usePrefs } from './ui.ts';
import { colorsOf } from './words.ts';

type Color = (name: string) => string;
/** The inside of a plot, pixels. */
export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Room for the colour bar. */
export const BAR = 58;
const FONT = '12px "JetBrains Mono Variable", ui-monospace, monospace';

export const inside = (w: number, h: number, right: number): Frame => ({
  x: 46,
  y: 22,
  w: Math.max(20, w - 46 - right),
  h: Math.max(20, h - 22 - 36),
});

/** A canvas that fills its box. It is painted again after every change of what is around it. */
export function Plot(props: {
  label: string;
  paint: (g: CanvasRenderingContext2D, w: number, h: number, color: Color) => void;
  /** Pressed, or moved while pressed. first: the press itself. */
  onPoint: (x: number, y: number, w: number, h: number, e: PointerEvent, first: boolean) => void;
  onKeyDown?: (e: KeyboardEvent) => void;
}) {
  const { label, paint, onPoint, onKeyDown } = props;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  const { theme, unit, palette } = usePrefs();
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight, dpr: devicePixelRatio }),
    );
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useLayoutEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !size.w || !size.h) return;
    [g.canvas.width, g.canvas.height] = [Math.round(size.w * size.dpr), Math.round(size.h * size.dpr)];
    g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    g.font = FONT;
    paint(g, size.w, size.h, colorsOf(document.documentElement));
    // `theme` is read through the CSS variables, `unit` by axisText, `palette` by echoColor.
  }, [paint, size, theme, unit, palette]);
  const point = (e: PointerEvent, first: boolean) => {
    const r = e.currentTarget.getBoundingClientRect();
    onPoint(e.clientX - r.left, e.clientY - r.top, size.w, size.h, e, first);
  };
  return (
    <div ref={box} className="relative min-h-0 min-w-0 flex-1">
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        tabIndex={onKeyDown ? 0 : undefined}
        onKeyDown={onKeyDown}
        className="absolute inset-0 size-full cursor-crosshair touch-none -outline-offset-2"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e, true);
        }}
        onPointerMove={(e) => {
          if (e.buttons & 1) point(e, false);
        }}
      />
    </div>
  );
}

/** Round numbers for an axis, about `count` of them. */
export function ticks(from: number, to: number, count: number): number[] {
  const raw = (to - from) / Math.max(1, count);
  const ten = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((k) => k * ten >= raw * 0.999) ?? 10) * ten;
  const first = Math.ceil(from / step - 1e-9);
  return Array.from({ length: Math.max(0, Math.floor(to / step + 1e-9) - first + 1) }, (_, i) =>
    Number(((first + i) * step).toPrecision(10)),
  );
}

/** As in the boxes: with the decimal sign of the user. */
export const axisText = (v: number) => formatNumber(v, 10, i18n.language, usePrefs.getState().unit.decimal);

export interface Axis {
  from: number;
  to: number;
  title: string;
  show?: (v: number) => string;
  /** Where each number stands, for an axis that does not run evenly. */
  at?: [place: number, text: string][];
}
/** Both axes with their numbers and, when asked, a light grid. */
export function drawAxes(
  g: CanvasRenderingContext2D,
  f: Frame,
  color: Color,
  across: Axis,
  down: Axis,
  grid: boolean,
) {
  g.strokeStyle = color('line');
  g.fillStyle = color('mute');
  g.lineWidth = 1;
  g.beginPath();
  g.textAlign = 'center';
  g.textBaseline = 'top';
  const even = () =>
    ticks(across.from, across.to, f.w / 48).map((v): [number, string] => [v, (across.show ?? axisText)(v)]);
  for (const [v, text] of across.at ?? even()) {
    const x = Math.round(f.x + ((v - across.from) / (across.to - across.from)) * f.w) + 0.5;
    g.moveTo(x, grid ? f.y : f.y + f.h);
    g.lineTo(x, f.y + f.h + 4);
    g.fillText(text, x, f.y + f.h + 6);
  }
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  const level = () =>
    ticks(Math.min(down.from, down.to), Math.max(down.from, down.to), f.h / 34).map((v): [number, string] => [
      v,
      (down.show ?? axisText)(v),
    ]);
  for (const [v, text] of down.at ?? level()) {
    const y = Math.round(f.y + ((v - down.from) / (down.to - down.from)) * f.h) + 0.5;
    g.moveTo(f.x - 4, y);
    g.lineTo(grid ? f.x + f.w : f.x, y);
    g.fillText(text, f.x - 7, y);
  }
  g.rect(f.x + 0.5, f.y + 0.5, f.w, f.h);
  g.stroke();
  g.textBaseline = 'bottom';
  g.fillText(across.title, f.x + f.w, f.y + f.h + 35);
  g.textAlign = 'left';
  g.fillText(down.title, 4, f.y - 4);
}

/** The colours and what they mean, in per cent of the screen. */
export function drawBar(
  g: CanvasRenderingContext2D,
  f: Frame,
  w: number,
  color: Color,
  wave: boolean,
  /** Other words than per cent: the share of the bar from below, and the text. */
  texts?: [share: number, text: string][],
) {
  const x = w - BAR + 12;
  for (let i = 0; i < f.h; i++) {
    const share = 1 - i / f.h;
    const grey = Math.round(255 * share);
    g.fillStyle = wave ? `rgb(${grey} ${grey} ${grey})` : echoColor(100 * share);
    g.fillRect(x, f.y + i, 10, 1.5);
  }
  g.fillStyle = color('mute');
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const own =
    texts ??
    (wave ? [100, 0, -100] : [100, 80, 50, 0]).map((p): [number, string] => [
      wave ? (p + 100) / 200 : p / 100,
      String(p),
    ]);
  for (const [share, text] of own) g.fillText(text, x + 13, f.y + (1 - share) * f.h);
}
