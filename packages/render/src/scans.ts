import { pointsOf, sectionOf, flawShape, type Point, type Project } from '@ultrasim/core';
import type { BeamField } from '@ultrasim/physics';
import { toScreen, type Colors, type View } from './section.ts';

/**
 * Colours of the echo height, from 0 to 100 % of the screen (docs/DESIGN_SYSTEM.md): dark blue, blue, cyan, green,
 * yellow, red. Red starts near 80 %. The same in both themes, as on an instrument.
 */
const STOPS: [share: number, r: number, g: number, b: number][] = [
  [0, 12, 18, 44],
  [0.15, 28, 62, 160],
  [0.32, 24, 160, 200],
  [0.5, 60, 180, 90],
  [0.68, 240, 214, 70],
  [0.8, 226, 92, 40],
  [1, 190, 20, 32],
];
const rainbow = (i: number) => {
  const t = Math.floor(i / 3) / 255;
  const at = Math.max(
    1,
    STOPS.findIndex(([s]) => s >= t),
  );
  const [a, b] = [STOPS[at - 1] as (typeof STOPS)[number], STOPS[at] as (typeof STOPS)[number]];
  const u = (t - a[0]) / (b[0] - a[0]);
  const k = (i % 3) + 1;
  return (a[k] as number) * (1 - u) + (b[k] as number) * u;
};
/**
 * Brightness grows evenly from black to white while the colour turns, so it also reads in grey print and for eyes that
 * do not tell red from green: "cubehelix", Green 2011, Bulletin of the Astronomical Society of India 39, 289.
 */
const even = (i: number) => {
  const t = Math.floor(i / 3) / 255;
  const turn = 2 * Math.PI * (0.5 / 3 + 1 - 1.5 * t);
  const wide = (t * (1 - t)) / 2;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const by = [-0.14861 * c + 1.78277 * s, -0.29227 * c - 0.90649 * s, 1.97294 * c][i % 3] as number;
  return 255 * (t + wide * by);
};
export const PALETTES = ['rainbow', 'even', 'grey'] as const;
export type Palette = (typeof PALETTES)[number];
const tableOf = (at: (i: number) => number) => Uint8ClampedArray.from({ length: 256 * 3 }, (_, i) => at(i));
const TABLES: Record<Palette, Uint8ClampedArray> = {
  rainbow: tableOf(rainbow),
  even: tableOf(even),
  grey: tableOf((i) => Math.floor(i / 3)),
};
let COLORS = TABLES.rainbow;
/** All pictures made from now on. */
export const setPalette = (name: Palette) => void (COLORS = TABLES[name]);
/** For the colour bar. */
export const echoColor = (percent: number) => {
  const i = 3 * Math.round(2.55 * Math.max(0, Math.min(100, percent)));
  return `rgb(${COLORS[i]} ${COLORS[i + 1]} ${COLORS[i + 2]})`;
};

/** Heights in per cent on a grid of pixels. Not a number: nothing was heard there. */
export interface Heights {
  width: number;
  height: number;
  value: Float32Array;
}
const emptyHeights = (width: number, height: number): Heights => ({
  width,
  height,
  value: new Float32Array(width * height).fill(NaN),
});

/**
 * Signals of neighbour beams, laid where their sound went. Between two beams and two samples the height follows a
 * straight line. Where two places fall on one pixel the higher one counts. place: pixel of a sample of a beam, and its
 * leg; null: nowhere.
 */
export function layBeams(
  width: number,
  height: number,
  signals: readonly Float32Array[],
  place: (beam: number, sample: number) => readonly [x: number, y: number, leg: number] | null,
): Heights {
  const out = emptyHeights(width, height);
  const samples = signals[0]?.length ?? 0;
  const spots = signals.map((_, b) => Array.from({ length: samples }, (_, k) => place(b, k)));
  const put = (x: number, y: number, v: number) => {
    const [px, py] = [Math.floor(x), Math.floor(y)];
    if (px < 0 || py < 0 || px >= width || py >= height) return;
    const i = py * width + px;
    const old = out.value[i] as number;
    if (!(old >= v)) out.value[i] = v;
  };
  for (let b = 0; b < Math.max(1, signals.length - 1); b++) {
    const [one, two] = [signals[b] as Float32Array, signals[b + 1] ?? (signals[b] as Float32Array)];
    const [from, to] = [
      spots[b] as (typeof spots)[number],
      spots[b + 1] ?? (spots[b] as (typeof spots)[number]),
    ];
    for (let k = 0; k < samples; k++) {
      const [p, q] = [from[k], to[k]];
      if (!p || !q || p[2] !== q[2]) continue;
      const next = from[k + 1] ?? p;
      const far = to[k + 1] ?? q;
      const n = Math.max(1, Math.ceil(1.3 * Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]))));
      const m = Math.max(
        1,
        Math.ceil(
          1.3 *
            Math.max(Math.hypot(next[0] - p[0], next[1] - p[1]), Math.hypot(far[0] - q[0], far[1] - q[1])),
        ),
      );
      // A jump to another leg is no line.
      const steps = m > 12 ? 1 : m;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const v = (one[k] as number) * (1 - u) + (two[k] as number) * u;
        for (let j = 0; j < steps; j++) {
          const w = j / steps;
          put(
            (p[0] + (next[0] - p[0]) * w) * (1 - u) + (q[0] + (far[0] - q[0]) * w) * u,
            (p[1] + (next[1] - p[1]) * w) * (1 - u) + (q[1] + (far[1] - q[1]) * w) * u,
            v,
          );
        }
      }
    }
  }
  return out;
}

/** A table of heights as a picture: `columns` from left to right, each with `rows` from top to bottom. */
export function layTable(
  width: number,
  height: number,
  columns: number,
  rows: number,
  value: (column: number, row: number) => number,
): Heights {
  const out = emptyHeights(width, height);
  for (let y = 0; y < height; y++) {
    // More rows than pixels: the highest one of them counts, whatever its sign. Fewer: the nearest one.
    const from = Math.min(rows - 1, Math.floor((y * rows) / height));
    const to = Math.max(from + 1, Math.floor(((y + 1) * rows) / height));
    for (let x = 0; x < width; x++) {
      const column = Math.min(columns - 1, Math.floor((x * columns) / width));
      let best = 0;
      for (let r = from; r < to; r++) {
        const v = value(column, r);
        if (Math.abs(v) > Math.abs(best)) best = v;
      }
      out.value[y * width + x] = best;
    }
  }
  return out;
}

/** echo: colours, 0 to 100 %. wave: grey, middle grey is zero. over: colours that let the drawing shine through. */
export function paint({ width, height, value }: Heights, look: 'echo' | 'wave' | 'over'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.max(1, width), Math.max(1, height)];
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const data = g.createImageData(canvas.width, canvas.height);
  // Bytes one by one, without a list for each cell: a film of 180 000 cells is painted 30 times a second.
  const out = data.data;
  for (let i = 0, k = 0; i < value.length; i++, k += 4) {
    const v = value[i] as number;
    if (Number.isNaN(v)) continue;
    if (look === 'wave') {
      out[k] = out[k + 1] = out[k + 2] = 128 + 1.27 * Math.max(-100, Math.min(100, v));
      out[k + 3] = 255;
      continue;
    }
    const at = 3 * Math.round(2.55 * Math.max(0, Math.min(100, v)));
    out[k] = COLORS[at] as number;
    out[k + 1] = COLORS[at + 1] as number;
    out[k + 2] = COLORS[at + 2] as number;
    out[k + 3] = look === 'echo' ? 255 : v < 6 ? 0 : Math.min(235, 90 + 3 * v);
  }
  g.putImageData(data, 0, 0);
  return canvas;
}

/** Outlines of one flaw in the drawing, as points. A single point comes with a radius. */
function flawLines(
  project: Project,
  index: number,
): { lines: Point[][]; dots: [Point, number][]; closed: boolean } {
  const flaw = project.flaws[index];
  const shape = flaw && flawShape(sectionOf(project), flaw);
  if (!shape) return { lines: [], dots: [], closed: false };
  switch (shape.kind) {
    case 'faces':
      return { lines: [shape.points], dots: [], closed: false };
    case 'disc':
      return { lines: [[shape.a, shape.b]], dots: [], closed: false };
    case 'body':
      return { lines: [shape.points], dots: [], closed: true };
    case 'tree':
      return { lines: shape.rows.map((r) => r.points), dots: [], closed: false };
    case 'sheet':
      return { lines: [shape.points], dots: [], closed: true };
    case 'circle':
      return { lines: [], dots: [[shape.at, shape.radius]], closed: true };
    case 'pores':
      return { lines: [], dots: shape.pores.map(({ at }) => [at, shape.radius]), closed: true };
  }
}

/**
 * Flaws to scale, but never thinner than can be seen, with the name beside each one. quiet: a thin line only, where
 * the echoes must stay visible.
 */
export function drawFlaws(
  g: CanvasRenderingContext2D,
  project: Project,
  v: View,
  color: Colors,
  chosen: number,
  quiet = false,
) {
  g.save();
  project.flaws.forEach((flaw, i) => {
    const { lines, dots, closed } = flawLines(project, i);
    const all = [...lines.flat(), ...dots.map(([p]) => p)];
    if (!all.length) return;
    const p = new Path2D();
    for (const line of lines) {
      line.forEach((at, k) => (k ? p.lineTo(...toScreen(v, at)) : p.moveTo(...toScreen(v, at))));
      if (closed) p.closePath();
    }
    for (const [at, radius] of dots) {
      const [x, y] = toScreen(v, at);
      const r = Math.max(1.5, radius * v.scale);
      p.moveTo(x + r, y);
      p.arc(x, y, r, 0, 7);
    }
    if (quiet) {
      g.lineWidth = 1;
      g.strokeStyle = color('ink');
      g.stroke(p);
      return;
    }
    g.lineJoin = g.lineCap = 'round';
    // A rim in the colour of the paper keeps it apart from lines of the same tone.
    g.strokeStyle = color('field');
    g.lineWidth = i === chosen ? 7 : 5;
    g.stroke(p);
    g.strokeStyle = g.fillStyle = color('flaw');
    g.lineWidth = i === chosen ? 3.5 : 2;
    g.stroke(p);
    if (closed) {
      g.globalAlpha = 0.5;
      g.fill(p);
      g.globalAlpha = 1;
    }
    const right = all.reduce((a, b) => (b[0] > a[0] ? b : a));
    const [x, y] = toScreen(v, right);
    g.font = '600 12px "Inter Variable", system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.lineWidth = 4;
    g.strokeStyle = color('field');
    g.strokeText(flaw.name.slice(0, 16), x + 9, y);
    g.fillText(flaw.name.slice(0, 16), x + 9, y);
  });
  g.restore();
}

/** The flaw nearest to a point, when one is near enough. */
export function pickFlaw(project: Project, [x, z]: Point, room: number): number | null {
  let best: { i: number; away: number } | null = null;
  project.flaws.forEach((_, i) => {
    const { lines, dots } = flawLines(project, i);
    for (const line of lines)
      for (let k = 0; k + 1 < line.length; k++) {
        const [a, b] = [line[k] as Point, line[k + 1] as Point];
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        const away = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
        if (away < room && (!best || away < best.away)) best = { i, away };
      }
    for (const [at, r] of dots) {
      const away = Math.max(0, Math.hypot(x - at[0], z - at[1]) - r);
      if (away < room && (!best || away < best.away)) best = { i, away };
    }
  });
  return (best as { i: number } | null)?.i ?? null;
}

/** The sound of one beam: strength as a tint, and the edges where an echo falls to half. Beam field model. */
export function drawField(
  g: CanvasRenderingContext2D,
  field: BeamField,
  v: View,
  color: Colors,
  metal: Path2D,
) {
  const { across, at, height, path, edges, leg } = field;
  g.save();
  g.save();
  g.clip(metal, 'evenodd');
  const p = (i: number) => toScreen(v, [at[2 * i] as number, at[2 * i + 1] as number]);
  g.fillStyle = color('leg1');
  for (let l = 0; l + 1 < path.length; l++) {
    if (leg[l] !== leg[l + 1]) continue;
    for (let k = 0; k + 1 < across; k++) {
      const i = l * across + k;
      const h =
        ((height[i] as number) +
          (height[i + 1] as number) +
          (height[i + across] as number) +
          (height[i + across + 1] as number)) /
        4;
      if (h < 0.1) continue;
      g.globalAlpha = 0.75 * h;
      g.beginPath();
      g.moveTo(...p(i));
      g.lineTo(...p(i + 1));
      g.lineTo(...p(i + across + 1));
      g.lineTo(...p(i + across));
      g.fill();
    }
  }
  g.restore();
  g.strokeStyle = color('ink');
  g.lineWidth = 1.5;
  for (const side of [0, 1] as const) {
    g.beginPath();
    let last = -1;
    edges.forEach((e, l) => {
      if (!e) return (last = -1);
      const [x, y] = toScreen(v, e[side]);
      if (last === leg[l]) g.lineTo(x, y);
      else g.moveTo(x, y);
      return (last = leg[l] as number);
    });
    g.stroke();
  }
  g.restore();
}

/** The metal of the drawing, to cut other pictures with. */
export function metalPath(project: Project, v: View): Path2D {
  const { solids, welds } = sectionOf(project);
  const p = new Path2D();
  for (const loop of [...solids, ...welds]) {
    pointsOf(loop).forEach((at, i) => (i ? p.lineTo(...toScreen(v, at)) : p.moveTo(...toScreen(v, at))));
    p.closePath();
  }
  return p;
}
