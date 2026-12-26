import {
  arcEdge,
  between,
  closeBetween,
  hasLength,
  line,
  lines,
  mapEdges,
  reversed,
  type Edge,
  type Point,
} from './geometry.ts';
import { Impossible, type Section } from './sectionTypes.ts';

type Values = Record<string, number> & { kind: string };

/**
 * Edge joint: two plates that lie on each other, welded over their ends. x = 0 is the end of both, z = 0 the top of
 * the upper one. Under the weld the plates only touch, or stand a gap apart (decision 106).
 */
export function edgeSection(part: Values, weld: Values): Section {
  const [t, t2, l] = [part.thickness as number, part.thickness2 as number, part.width as number];
  const [gap, cap, haz] = [weld.rootGap as number, weld.capHeight as number, weld.haz as number];
  const low = t + gap;
  const all = low + t2;
  if (cap > all / 2) throw new Impossible('capTooHigh', 'weld.capHeight');
  if (haz >= l) throw new Impossible('partTooNarrow', 'part.width');
  const upper = [
    line([-l, 0], [0, 0], 'scan'),
    line([0, 0], [0, t], 'fusion'),
    line([0, t], [-l, t], 'face'),
    line([-l, t], [-l, 0], 'side'),
  ];
  const lower = [
    line([-l, low], [0, low], 'face'),
    line([0, low], [0, all], 'fusion'),
    line([0, all], [-l, all], 'back'),
    line([-l, all], [-l, low], 'side'),
  ];
  const metal: Edge[] = [
    ...lines('fusion', [0, all], [0, low]),
    ...lines('face', [0, low], [0, t]),
    ...lines('fusion', [0, t], [0, 0]),
    // From the top to the bottom, bulging to the right.
    { a: [0, 0], b: [0, all], bulge: (2 * cap) / all, role: 'cap' },
  ];
  const zone = (z1: number, z2: number): Edge[] => lines('face', [-haz, z1], [-haz, z2]);
  return {
    solids: [upper, lower],
    welds: cap > 1e-9 ? [metal] : [],
    haz: haz > 0 ? [zone(0, t), zone(low, all)] : [],
    hazAreas:
      haz > 0
        ? [
            closeBetween(lines('face', [0, 0], [0, t]), zone(0, t)),
            closeBetween(lines('face', [0, low], [0, all]), zone(low, all)),
          ]
        : [],
    dims: [
      { field: 'part.thickness', side: 'left', a: [-haz - all, 0], b: [-haz - all, t] },
      { field: 'part.thickness2', side: 'left', a: [-haz - all, low], b: [-haz - all, all] },
      { field: 'weld.haz', side: 'above', a: [-haz, 0], b: [0, 0] },
      { field: 'weld.capHeight', side: 'below', a: [0, all], b: [cap, all / 2] },
    ],
    focus: { x1: Math.max(-l, -haz - 2 * all), x2: cap + all / 4, z1: 0, z2: all },
  };
}

/**
 * Flare welds: the groove between two rounded edges (flare-v), or between a rounded edge and a straight one
 * (flare-bevel), filled level with the surface and down to `fillDepth`. Below the weld both faces are free.
 */
export function flareSection(part: Values, weld: Values): Section {
  const [t, half] = [part.thickness as number, (part.width as number) / 2];
  const {
    radius: r,
    fillDepth: s,
    haz,
  } = weld as Record<string, number> as Record<'radius' | 'fillDepth' | 'haz', number>;
  const g = (weld.rootGap as number) / 2;
  if (r > t) throw new Impossible('radiusTooLarge', 'weld.radius');
  if (s > r) throw new Impossible('fillTooDeep', 'weld.fillDepth');
  if (g + r + haz >= half) throw new Impossible('partTooNarrow', 'part.width');

  /** One plate to the right of the centre: its face from the surface down to the weld, then the free rest. */
  const plate = (round: boolean) => {
    const whole = arcEdge([g + r, r], r, -Math.PI / 2, -Math.PI, 'fusion');
    const end: Point = round ? [g + r - Math.sqrt(Math.max(0, r * r - (r - s) ** 2)), s] : [g, s];
    const top: Point = round ? [g + r, 0] : [g, 0];
    const corner: Point = [g, r];
    const fused = round ? [{ ...between(whole, whole.a, end), a: top, b: end }] : lines('fusion', top, end);
    const free: Edge[] = round
      ? s < r - 1e-9
        ? [{ ...between(whole, end, whole.b), a: end, b: corner, role: 'face' }]
        : []
      : [];
    const down = lines('face', round && s < r - 1e-9 ? corner : end, [g, t]);
    return {
      fused,
      solid: [
        line(top, [half, 0], 'scan'),
        line([half, 0], [half, t], 'side'),
        line([half, t], [g, t], 'back'),
        ...reversed([...fused, ...free, ...down]),
      ] as Edge[],
      top,
      end,
    };
  };
  const mirror = (e: Edge[]) => mapEdges(e, ([x, z]) => [-x, z], true);
  const L = plate(true);
  const R = plate(weld.kind === 'flare-v');
  const metal = [
    line([-L.top[0], 0], R.top, 'cap'),
    ...R.fused,
    line(R.end, [-L.end[0], L.end[1]], 'root'),
    ...reversed(mirror(L.fused)),
  ].filter(hasLength);
  const beside = (e: Edge[]) => mapEdges(e, ([x, z]) => [x + haz, z]);
  const [zoneL, zoneR] = [mirror(beside(L.fused)), beside(R.fused)];
  return {
    solids: [mirror(L.solid), R.solid],
    welds: [metal],
    haz: haz > 0 ? [zoneL, zoneR] : [],
    hazAreas: haz > 0 ? [closeBetween(mirror(L.fused), zoneL), closeBetween(R.fused, zoneR)] : [],
    dims: [
      { field: 'part.thickness', side: 'right', a: [R.top[0] + haz, 0], b: [R.top[0] + haz, t] },
      { field: 'weld.fillDepth', side: 'left', a: [-L.top[0], 0], b: [-L.end[0], s] },
      { field: 'weld.haz', side: 'above', a: [R.top[0], 0], b: [R.top[0] + haz, 0] },
      { field: 'weld.rootGap', side: 'below', a: [-g, t], b: [g, t] },
    ],
    focus: { x1: -g - r - haz - t / 2, x2: g + r + haz + t / 2, z1: 0, z2: t },
  };
}
