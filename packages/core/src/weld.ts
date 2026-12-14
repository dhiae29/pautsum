import { capHalfWidth, type Project } from './project.ts';

/** x: across the weld, 0 at its centre. z: depth, 0 at the scan surface. Metres. */
export type Point = readonly [x: number, z: number];

export interface WeldOutline {
  /** Fusion face on the left, from the scan surface to the back wall. The right one is its mirror. */
  fusion: Point[];
  /** Edge of the heat-affected zone on the left, at distance `haz` beside the fusion face. */
  haz: Point[];
}

/** Single V. The HAZ width is measured along the surface, so its edge is the fusion face moved sideways. */
export function weldOutline({ part, weld }: Project): WeldOutline {
  const t = part.thickness;
  const top: Point = [-capHalfWidth(t, weld), 0];
  const land: Point = [-weld.rootGap / 2, t - weld.rootFace];
  const fusion: Point[] = weld.rootFace > 0 ? [top, land, [-weld.rootGap / 2, t]] : [top, land];
  return { fusion, haz: fusion.map(([x, z]) => [x - weld.haz, z]) };
}
