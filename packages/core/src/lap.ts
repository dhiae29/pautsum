import { arcEdge, hasLength, line, lines, mapEdges, type Edge, type Point } from './geometry.ts';
import { Impossible, type Dimension, type Section } from './section.ts';

interface Fillet {
  weld: Edge[];
  haz: Edge[][];
  hazAreas: Edge[][];
}

/**
 * The fillet in the corner at the origin: its plate lies under z = 0 and runs to the left, the edge of the other plate
 * stands on it at x = 0, with a gap under it. Legs are measured from the corner. Only the two legs are fused.
 */
function fillet(leg: number, gap: number, haz: number): Fillet {
  const toe: Point = [-leg, 0];
  const top: Point = [0, -leg];
  const root: Point = [0, -gap];
  const weld = [
    line(toe, [0, 0], 'fusion'),
    line([0, 0], root, 'face'),
    line(root, top, 'fusion'),
    line(top, toe, 'cap'),
  ].filter(hasLength);
  if (haz === 0) return { weld, haz: [], hazAreas: [] };
  // The same distance from the fused strip everywhere in each plate.
  const under = [
    arcEdge(toe, haz, Math.PI, Math.PI / 2, 'face'),
    ...lines('face', [-leg, haz], [0, haz]),
    arcEdge([0, 0], haz, Math.PI / 2, 0, 'face'),
  ];
  const beside = [arcEdge(top, haz, -Math.PI / 2, 0, 'face'), ...lines('face', [haz, -leg], [haz, -gap])];
  return {
    weld,
    haz: [under, beside],
    hazAreas: [
      [...under, line([haz, 0], [-leg - haz, 0], 'side')],
      [...beside, ...lines('side', [haz, -gap], root, [0, -leg - haz])],
    ],
  };
}

/**
 * Two plates that overlap, with a fillet at one end or at both. x = 0 is the edge of the upper plate, z = 0 the upper
 * surface of the lower one. The plates only touch: where they are not fused both faces are free, so sound is thrown
 * back and reaches the other plate through weld metal only (decision 106).
 */
export function lapSection(part: Record<string, number>, weld: Record<string, number>): Section {
  const p = (key: string) => part[key] as number;
  const w = (key: string) => weld[key] as number;
  const [t, t2, over, half] = [p('thickness'), p('thickness2'), p('overlap'), p('width') / 2];
  const [gap, haz, legL, legR] = [w('rootGap'), w('haz'), w('legLeft'), w('legRight')];
  for (const [leg, room, field] of [
    [legL, gap + t2, 'weld.legLeft'],
    [legR, gap + t, 'weld.legRight'],
  ] as const) {
    if (leg === 0) continue;
    if (leg <= gap) throw new Impossible('legTooSmall', field);
    if (leg > room + 1e-12) throw new Impossible('legTooLarge', field);
  }
  if (legL >= half || over + legR >= half) throw new Impossible('partTooNarrow', 'part.width');

  const top = -gap - t2;
  // How far up the edge of each plate its fillet reaches. Without a fillet the whole edge is free.
  const upL = legL ? -legL : -gap;
  const downR = legR ? legR - gap : 0;
  const lower = [
    line([-half, 0], [-legL, 0], 'scan'),
    line([-legL, 0], [0, 0], 'fusion'),
    line([0, 0], [over, 0], 'face'),
    line([over, 0], [over, downR], 'fusion'),
    line([over, downR], [over, t], 'face'),
    line([over, t], [-half, t], 'back'),
    line([-half, t], [-half, 0], 'side'),
  ].filter(hasLength);
  const upper = [
    line([0, top], [half, top], 'scan'),
    line([half, top], [half, -gap], 'side'),
    line([half, -gap], [over + legR, -gap], 'back'),
    line([over + legR, -gap], [over, -gap], 'fusion'),
    line([over, -gap], [0, -gap], 'face'),
    line([0, -gap], [0, upL], 'fusion'),
    line([0, upL], [0, top], 'face'),
  ].filter(hasLength);

  // The second fillet is the first one turned by half a turn.
  const turn = (e: Edge[]) => mapEdges(e, ([x, z]) => [over - x, -gap - z]);
  const one = legL ? fillet(legL, gap, haz) : null;
  const two = legR ? fillet(legR, gap, haz) : null;
  const all = (get: (f: Fillet) => Edge[][]) => [
    ...(one ? get(one) : []),
    ...(two ? get(two).map(turn) : []),
  ];

  const x1 = Math.max(-half, -legL - haz - t / 2);
  const x2 = Math.min(half, over + legR + haz + t / 2);
  const dims: Dimension[] = [
    { field: 'part.thickness', side: 'left', a: [x1, 0], b: [x1, t] },
    { field: 'part.thickness2', side: 'right', a: [x2, top], b: [x2, -gap] },
    { field: 'part.overlap', side: 'below', a: [0, t], b: [over, t] },
  ];
  if (legL) dims.push({ field: 'weld.legLeft', side: 'above', a: [-legL, 0], b: [0, 0] });
  return {
    solids: [lower, upper],
    welds: all((f) => [f.weld]),
    haz: all((f) => f.haz),
    hazAreas: all((f) => f.hazAreas),
    dims,
    focus: { x1, x2, z1: top, z2: t },
  };
}
