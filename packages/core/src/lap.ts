import { arcEdge, hasLength, line, lines, mapEdges, type Edge, type Point } from './geometry.ts';
import { Impossible, type Dimension, type Section } from './sectionTypes.ts';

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
export function lapSection(
  part: Record<string, number> & { kind: string },
  weld: Record<string, number>,
): Section {
  const p = (key: string) => part[key] as number;
  const w = (key: string) => weld[key] as number;
  const [t, half] = [p('thickness'), p('width') / 2];
  const socket = part.kind === 'flange-socket';
  // In a socket the pipe ends inside the flange, where nobody can weld.
  const [gap, haz, legL, legR] = [w('rootGap'), w('haz'), w('legLeft'), socket ? 0 : w('legRight')];
  const { over, t2, back, outline } =
    part.kind === 'lap-joint'
      ? {
          over: p('overlap'),
          t2: p('thickness2'),
          back: half,
          outline: [
            line([0, -gap - p('thickness2')], [half, -gap - p('thickness2')], 'scan'),
            line([half, -gap - p('thickness2')], [half, -gap], 'side'),
          ],
        }
      : flange(part, gap, socket);
  for (const [leg, room, field] of [
    [legL, gap + t2, 'weld.legLeft'],
    [legR, gap + t, 'weld.legRight'],
  ] as const) {
    if (leg === 0) continue;
    if (leg <= gap) throw new Impossible('legTooSmall', field);
    if (leg > room + 1e-12) throw new Impossible('legTooLarge', field);
  }
  if (part.kind === 'flange-slip-on' && legR > p('setback'))
    throw new Impossible('legTooLarge', 'weld.legRight');
  if (legL >= half || (part.kind === 'lap-joint' && over + legR >= half))
    throw new Impossible('partTooNarrow', 'part.width');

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
    ...outline,
    ...(socket
      ? [line([back, -gap], [over, -gap], 'face')]
      : [line([back, -gap], [over + legR, -gap], 'back')]),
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
  const lap = part.kind === 'lap-joint';
  const x2 = lap ? Math.min(half, over + legR + haz + t / 2) : p('height');
  const dims: Dimension[] = [
    { field: 'part.thickness', side: 'left', a: [x1, 0], b: [x1, t] },
    ...(lap
      ? ([
          { field: 'part.thickness2', side: 'right', a: [x2, top], b: [x2, -gap] },
          { field: 'part.overlap', side: 'below', a: [0, t], b: [over, t] },
        ] as const)
      : ([{ field: 'part.height', side: 'below', a: [0, t], b: [x2, t] }] as const)),
  ];
  if (legL) dims.push({ field: 'weld.legLeft', side: 'above', a: [-legL, 0], b: [0, 0] });
  return {
    solids: [lower, upper],
    welds: all((f) => [f.weld]),
    haz: all((f) => f.haz),
    hazAreas: all((f) => f.hazAreas),
    dims,
    focus: { x1, x2, z1: lap ? top : (p('od') - p('flangeOd')) / 2, z2: t },
  };
}

/**
 * A flange on the outside of a pipe, cut along the axis: the upper plate of a lap joint with a hub and a rim. x = 0 is
 * the end of the hub. Slip-on: the pipe ends `setback` before the face. Socket: it ends `socketGap` before the shoulder.
 */
function flange(part: Record<string, number>, gap: number, socket: boolean) {
  const p = (key: string) => part[key] as number;
  const [t, l, od] = [p('thickness'), p('height'), p('od')];
  const [hub, rim] = [(od - p('hubDiameter')) / 2, (od - p('flangeOd')) / 2];
  if (2 * t >= od) throw new Impossible('wallTooThick', 'part.thickness');
  if (hub >= -gap) throw new Impossible('stepOrder', 'part.hubDiameter');
  if (rim > hub) throw new Impossible('stepOrder', 'part.flangeOd');
  const start = l - p('flangeThickness');
  if (start < 0) throw new Impossible('partTooShort', 'part.height');
  const deep = socket ? p('socketDepth') : l;
  if (deep > l || (socket && deep === l)) throw new Impossible('partTooShort', 'part.height');
  const over = socket ? deep - p('socketGap') : l - p('setback');
  if (over <= 0) throw new Impossible('partTooShort', 'part.height');
  const top = lines('scan', [0, hub], [start, hub], [start, rim], [l, rim]);
  return {
    over,
    t2: -hub - gap,
    back: deep,
    outline: socket
      ? [
          ...top,
          line([l, rim], [l, t], 'scan'),
          line([l, t], [deep, t], 'back'),
          line([deep, t], [deep, -gap], 'face'),
        ]
      : [...top, line([l, rim], [l, -gap], 'scan')],
  };
}
