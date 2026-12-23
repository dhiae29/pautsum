import { newFlaw, type Flaw } from './flaws.ts';
import { newGroup, withKind, withWedge, type Group } from './groups.ts';
import { LIBRARY, type Probe, type Wedge } from './library/index.ts';
import { PARTS, WELDS, type PartKind, type WeldKind } from './parts.ts';
import {
  defaultProject,
  frameOn,
  withPart,
  withWeld,
  type Part,
  type Project,
  type Weld,
} from './project.ts';

const mm = (v: number) => v / 1000;
/** Templates use the made-up example records, so that no maker is recommended. */
const record = <T extends Probe | Wedge>(type: 'probe' | 'wedge', name: string) =>
  LIBRARY.find((e) => e.type === type && e.record.name === name)?.record as T;
const array = () => record<Probe>('probe', 'Example array 5 MHz 64 elements');
const arrayWedge = () => record<Wedge>('wedge', 'Example wedge 55° shear for 64 elements');
const small = () => record<Probe>('probe', 'Example array 5 MHz 16 elements');
const smallWedge = () => record<Wedge>('wedge', 'Example wedge 60° shear for 16 elements');
const round = () => record<Probe>('probe', 'Example probe 5 MHz 13 mm');
const tofd = () => record<Probe>('probe', 'Example TOFD probe 5 MHz 6 mm');
const tofdWedge = () => record<Wedge>('wedge', 'Example TOFD wedge 60° for a 6 mm probe');

const part = (p: Project, kind: PartKind, values: object = {}): Project => {
  const next = withPart(p, kind);
  return { ...next, part: { ...next.part, ...PARTS[kind], ...values } as Part };
};
const weld = (p: Project, kind: WeldKind, values: object = {}): Project => {
  const next = withWeld(p, kind);
  return { ...next, weld: { ...next.weld, ...WELDS[kind], ...values } as Weld };
};
const both = (g: Group): Group[] => [
  { ...g, name: '1' },
  { ...g, name: '2', side: 'after' },
];

/** Set-ups to start from. Examples to learn with: they are not from a standard or a procedure. */
export const TEMPLATES = {
  plate: (p) => ({
    ...weld(part(p, 'plate'), 'single-v'),
    groups: both({ ...newGroup('1', array(), arrayWedge()), offset: mm(12), first: 20, legTo: 2 }),
  }),
  pipe: (p) => ({
    ...weld(part(p, 'pipe-girth'), 'single-v'),
    groups: both({ ...newGroup('1', small(), smallWedge()), offset: mm(12), legTo: 3 }),
  }),
  tofd: (p) => ({
    ...weld(part(p, 'plate', { thickness: mm(40), width: mm(300) }), 'double-v', { grooveDepth: mm(19) }),
    groups: [
      ...both({ ...newGroup('1', array(), arrayWedge()), offset: mm(35), first: 20, legTo: 2 }),
      { ...newGroup('3', tofd(), tofdWedge()), offset: 0, pcs: mm(92) },
    ],
  }),
  tfm: (p) => {
    const next = weld(part(p, 'plate'), 'single-v');
    const group = withKind(newGroup('1', array(), arrayWedge()), 'tfm');
    return { ...next, groups: both({ ...group, ...frameOn(next), offset: mm(12) }) };
  },
  nozzle: (p) => ({
    ...part(p, 'nozzle-set-on'),
    groups: [{ ...newGroup('1', small(), smallWedge()), face: 'right', offset: mm(25), legTo: 3 }],
  }),
  lap: (p) => ({
    ...part(p, 'lap-joint'),
    groups: both({ ...newGroup('1', small(), smallWedge()), offset: mm(14), legTo: 3 }).map((g, i) =>
      // The second fillet lies on the lower side of the upper plate, past the overlap.
      i ? { ...g, offset: mm(62) } : g,
    ),
  }),
  corrosion: (p) => {
    const next = part(p, 'plain-pipe');
    const group: Group = {
      ...withKind(newGroup('1', array()), 'linear'),
      wave: 'L',
      angle: 0,
      active: 8,
      legTo: 1,
      offset: mm(-19),
      gateAFrom: mm(2),
      gateATo: mm(12),
      gateALevel: 20,
    };
    const pit = { ...newFlaw(next, 'corrosion', 'A'), x: 0, width: mm(24), height: mm(3), length: mm(30) };
    return { ...next, groups: [group], flaws: [pit] };
  },
  immersion: (p) => {
    const next = part(p, 'plain-plate', { thickness: mm(20) });
    const water = record<Wedge>('wedge', 'Example water path 25 mm for a 13 mm probe');
    const group: Group = {
      ...withKind(newGroup('1', round(), water), 'conventional'),
      wave: 'L',
      angle: 0,
      legTo: 1,
      offset: mm(-8),
      scan: 'beam',
      gateAFrom: mm(3),
      gateATo: mm(18),
    };
    const flat = { ...newFlaw(next, 'lamination', 'A'), x: mm(10), z: mm(10), width: mm(20), length: mm(40) };
    return { ...next, groups: [group], flaws: [flat] };
  },
  through: (p) => {
    const next = part(p, 'plain-plate', { thickness: mm(40) });
    const group: Group = {
      ...withWedge(withKind(newGroup('1', round()), 'through'), null),
      wave: 'L',
      angle: 0,
      offset: mm(-6.5),
    };
    const flat = { ...newFlaw(next, 'lamination', 'A'), x: 0, z: mm(20), width: mm(20), length: mm(40) };
    return { ...next, groups: [group], flaws: [flat] };
  },
  along: (p) => {
    const next = weld(part(p, 'plate'), 'single-v');
    const group: Group = {
      ...newGroup('1', array(), arrayWedge()),
      look: 'along',
      angleFrom: 40,
      offset: mm(-27),
      first: 20,
      // The corner echo needs the bounce at the far wall. The 45° beam meets the corner.
      legTo: 2,
    };
    const across = {
      ...newFlaw(next, 'transverse', 'A'),
      x: 0,
      y: 0,
      z: mm(17),
      height: mm(6),
      width: mm(8),
    };
    return { ...next, groups: [group], flaws: [across] };
  },
  zonal: (p) => {
    const next = weld(part(p, 'plate', { thickness: mm(16) }), 'single-v');
    const group: Group = {
      ...withKind(newGroup('1', array(), arrayWedge()), 'zonal'),
      active: 16,
      angleFrom: 40,
      angleTo: 70,
      legTo: 3,
      offset: mm(12),
    };
    const side = { ...newFlaw(next, 'fusion', 'A'), side: 'before', z: mm(7), height: mm(2) } as Flaw;
    return { ...next, groups: both(group), flaws: [side] };
  },
  adaptive: (p) => {
    const next = part(p, 'plain-plate', { thickness: mm(25) });
    const water = record<Wedge>('wedge', 'Example water path 25 mm for 64 elements');
    const group: Group = {
      ...withKind(newGroup('1', array(), water), 'tfm'),
      paths: 'L-L',
      offset: mm(-20.4),
      frameLeft: mm(-20),
      frameRight: mm(20),
      frameTop: mm(2),
      frameBottom: mm(27),
      leanOff: 1.5,
      heightOff: mm(1),
      surface: 'found',
    };
    const hole = { ...newFlaw(next, 'hole', 'A'), x: mm(5), z: mm(12) };
    return { ...next, groups: [group], flaws: [hole] };
  },
  bolt: (p) => ({
    ...part(p, 'bolt'),
    groups: [end({ ...newGroup('1', round()), travel: mm(15), offset: mm(-14) })],
  }),
  shaft: (p) => ({
    ...part(p, 'shaft'),
    groups: [end({ ...newGroup('1', round()), travel: mm(40), offset: mm(-33) })],
  }),
} satisfies Record<string, (p: Project) => Project>;
export type TemplateName = keyof typeof TEMPLATES;

const end = (g: Group): Group => ({ ...withWedge(g, null), face: 'left', wave: 'L', angle: 0, legTo: 1 });

export const fromTemplate = (template: TemplateName, name: string): Project => ({
  ...TEMPLATES[template](defaultProject(name)),
  name,
});
