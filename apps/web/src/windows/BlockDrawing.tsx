import { blockOutline, notchLine, placeIn, type CalibrationBlock, type Point } from '@ultrasim/core';
import { type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { usePrefs } from '../ui.ts';
import { valueText } from '../words.ts';
import { named } from '../i18n/index.ts';

const [WIDE, LEFT, TOP] = [900, 90, 34];

/** Workshop drawing: the block from the front and from above, to scale. null: a size is missing. */
export function BlockDrawing({ block, ref }: { block: CalibrationBlock; ref?: Ref<SVGSVGElement> }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const outline = blockOutline(block);
  const { length, thickness, width } = block;
  if (!outline || length === null || thickness === null || width === null) return null;
  const size = (v: number) => valueText(t, 'flaw.x', v, unit);

  const [xs, zs] = [outline.map((p) => p[0]), outline.map((p) => p[1])];
  const [x1, x2, z1, z2] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const scale = Math.min((WIDE - LEFT - 40) / (x2 - x1), 420 / (z2 - z1 + width));
  const at = ([x, z]: Point): Point => [LEFT + (x - x1) * scale, TOP + (z - z1) * scale];
  const [right, bottom] = at([x2, z2]);
  const above = bottom + 78;
  const end = above + width * scale;
  const plan = (x: number, y: number): Point => [at([x, 0])[0], above + y * scale];

  const line = (a: Point, b: Point, more: object = {}) => (
    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="currentColor" {...more} />
  );
  const text = (p: Point, words: ReactNode, anchor: 'start' | 'middle' | 'end' = 'middle') => (
    <text x={p[0]} y={p[1]} textAnchor={anchor} fill="currentColor" fontSize="13">
      {words}
    </text>
  );
  /** A size between two points on one line, with a stroke at each end. */
  const measure = (a: Point, b: Point, words: string) => {
    const level = a[1] === b[1];
    const tick = level ? ([0, 5] as const) : ([5, 0] as const);
    const mark = (p: Point) => line([p[0] - tick[0], p[1] - tick[1]], [p[0] + tick[0], p[1] + tick[1]]);
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return (
      <g strokeWidth="1">
        {line(a, b)}
        {mark(a)}
        {mark(b)}
        {level
          ? text([middle[0], middle[1] + 16], words)
          : text([middle[0] - 8, middle[1] + 4], words, 'end')}
      </g>
    );
  };
  const dashed = { strokeDasharray: '6 4', strokeWidth: 1 };
  const curved = block.kind === 'curved';

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${WIDE} ${Math.ceil(end + 30)}`}
      role="img"
      aria-label={t('blocks.drawing', { name: named(block.name) })}
      className="w-full"
      direction="ltr"
      fontFamily="Inter Variable, system-ui, sans-serif"
    >
      {text([LEFT, 16], t('blocks.front'), 'start')}
      <polygon
        points={outline.map((p) => at(p).join()).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      {!curved && measure([LEFT, bottom + 20], [right, bottom + 20], size(length))}
      {!curved && measure([LEFT - 20, TOP], [LEFT - 20, bottom], size(thickness))}
      {curved &&
        text(
          [LEFT, bottom + 28],
          t('blocks.curvedSizes', {
            length: size(length),
            radius: size(block.radius ?? 0),
            wall: size(thickness),
          }),
          'start',
        )}
      {block.kind === 'radius' && block.radius !== null && (
        <EndRadius
          from={at([x2 - block.radius, 0])}
          r={block.radius * scale}
          words={`R ${size(block.radius)}`}
        />
      )}

      {text([LEFT, above - 8], t('blocks.above'), 'start')}
      <rect
        x={LEFT}
        y={above}
        width={right - LEFT}
        height={end - above}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      {measure([LEFT - 20, above], [LEFT - 20, end], size(width))}

      {block.holes.map((h, i) => {
        if (h.depth === null || h.position === null || h.diameter === null) return null;
        const p = placeIn(block, h.position, h.depth);
        const [x, y] = at(p);
        const r = (h.diameter / 2) * scale;
        const side = h.diameter / 2;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={Math.max(r, 1.5)} fill="none" stroke="currentColor" strokeWidth="1.5" />
            {text([x + r + 5, y + 4], `H${i + 1}`, 'start')}
            {line(plan(p[0] - side, 0), plan(p[0] - side, width), dashed)}
            {line(plan(p[0] + side, 0), plan(p[0] + side, width), dashed)}
          </g>
        );
      })}
      {block.notches.map((n, i) => {
        const ends = notchLine(block, n);
        if (!ends) return null;
        const [a, b] = [at(ends[0]), at(ends[1])];
        const half = (n.length ?? 0) / 2;
        return (
          <g key={i} strokeWidth="2.5">
            {line(a, b)}
            {text([b[0] + 7, b[1] + 4], `N${i + 1}`, 'start')}
            {n.length !== null &&
              line(
                plan(ends[0][0], width / 2 - half),
                plan(ends[0][0], width / 2 + half),
                n.face === 'bottom' ? { ...dashed, strokeWidth: 2 } : {},
              )}
          </g>
        );
      })}
      {block.flatHoles.map((h, i) => {
        if (h.depth === null || h.position === null || h.diameter === null) return null;
        const [top, foot] = [placeIn(block, h.position, h.depth), placeIn(block, h.position, thickness)];
        const long = thickness - h.depth;
        // Half the diameter, square to the way of the drill.
        const [u, v] = [
          (((foot[1] - top[1]) / long) * h.diameter) / 2,
          ((-(foot[0] - top[0]) / long) * h.diameter) / 2,
        ];
        const corners: Point[] = [
          [foot[0] - u, foot[1] - v],
          [top[0] - u, top[1] - v],
          [top[0] + u, top[1] + v],
          [foot[0] + u, foot[1] + v],
        ];
        const [x, y] = at(top);
        const [cx, cy] = plan(foot[0], width / 2);
        return (
          <g key={i}>
            <polyline
              points={corners.map((p) => at(p).join()).join(' ')}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            {text([x + (h.diameter / 2) * scale + 5, y + 10], `F${i + 1}`, 'start')}
            <circle
              cx={cx}
              cy={cy}
              r={Math.max((h.diameter / 2) * scale, 1.5)}
              fill="none"
              stroke="currentColor"
              {...dashed}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** The radius of the right end, from its middle on the scan surface. */
function EndRadius({ from: [x, y], r, words }: { from: Point; r: number; words: string }) {
  const [dx, dy] = [Math.cos(0.45) * r, Math.sin(0.45) * r];
  return (
    <g stroke="currentColor" strokeWidth="1">
      <line x1={x} y1={y - 6} x2={x} y2={y + 6} />
      <line x1={x} y1={y} x2={x + dx} y2={y + dy} />
      <text
        x={x + dx / 2 - 6}
        y={y + dy / 2 + 18}
        textAnchor="end"
        fontSize="13"
        fill="currentColor"
        stroke="none"
      >
        {words}
      </text>
    </g>
  );
}
