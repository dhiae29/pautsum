import { legLength, skipSpacing } from './lessons.ts';
import { pcsFor, tipTime } from '../tofd.ts';
import { DEG, nearFieldRound, refract } from '../waves.ts';

/** A number of a question, in SI. `as` is a field with the same quantity: the screen takes the unit from it. */
export interface Given {
  value: number;
  as: string;
}
export interface Question {
  topic: Topic;
  given: Record<string, Given>;
  answer: Given;
  /** How far the typed answer may lie from ours, in SI: the numbers on the screen are rounded. */
  within: number;
}

const mm = (v: number) => v / 1000;
const length = (value: number): Given => ({ value, as: 'part.thickness' });
const angle = (value: number): Given => ({ value, as: 'group.angle' });
const speed = (value: number): Given => ({ value, as: 'material.cT' });
const frequency = (value: number): Given => ({ value, as: 'probe.frequency' });
const steel = { L: 5920, T: 3230 };

type Pick = <T>(of: readonly T[]) => T;
/** The formulas are those of the app. Each has its source and its test there. */
const TOPICS = {
  /** Snell's law, backwards: the angle of the wedge for a beam in steel. */
  wedge: (pick) => {
    const [v, c, a] = [pick([2330, 2337, 2730]), steel.T, pick([45, 50, 55, 60, 65, 70])];
    return {
      given: { v: speed(v), c: speed(c), a: angle(a) },
      answer: angle(refract(a, c, v) as number),
      within: 0.5,
    };
  },
  skip: (pick) => {
    const [T, a] = [mm(pick([8, 10, 12, 16, 20, 25, 30])), pick([45, 60, 70])];
    return { given: { T: length(T), a: angle(a) }, answer: length(skipSpacing(T, a)) };
  },
  /** An echo on the second leg: it is on its way up again, z = 2 T - s cos(a) (Krautkramer 1990, ch. 2). */
  depth: (pick) => {
    const [T, a] = [mm(pick([10, 12, 16, 20, 25])), pick([45, 60, 70])];
    const s = Math.round(legLength(T, a) * pick([1.2, 1.35, 1.5, 1.7]) * 1000) / 1000;
    const answer = 2 * T - s * Math.cos(a * DEG);
    return {
      given: { T: length(T), a: angle(a), s: length(s) },
      answer: length(answer),
      within: Math.max(mm(0.2), 0.02 * answer),
    };
  },
  wavelength: (pick) => {
    const [f, c] = [pick([2, 2.25, 4, 5, 7.5, 10]) * 1e6, pick([steel.L, steel.T])];
    return { given: { f: frequency(f), c: speed(c) }, answer: length(c / f) };
  },
  near: (pick) => {
    const [D, f] = [mm(pick([6, 10, 13, 20, 24])), pick([2, 4, 5]) * 1e6];
    return {
      given: { D: length(D), f: frequency(f), c: speed(steel.L) },
      answer: length(nearFieldRound(D, steel.L / f)),
    };
  },
  /** Two echo heights in dB: 20 log10 (Krautkramer 1990, ch. 2). */
  drop: (pick) => {
    const [from, to] = [pick([100, 80, 60]), pick([40, 30, 20, 10, 5])];
    return {
      given: { from: { value: from, as: 'group.gateALevel' }, to: { value: to, as: 'group.gateALevel' } },
      answer: { value: 20 * Math.log10(from / to), as: 'group.gain' },
      within: 0.5,
    };
  },
  pcs: (pick) => {
    const [T, a] = [mm(pick([15, 20, 25, 30, 40])), pick([45, 60, 70])];
    return { given: { T: length(T), a: angle(a) }, answer: length(pcsFor((2 / 3) * T, a)) };
  },
  /** The depth of a tip midway between the probes, from its time. */
  tip: (pick) => {
    const [pcs, d] = [mm(pick([50, 60, 70, 80, 100])), mm(pick([8, 10, 12, 15, 18, 20]))];
    const time = Number((tipTime({ pcs, c: steel.L }, d) * 1e6).toFixed(2)) / 1e6;
    return {
      given: { pcs: length(pcs), c: speed(steel.L), t: { value: time, as: 'group.pulseWidth' } },
      answer: length(d),
      within: mm(0.5),
    };
  },
} satisfies Record<string, (pick: Pick) => Omit<Question, 'topic' | 'within'> & { within?: number }>;
export type Topic = keyof typeof TOPICS;
export const TOPIC_NAMES = Object.keys(TOPICS) as Topic[];

export function ask(topic: Topic, random: () => number): Question {
  const pick: Pick = (of) => of[Math.floor(random() * of.length)] as (typeof of)[number];
  const made: Omit<Question, 'topic' | 'within'> & { within?: number } = TOPICS[topic](pick);
  return { topic, within: 0.02 * made.answer.value, ...made };
}

/** The topic to ask next: the one with the smallest share of right answers, of those the one asked least. */
export function nextTopic(done: Partial<Record<Topic, { right: number; all: number }>>, not?: Topic): Topic {
  const share = (t: Topic) => ((done[t]?.right ?? 0) + 0.5) / ((done[t]?.all ?? 0) + 1);
  return TOPIC_NAMES.filter((t) => t !== not).reduce((a, b) =>
    share(b) < share(a) || (share(b) === share(a) && (done[b]?.all ?? 0) < (done[a]?.all ?? 0)) ? b : a,
  );
}
