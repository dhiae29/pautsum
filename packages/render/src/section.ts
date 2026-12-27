import {
  arcOf,
  focusOf,
  metalAt,
  sectionOf,
  type Edge,
  type Field,
  type Point,
  type Project,
} from '@ultrasim/core';
import type { GroupPlan } from '@ultrasim/physics';

/** Where the part sits on the screen: pixels per metre, and the pixel of x = 0, depth = 0. */
export interface View {
  scale: number;
  x: number;
  y: number;
}

/** Reads a colour of the current theme, for example color('steel'). */
export type Colors = (name: string) => string;

const ROOM = { top: 84, bottom: 78 };

/** Half the width of a number box on the drawing, pixels: one to type in, and a plain text. */
export const LABEL = { field: 62, text: 46 };
const LABEL_HEIGHT = 30;
/** From the part to a dimension line beside it. */
const OFF = 26;

/** Edge around a drawing without dimension lines, pixels. */
const BARE = 10;

/**
 * Shows the weld, its HAZ, some metal beside it and the probes, with room for the dimension lines. label null: a small
 * drawing without them.
 */
export function fitView(
  project: Project,
  width: number,
  height: number,
  label: number | null = LABEL.field,
  plans: readonly GroupPlan[] = [],
): View {
  const section = sectionOf(project);
  const box = { ...focusOf(section) };
  for (const [x, z] of plans.flatMap((p) => p.shapes.flatMap((s) => s.body))) {
    box.x1 = Math.min(box.x1, x);
    box.x2 = Math.max(box.x2, x);
    box.z1 = Math.min(box.z1, z);
    box.z2 = Math.max(box.z2, z);
  }
  const room = (side: string) =>
    label === null ? BARE : section.dims.some((d) => d.side === side) ? OFF + 2 * label + 12 : label;
  const { top, bottom } = label === null ? { top: BARE, bottom: BARE } : ROOM;
  const left = room('left');
  const w = Math.max(60, width - left - room('right'));
  const h = Math.max(40, height - top - bottom);
  const scale = Math.min(w / (box.x2 - box.x1), h / (box.z2 - box.z1));
  return {
    scale,
    x: left + w / 2 - ((box.x1 + box.x2) / 2) * scale,
    y: top + (h - (box.z2 - box.z1) * scale) / 2 - box.z1 * scale,
  };
}

/** Zoom that keeps the point under the cursor in its place. */
export function zoomView(v: View, factor: number, px: number, py: number): View {
  const scale = Math.min(2e6, Math.max(5, v.scale * factor));
  const f = scale / v.scale;
  return { scale, x: px - (px - v.x) * f, y: py - (py - v.y) * f };
}

export const toScreen = (v: View, [x, z]: Point): [number, number] => [v.x + x * v.scale, v.y + z * v.scale];
export const toPart = (v: View, px: number, py: number): Point => [
  (px - v.x) / v.scale,
  (py - v.y) / v.scale,
];

/** What lies under a point: the weld metal, the part, or nothing. */
export const pick = (project: Project, p: Point) => metalAt(sectionOf(project), p);

type Line = [x1: number, y1: number, x2: number, y2: number];

export interface Dimension {
  field: Field;
  side: 'above' | 'below' | 'left' | 'right';
  /** Centre of the box with the number, pixels. */
  at: [number, number];
  /** Lines with an arrow at both ends. */
  arrows: Line[];
  /** Thin lines from the part to the dimension. */
  thin: Line[];
  /** Arc of an angle: centre, radius, start and end in radians. */
  arc?: [x: number, y: number, r: number, from: number, to: number];
}

/** Dimension lines. The numbers themselves are fields on top of the drawing, so they can be typed on. */
export function dimensions(project: Project, v: View, label = LABEL.field): Dimension[] {
  const section = sectionOf(project);
  const box = focusOf(section);
  const above = v.y + box.z1 * v.scale - 26;
  const below = v.y + box.z2 * v.scale + 22;
  const list = section.dims.map((d): Dimension => {
    const [ax, ay] = toScreen(v, d.a);
    const [bx, by] = d.b ? toScreen(v, d.b) : [ax, ay];
    const { field, side } = d;
    if (d.angle) {
      const [from, to] = d.angle;
      // The arc stays inside the metal that the angle belongs to.
      const r = Math.min(110, Math.max(26, 0.55 * (ay - v.y - box.z1 * v.scale)));
      const leg = (t: number): Line => [ax, ay, ax + 1.15 * r * Math.cos(t), ay + 1.15 * r * Math.sin(t)];
      const mid = (from + to) / 2;
      const x = ax + r * Math.cos(mid);
      const y = ay + r * Math.sin(mid);
      // The label stands beside its arc, so its line does not run through the one of the next dimension.
      return {
        field,
        side,
        at: [x + Math.sign(Math.cos(mid)) * 30, above - 22],
        arrows: [],
        thin: [leg(from), leg(to), [x, y, x, above - 6]],
        arc: [ax, ay, r, from, to],
      };
    }
    if (side === 'above' || side === 'below') {
      const y = side === 'above' ? above : below;
      const past = side === 'above' ? -5 : 5;
      return {
        field,
        side,
        at: [(ax + bx) / 2, y + (side === 'above' ? -22 : 24)],
        arrows: Math.abs(bx - ax) > 0.5 ? [[ax, y, bx, y]] : [],
        thin: [
          [ax, ay, ax, y + past],
          [bx, by, bx, y + past],
        ],
      };
    }
    const way = side === 'right' ? 1 : -1;
    const x = way * Math.max(way * ax, way * bx) + way * OFF;
    return {
      field,
      side,
      at: [x + way * (label + 8), (ay + by) / 2],
      arrows: Math.abs(by - ay) > 0.5 ? [[x, ay, x, by]] : [],
      thin: [
        [ax, ay, x + 6 * way, ay],
        [bx, by, x + 6 * way, by],
      ],
    };
  });
  for (const side of ['above', 'below'] as const) spread(list, side, 0, 2 * label + 6);
  for (const side of ['left', 'right'] as const) spread(list, side, 1, LABEL_HEIGHT);
  return list;
}

/** Moves the boxes on one side apart, so that none covers another, and keeps their middle where it was. */
function spread(all: Dimension[], side: Dimension['side'], axis: 0 | 1, room: number) {
  const row = all.filter((d) => d.side === side).sort((a, b) => a.at[axis] - b.at[axis]);
  const before = row.reduce((s, d) => s + d.at[axis], 0);
  row.forEach((d, i) => {
    const last = row[i - 1];
    if (last) d.at[axis] = Math.max(d.at[axis], last.at[axis] + room);
  });
  const shift = (before - row.reduce((s, d) => s + d.at[axis], 0)) / (row.length || 1);
  for (const d of row) d.at[axis] += shift;
}

function path(g: CanvasRenderingContext2D, points: (readonly [number, number])[]) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
}

function arrow(g: CanvasRenderingContext2D, [x1, y1, x2, y2]: Line) {
  path(g, [
    [x1, y1],
    [x2, y2],
  ]);
  g.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1);
  const size = Math.min(8, Math.hypot(x2 - x1, y2 - y1) / 3);
  for (const [x, y, s] of [
    [x1, y1, size],
    [x2, y2, -size],
  ] as const) {
    path(g, [
      [x, y],
      [x + s * Math.cos(a + 0.35), y + s * Math.sin(a + 0.35)],
      [x + s * Math.cos(a - 0.35), y + s * Math.sin(a - 0.35)],
    ]);
    g.fill();
  }
}

/** Adds edges to a path, as they are: arcs stay arcs. */
export function trace(to: Path2D, v: View, edges: readonly Edge[]) {
  let last: Point | null = null;
  for (const e of edges) {
    // Ends that were worked out in two ways differ in the last digit. That is no gap.
    if (!last || Math.abs(last[0] - e.a[0]) + Math.abs(last[1] - e.a[1]) > 1e-8)
      to.moveTo(...toScreen(v, e.a));
    if (e.bulge === 0) to.lineTo(...toScreen(v, e.b));
    else {
      const { c, r, start, sweep } = arcOf(e);
      to.arc(...toScreen(v, c), r * v.scale, start, start + sweep, sweep < 0);
    }
    last = e.b;
  }
}

/** Section through the part and the weld. This is a drawing to scale, not a simulation. */
export function drawSection(
  g: CanvasRenderingContext2D,
  project: Project,
  v: View,
  color: Colors,
  selected: string,
) {
  const { solids, welds, haz, butter, repair, bond } = sectionOf(project);
  const shape = (loops: readonly Edge[][]) => {
    const p = new Path2D();
    for (const loop of loops) trace(p, v, loop);
    return p;
  };
  const metal = shape(solids);
  g.fillStyle = color('steel');
  g.fill(metal, 'evenodd');

  if (haz.length) {
    g.save();
    g.clip(metal, 'evenodd');
    g.lineWidth = 1;
    g.strokeStyle = color('mute');
    g.setLineDash([6, 4]);
    g.stroke(shape(haz));
    g.restore();
  }

  g.lineWidth = selected === 'part' ? 2 : 1.25;
  g.strokeStyle = color(selected === 'part' ? 'accent' : 'ink');
  g.stroke(shape(solids.map((s) => s.filter((e) => e.role !== 'fusion'))));

  const weld = shape(welds);
  g.fillStyle = color('weld');
  g.fill(weld);
  g.lineWidth = selected === 'weld' ? 2 : 1.25;
  g.strokeStyle = color(selected === 'weld' ? 'accent' : 'ink');
  if (repair) {
    g.fill(shape([repair]));
    g.stroke(shape([repair.filter((e) => e.role === 'fusion')]));
  }
  g.stroke(weld);
  if (butter) g.stroke(shape(butter));
  if (bond) drawClad(g, v, bond, shape([...solids, ...welds]), color);
}

/** The clad as a shade over all metal beyond the bond line, weld and part alike. */
function drawClad(g: CanvasRenderingContext2D, v: View, bond: readonly Edge[], metal: Path2D, color: Colors) {
  const [line] = bond as [Edge];
  const [x, y] = toScreen(v, line.a);
  const area = new Path2D();
  if (line.bulge === 0) area.rect(x, y, (line.b[0] - line.a[0]) * v.scale, 1e5);
  else {
    const { c, r } = arcOf(line);
    area.arc(...toScreen(v, c), r * v.scale, 0, 2 * Math.PI);
  }
  g.save();
  g.clip(metal);
  g.globalAlpha = 0.25;
  g.fillStyle = color('accent');
  g.fill(area);
  g.globalAlpha = 1;
  g.lineWidth = 1.25;
  g.strokeStyle = color('ink');
  const edge = new Path2D();
  trace(edge, v, bond);
  g.stroke(edge);
  g.restore();
}

export function drawDimensions(g: CanvasRenderingContext2D, list: Dimension[], color: Colors) {
  g.strokeStyle = g.fillStyle = color('dim');
  for (const d of list) {
    g.lineWidth = 1;
    g.globalAlpha = 0.6;
    for (const [x1, y1, x2, y2] of d.thin) {
      path(g, [
        [x1, y1],
        [x2, y2],
      ]);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.lineWidth = 1.25;
    if (d.arc) {
      g.beginPath();
      g.arc(...d.arc);
      g.stroke();
    }
    for (const l of d.arrows) arrow(g, l);
  }
}
