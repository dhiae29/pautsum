import { capHalfWidth, weldOutline, type Field, type Point, type Project } from '@ultrasim/core';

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

/** Shows the weld, its HAZ and some plate beside it, with room for the dimension lines. */
export function fitView({ part, weld }: Project, width: number, height: number, label = LABEL.field): View {
  const half = Math.min(
    part.width / 2,
    1.25 * (capHalfWidth(part.thickness, weld) + weld.haz) + part.thickness / 2,
  );
  const top = weld.capHeight;
  const tall = top + part.thickness + weld.rootHeight;
  const w = Math.max(60, width - 2 * (2 * label + 8));
  const h = Math.max(40, height - ROOM.top - ROOM.bottom);
  const scale = Math.min(w / (2 * half), h / tall);
  return { scale, x: width / 2, y: ROOM.top + (h - tall * scale) / 2 + top * scale };
}

/** Zoom that keeps the point under the cursor in its place. */
export function zoomView(v: View, factor: number, px: number, py: number): View {
  const scale = Math.min(2e6, Math.max(50, v.scale * factor));
  const f = scale / v.scale;
  return { scale, x: px - (px - v.x) * f, y: py - (py - v.y) * f };
}

export const toScreen = (v: View, [x, z]: Point): [number, number] => [v.x + x * v.scale, v.y + z * v.scale];
export const toPart = (v: View, px: number, py: number): Point => [
  (px - v.x) / v.scale,
  (py - v.y) / v.scale,
];

/** What lies under a point: the weld metal, the plate, or nothing. */
export function pick(project: Project, [x, z]: Point): 'weld' | 'part' | null {
  const { part, weld } = project;
  if (z < -weld.capHeight || z > part.thickness + weld.rootHeight || Math.abs(x) > part.width / 2)
    return null;
  if (Math.abs(x) <= halfAt(project, z)) return 'weld';
  return z >= 0 && z <= part.thickness ? 'part' : null;
}

const halfAt = ({ part, weld }: Project, z: number) =>
  capHalfWidth(Math.min(part.thickness, Math.max(weld.rootFace, part.thickness - Math.max(0, z))), weld);

type Line = [x1: number, y1: number, x2: number, y2: number];

export interface Dimension {
  field: Field;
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
  const { part, weld } = project;
  const t = part.thickness;
  const cap = capHalfWidth(t, weld);
  const X = (x: number) => v.x + x * v.scale;
  const Z = (z: number) => v.y + z * v.scale;
  const right = Math.min(X(part.width / 2) + 24, X(cap + weld.haz) + 40);
  const above = Z(-weld.capHeight) - 26;
  const below = Z(t + weld.rootHeight) + 22;
  const gap = weld.rootGap / 2;
  // The bevel angle opens at the top of the root face, between the vertical and the fusion face.
  const r = 0.6 * (t - weld.rootFace) * v.scale;
  const up = -Math.PI / 2;
  const bevel = (weld.bevel * Math.PI) / 180;
  const hazX = X(cap + weld.haz / 2);
  // On a narrow weld the two boxes above it would cover each other.
  const bevelX = Math.min(X(-cap) - 20, hazX - 2 * label - 6);
  const arcX = X(-gap) - r * Math.sin(bevel / 2);
  const arcY = Z(t - weld.rootFace) - r * Math.cos(bevel / 2);
  return [
    {
      field: 'part.thickness',
      at: [right + label + 8, (Z(0) + Z(t)) / 2],
      arrows: [[right, Z(0), right, Z(t)]],
      thin: [
        [X(cap + weld.haz), Z(0), right + 6, Z(0)],
        [X(cap + weld.haz), Z(t), right + 6, Z(t)],
      ],
    },
    {
      field: 'weld.haz',
      at: [hazX, above - 22],
      arrows: weld.haz > 0 ? [[X(cap), above, X(cap + weld.haz), above]] : [],
      thin: [
        [X(cap), Z(0), X(cap), above - 5],
        [X(cap + weld.haz), Z(0), X(cap + weld.haz), above - 5],
      ],
    },
    {
      field: 'weld.bevel',
      at: [bevelX, above - 22],
      arrows: [],
      thin: [
        [X(-gap), Z(t - weld.rootFace), X(-gap), Z(0)],
        [arcX, arcY, bevelX, above - 6],
      ],
      arc: [X(-gap), Z(t - weld.rootFace), r, up - bevel, up],
    },
    {
      field: 'weld.rootGap',
      at: [X(0), below + 24],
      arrows: weld.rootGap > 0 ? [[X(-gap), below, X(gap), below]] : [],
      thin: [
        [X(-gap), Z(t), X(-gap), below + 5],
        [X(gap), Z(t), X(gap), below + 5],
      ],
    },
  ];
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

/** Cross-section of the plate and weld. This is a drawing to scale, not a simulation. */
export function drawSection(
  g: CanvasRenderingContext2D,
  project: Project,
  v: View,
  color: Colors,
  selected: 'part' | 'weld',
) {
  const { part, weld } = project;
  const t = part.thickness;
  const { fusion, haz } = weldOutline(project);
  const S = (p: Point) => toScreen(v, p);
  const mirror = ([x, z]: Point): Point => [-x, z];
  const [left, top] = S([-part.width / 2, 0]);

  g.fillStyle = color('steel');
  g.fillRect(left, top, part.width * v.scale, t * v.scale);

  // Cap and root bead are drawn as smooth arcs; only their height is a parameter.
  const shape = new Path2D();
  const [first, ...face] = fusion as [Point, ...Point[]];
  const last = fusion[fusion.length - 1] as Point;
  shape.moveTo(...S(first));
  shape.quadraticCurveTo(...S([0, -2 * weld.capHeight]), ...S(mirror(first)));
  for (const p of face) shape.lineTo(...S(mirror(p)));
  shape.quadraticCurveTo(...S([0, t + 2 * weld.rootHeight]), ...S(last));
  for (const p of fusion.toReversed().slice(1)) shape.lineTo(...S(p));
  shape.closePath();
  g.fillStyle = color('weld');
  g.fill(shape);

  g.lineWidth = selected === 'part' ? 2 : 1.25;
  g.strokeStyle = color(selected === 'part' ? 'accent' : 'ink');
  for (const z of [0, t]) {
    const inner = halfAt(project, z);
    for (const s of [-1, 1]) {
      path(g, [S([(s * part.width) / 2, z]), S([s * inner, z])]);
      g.stroke();
    }
  }
  for (const s of [-1, 1]) {
    path(g, [S([(s * part.width) / 2, 0]), S([(s * part.width) / 2, t])]);
    g.stroke();
  }

  if (weld.haz > 0) {
    g.lineWidth = 1;
    g.strokeStyle = color('mute');
    g.setLineDash([6, 4]);
    for (const side of [haz, haz.map(mirror)]) {
      path(g, side.map(S));
      g.stroke();
    }
    g.setLineDash([]);
  }

  g.lineWidth = selected === 'weld' ? 2 : 1.25;
  g.strokeStyle = color(selected === 'weld' ? 'accent' : 'ink');
  g.stroke(shape);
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
