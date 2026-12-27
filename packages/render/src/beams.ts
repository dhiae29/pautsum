import { sectionOf, type Point, type Project } from '@ultrasim/core';
import {
  standAt,
  surfaceOf,
  type Beam,
  type Coverage,
  type GroupPlan,
  type Leg,
  type Shape,
} from '@ultrasim/physics';
import { toScreen, type Colors, type View } from './section.ts';

/** More lines than this in one group hide the drawing. The plan itself uses all beams. */
const MOST_LINES = 40;
const LEGS = ['leg1', 'leg2', 'leg3'];
const legColor = (color: Colors, i: number) => color(LEGS[i % LEGS.length] as string);

function strokeLegs(g: CanvasRenderingContext2D, v: View, beams: readonly Beam[], color: Colors) {
  const most = Math.max(0, ...beams.map((b) => b.legs.length));
  for (let l = 0; l < most; l++) {
    g.beginPath();
    for (const { legs } of beams) {
      const leg = legs[l];
      if (!leg) continue;
      g.moveTo(...toScreen(v, leg.a));
      for (const p of [...(leg.via ?? []), leg.b]) g.lineTo(...toScreen(v, p));
    }
    g.strokeStyle = legColor(color, l);
    g.stroke();
  }
}

const closed = (v: View, points: readonly Point[]) => {
  const p = new Path2D();
  points.forEach((at, i) => (i ? p.lineTo(...toScreen(v, at)) : p.moveTo(...toScreen(v, at))));
  p.closePath();
  return p;
};

function drawShape(
  g: CanvasRenderingContext2D,
  v: View,
  shape: Shape,
  plan: GroupPlan,
  beam: Beam | null,
  color: Colors,
  strong: boolean,
) {
  const body = closed(v, shape.body);
  // See-through: at another moment of the scan another probe may stand here.
  const alpha = g.globalAlpha;
  g.globalAlpha = alpha * 0.6;
  g.fillStyle = color('panel');
  g.fill(body);
  g.globalAlpha = alpha;
  g.lineWidth = strong ? 2 : 1.25;
  g.strokeStyle = color(strong ? 'accent' : 'mute');
  g.stroke(body);
  // The elements, the active ones filled.
  const used = beam?.elements;
  const size = Math.max(1.5, Math.min(4, v.scale * 0.00025));
  // One path for each colour: hundreds of single dots are slow while a probe is dragged.
  for (const active of [false, true]) {
    g.fillStyle = color(active ? 'ink' : 'line');
    g.beginPath();
    shape.elements.forEach((at, i) => {
      if ((!used || (i + 1 >= used[0] && i + 1 <= used[1])) !== active) return;
      const [x, y] = toScreen(v, at);
      g.moveTo(x + size, y);
      g.arc(x, y, size, 0, 7);
    });
    g.fill();
  }
  if (!beam || plan.shapes.length !== 1) return;
  g.lineWidth = 1;
  g.strokeStyle = color('mute');
  g.beginPath();
  g.moveTo(...toScreen(v, beam.from));
  g.lineTo(...toScreen(v, beam.entry));
  g.stroke();
}

/** Height of an obstruction on the drawing, pixels. Its real height is not asked for. */
const OBSTRUCTION = 16;
/** What stands in the way of the probes, as hatched blocks on the surface. */
export function drawObstructions(g: CanvasRenderingContext2D, project: Project, v: View, color: Colors) {
  for (const { face, from, to } of project.access.obstructions) {
    const surface = surfaceOf(sectionOf(project), face);
    if (!surface) continue;
    const high = OBSTRUCTION / v.scale;
    const foot = Array.from({ length: 25 }, (_, i) => standAt(surface, from + ((to - from) * i) / 24));
    const top = foot.map(({ p, into }): Point => [p[0] - into[0] * high, p[1] - into[1] * high]);
    const block = closed(v, [...foot.map(({ p }) => p), ...top.reverse()]);
    g.save();
    g.fillStyle = color('field');
    g.fill(block);
    g.strokeStyle = color('gap');
    g.lineWidth = 1.5;
    g.stroke(block);
    g.clip(block);
    g.lineWidth = 1;
    g.beginPath();
    const points = [...foot.map(({ p }) => p), ...top].map((p) => toScreen(v, p));
    const [x1, x2] = [Math.min(...points.map(([x]) => x)), Math.max(...points.map(([x]) => x))];
    const [y1, y2] = [Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([, y]) => y))];
    // Never more lines than a screen has pixels, however far the drawing is zoomed in.
    const gap = Math.max(6, (x2 - x1 + y2 - y1) / 500);
    for (let x = x1 - (y2 - y1); x < x2; x += gap) {
      g.moveTo(x, y2);
      g.lineTo(x + y2 - y1, y1);
    }
    g.stroke();
    g.restore();
  }
}

const resting = new WeakMap<
  HTMLCanvasElement,
  { key: string; plans: GroupPlan[]; image: HTMLCanvasElement }
>();
const COLORS = [...LEGS, 'panel', 'mute', 'ink', 'line', 'accent', 'field'];

/** The groups behind the active one, as one picture: while a probe is dragged the others stay as they are. */
function drawResting(
  g: CanvasRenderingContext2D,
  plans: GroupPlan[],
  v: View,
  color: Colors,
  chosen: number,
) {
  const { width, height } = g.canvas;
  const at = g.getTransform();
  const key = [width, height, at.toString(), v.scale, v.x, v.y, chosen, ...COLORS.map(color)].join();
  let kept = resting.get(g.canvas);
  if (kept?.key !== key || kept.plans.length !== plans.length || plans.some((p, i) => p !== kept?.plans[i])) {
    const image = kept?.image ?? document.createElement('canvas');
    // Setting the size also wipes the picture.
    [image.width, image.height] = [width, height];
    const into = image.getContext('2d') as CanvasRenderingContext2D;
    into.setTransform(at);
    for (const plan of plans) drawGroup(into, plan, v, color, false, chosen);
    kept = { key, plans, image };
    resting.set(g.canvas, kept);
  }
  g.save();
  g.resetTransform();
  g.drawImage(kept.image, 0, 0);
  g.restore();
}

/** Middle lines of the beams. Model level 1: rays. The width of a beam is not drawn. */
export function drawBeams(
  g: CanvasRenderingContext2D,
  plans: readonly GroupPlan[],
  v: View,
  color: Colors,
  active: number,
  chosen: number,
) {
  const others = plans.filter((_, i) => i !== active);
  if (others.length) drawResting(g, others, v, color, chosen);
  const plan = plans[active];
  if (plan) drawGroup(g, plan, v, color, true, chosen);
}

function drawGroup(
  g: CanvasRenderingContext2D,
  plan: GroupPlan,
  v: View,
  color: Colors,
  strong: boolean,
  chosen: number,
) {
  const every = Math.ceil(plan.beams.length / MOST_LINES);
  const beams = plan.beams.filter((_, k) => k % every === 0 || k === plan.beams.length - 1);
  const beam = plan.beams[Math.min(chosen, plan.beams.length - 1)] ?? null;
  g.save();
  // The chosen beam stands out, the others stay behind it.
  g.globalAlpha = strong && !beam ? 0.6 : 0.28;
  g.lineWidth = 1;
  strokeLegs(g, v, beams, color);
  g.globalAlpha = strong ? 0.6 : 0.28;
  if (plan.cone) drawCone(g, v, plan, color);
  g.globalAlpha = 1;
  if (strong && beam) {
    g.lineWidth = 2.5;
    strokeLegs(g, v, plan.shapes.length > 1 ? plan.beams : [beam], color);
    beam.legs.forEach((leg, l) => number(g, v, leg, l, color));
  }
  g.globalAlpha = strong ? 1 : 0.75;
  for (const shape of plan.shapes) drawShape(g, v, shape, plan, beam, color, strong);
  for (const { zone } of plan.beams)
    if (zone) {
      // One mark for each zone, on the fusion face.
      g.fillStyle = color('accent');
      g.beginPath();
      g.arc(...toScreen(v, zone.at), zone === beam?.zone ? 5 : 2.5, 0, 7);
      g.fill();
    }
  if (plan.zone) {
    const [x, y] = toScreen(v, plan.zone);
    g.strokeStyle = color('accent');
    g.lineWidth = 2;
    g.strokeRect(x - 6, y - 6, 12, 12);
  }
  g.restore();
}

/** The number of the leg on its line, so that colour is never the only sign. */
function number(g: CanvasRenderingContext2D, v: View, leg: Leg, l: number, color: Colors) {
  const [ax, ay] = toScreen(v, leg.a);
  const [bx, by] = toScreen(v, leg.b);
  if (Math.hypot(bx - ax, by - ay) < 40) return;
  const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
  g.fillStyle = color('field');
  g.beginPath();
  g.arc(x, y, 9, 0, 7);
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = legColor(color, l);
  g.stroke();
  g.fillStyle = color('ink');
  g.font = '600 11px "Inter Variable", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(l + 1), x, y + 0.5);
}

/** Edges of both beams of a pair, as long as the middle line. */
function drawCone(g: CanvasRenderingContext2D, v: View, { beams, cone, shapes }: GroupPlan, color: Colors) {
  if (!cone) return;
  g.setLineDash([5, 4]);
  g.strokeStyle = color('leg1');
  g.beginPath();
  beams.forEach((beam, i) => {
    const leg = beam.legs[0];
    if (!leg) return;
    const way = shapes[i]?.way ?? (i ? -1 : 1);
    const [dx, dz] = [leg.b[0] - leg.a[0], leg.b[1] - leg.a[1]];
    const deep = Math.hypot(dx, dz) * Math.cos((beam.angle * Math.PI) / 180);
    for (const edge of [cone.low, cone.high]) {
      // Turns the middle line. A steep edge is cut where it is as long as twice the middle line.
      const t = ((edge - beam.angle) * Math.PI) / 180;
      const turn = dz >= 0 ? -way * t : way * t;
      const l = Math.min(2 * Math.hypot(dx, dz), deep / Math.max(0.01, Math.cos((edge * Math.PI) / 180)));
      const k = l / Math.hypot(dx, dz);
      const to: Point = [
        leg.a[0] + k * (dx * Math.cos(turn) - dz * Math.sin(turn)),
        leg.a[1] + k * (dx * Math.sin(turn) + dz * Math.cos(turn)),
      ];
      g.moveTo(...toScreen(v, leg.a));
      g.lineTo(...toScreen(v, to));
    }
  });
  g.stroke();
  g.setLineDash([]);
}

const pictures = new WeakMap<Coverage, { key: string; image: HTMLCanvasElement }>();

/** Colour as numbers, through the canvas itself: the theme may write it in any way. */
function rgb(g: CanvasRenderingContext2D, color: string): [number, number, number] {
  g.fillStyle = '#000';
  g.fillStyle = color;
  const hex = g.fillStyle;
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

/** What the beams sweep, in a light tint. What they miss, in stripes. */
export function drawCoverage(g: CanvasRenderingContext2D, coverage: Coverage, v: View, color: Colors) {
  const { grid, seen } = coverage;
  const key = color('ok') + color('gap');
  let picture = pictures.get(coverage);
  if (picture?.key !== key) {
    const image = document.createElement('canvas');
    [image.width, image.height] = [grid.nx, grid.nz];
    const into = image.getContext('2d') as CanvasRenderingContext2D;
    const data = into.createImageData(grid.nx, grid.nz);
    const [ok, gap] = [rgb(into, color('ok')), rgb(into, color('gap'))];
    // Stripes about 1.5 mm apart.
    const stripe = Math.max(3, Math.round(0.0015 / grid.step));
    // A colour as one number, in the byte order of the picture.
    const one = (c: number[], alpha: number) =>
      new Uint32Array(new Uint8Array([...c, alpha]).buffer)[0] as number;
    const [seenColor, stripeColor, betweenColor] = [one(ok, 46), one(gap, 225), one(gap, 70)];
    const cells = new Uint32Array(data.data.buffer);
    grid.kind.forEach((kind, i) => {
      if (!kind) return;
      const striped = ((i % grid.nx) + Math.floor(i / grid.nx)) % stripe < stripe / 2;
      cells[i] = seen[i] ? seenColor : striped ? stripeColor : betweenColor;
    });
    into.putImageData(data, 0, 0);
    picture = { key, image };
    pictures.set(coverage, picture);
  }
  g.save();
  g.imageSmoothingEnabled = false;
  const [x, y] = toScreen(v, [grid.x0, grid.z0]);
  g.drawImage(picture.image, x, y, grid.nx * grid.step * v.scale, grid.nz * grid.step * v.scale);
  g.restore();
}

/** The probe under a point, when there is one. The active group comes first. */
export function pickShape(
  plans: readonly GroupPlan[],
  [x, z]: Point,
  active: number,
  room: number,
): { group: number; shape: number } | null {
  const order = plans.map((_, i) => i).sort((a, b) => Number(b === active) - Number(a === active));
  for (const group of order) {
    const shape = (plans[group] as GroupPlan).shapes.findIndex(({ body }) => {
      const xs = body.map((p) => p[0]);
      const zs = body.map((p) => p[1]);
      return (
        x >= Math.min(...xs) - room &&
        x <= Math.max(...xs) + room &&
        z >= Math.min(...zs) - room &&
        z <= Math.max(...zs) + room
      );
    });
    if (shape >= 0) return { group, shape };
  }
  return null;
}
