import { buttSection } from './butt.ts';
import { bondOf, type Clad } from './clad.ts';
import { cornerSection } from './corner.ts';
import { boxOf, contains, crossesItself, isClosed, type Box, type Edge, type Point } from './geometry.ts';
import { edgeSection, flareSection } from './joints.ts';
import { lapSection } from './lap.ts';
import type { Part, Weld } from './partTypes.ts';
import { Impossible, type Section } from './sectionTypes.ts';
import { solidSection } from './solids.ts';

export * from './sectionTypes.ts';

/** How far from the weld the plate stops being straight. */
const BESIDE = {
  taper: 'part.taperStart',
  reducer: 'part.reducerStart',
  tee: 'part.neckLength',
  head: 'part.straightFlange',
} as const;

let last: { key: string; section: Section } | null = null;

/** Throws Impossible when the numbers give no real shape. Keeps the last one: check, drawing and texts all ask. */
export function sectionOf({
  part,
  weld,
  clad = null,
}: {
  part: Part;
  weld: Weld | null;
  clad?: Clad | null;
}): Section {
  const key = JSON.stringify([part, weld, clad]);
  if (last?.key === key) return last.section;
  const section =
    weld === null
      ? solidSection(part)
      : part.kind === 'lap-joint' || part.kind === 'flange-slip-on' || part.kind === 'flange-socket'
        ? lapSection(part as never, weld as never)
        : weld.kind === 'edge'
          ? edgeSection(part as never, weld as never)
          : weld.kind === 'flare-v' || weld.kind === 'flare-bevel'
            ? flareSection(part as never, weld as never)
            : weld.kind === 'fillet' || weld.kind === 'corner-single' || weld.kind === 'corner-double'
              ? cornerSection(part as never, weld as never)
              : buttSection(part as never, weld as never);
  for (const loop of [...section.solids, ...section.welds]) {
    if (!isClosed(loop)) throw new Impossible('outlineOpen', 'part');
    if (crossesItself(loop)) {
      // A weld over the slope or the bend beside it is the usual cause. Say what to move.
      if (weld && part.kind in BESIDE)
        throw new Impossible('taperTooClose', BESIDE[part.kind as keyof typeof BESIDE]);
      throw new Impossible('shapeCrosses', weld ? 'weld' : 'part');
    }
  }
  if (clad) section.bond = bondOf(section, part, weld, clad);
  last = { key, section };
  return section;
}

/** Is there metal at a point? An outline inside another one is a hole. */
export const metalAt = (s: Section, p: Point): 'weld' | 'part' | null =>
  s.welds.some((w) => contains(w, p))
    ? 'weld'
    : s.solids.filter((o) => contains(o, p)).length % 2
      ? s.repair && contains(s.repair, p)
        ? 'weld'
        : 'part'
      : null;

/** Every face where metal was joined: weld to plate, weld to buttering, repair to what was left. */
export const fusedOf = (s: Section): Edge[] =>
  [...s.welds.flat(), ...(s.butter ?? []).flat(), ...(s.repair ?? [])].filter((e) => e.role === 'fusion');

export const focusOf = (s: Section): Box => s.focus ?? boxOf([...s.solids.flat(), ...s.welds.flat()]);
