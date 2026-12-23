import type { Flaw } from './flaws.ts';
import { canScanBeam, type Group } from './groups.ts';
import { WELDS } from './parts.ts';
import type { Project } from './project.ts';

/** Length of the piece of weld that is drawn, metres, when the scan is shorter. */
const LEAST = 0.2;
const known = new WeakMap<Project, Project>();

/** Can this project be looked at along its weld? Butt welds only: there the wall runs on straight. */
export const canLookAlong = ({ part, weld }: Pick<Project, 'part' | 'weld'>) =>
  'thickness' in part && (!weld || 'capShape' in WELDS[weld.kind as keyof typeof WELDS]);

/** A flaw as it lies in the section along the weld centre: its place along the weld becomes the place across. */
function turned(f: Flaw): Flaw[] {
  const at = { ...f, x: f.y, y: f.x };
  switch (f.kind) {
    // The face looks along the weld: now it stands upright in the drawing.
    case 'transverse':
      return [{ ...at, kind: 'crack', angle: 90, length: f.width }];
    case 'lamination':
    case 'slag':
    case 'corrosion':
    case 'concavity':
    case 'hic':
      return [{ ...at, width: f.length, length: f.width, count: f.kind === 'hic' ? 1 : f.count }];
    case 'porosity':
      return [{ ...at, width: f.length, length: Math.max(f.width, f.diameter) }];
    case 'poreLine':
      return [{ ...at, kind: 'porosity', width: f.length, height: f.diameter, length: f.diameter }];
    // Long flaws along the weld lie flat on to this section: a beam along the weld passes beside them.
    case 'hole':
    case 'disc':
    case 'wormhole':
      return [];
    default:
      return [{ ...at, kind: 'transverse', angle: 0, width: f.length }];
  }
}

/**
 * The section along the weld centre as a project of its own: a plate as thick as the wall, with the weld ground flush.
 * Its x is the place along the weld. The same project always gives the same one.
 */
export function alongWeld(project: Project): Project {
  let made = known.get(project);
  if (!made) {
    const { thickness } = project.part as { thickness: number };
    made = {
      ...project,
      part: {
        kind: 'plain-plate',
        thickness,
        width: Math.max(LEAST, 2 * project.signal.length),
      } as Project['part'],
      weld: null,
      // What stands in the way across the weld says nothing about the way along it.
      access: { ...project.access, sides: 'both', obstructions: [] },
      flaws: project.flaws.flatMap(turned),
    };
    known.set(project, made);
  }
  return made;
}

const flat = new WeakMap<Project, Project>();
/** The same project with the weld ground flush: only so can a probe move over it. */
function flush(project: Project): Project {
  if (!project.weld) return project;
  let made = flat.get(project);
  if (!made) {
    made = { ...project, weld: { ...project.weld, capHeight: 0, rootHeight: 0, hiLo: 0 } as Project['weld'] };
    flat.set(project, made);
  }
  return made;
}

type Way = Pick<Group, 'look' | 'scan' | 'kind'>;
/** Does the scan of this group go the way its beam points? */
export const scansBeam = (g: Way) => g.scan === 'beam' && canScanBeam(g.kind);
/** Is the section of this group the one along the weld? */
export const looksAlong = (project: Project, g: Way | undefined) =>
  g?.look === 'along' && canLookAlong(project);
/** Does the scan of this group run across the weld, and not along it? */
export const runsAcross = (g: Way) => (g.look === 'along') !== scansBeam(g);
/** Does this group need a wall that runs on straight? */
export const needsFlat = (g: Way) => g.look === 'along' || scansBeam(g);
/** The project whose section this group looks at. The same project always gives the same one. */
export const seenBy = (project: Project, group: Way | undefined): Project =>
  !group || !needsFlat(group) || !canLookAlong(project)
    ? project
    : group.look === 'along'
      ? alongWeld(project)
      : flush(project);
/** The group in that section: there it looks across, and its probe stands in the middle of the scan. */
export const inSeen = (g: Group): Group =>
  needsFlat(g) ? { ...g, look: 'across', scan: 'square', travel: scansBeam(g) ? 0 : g.travel } : g;
