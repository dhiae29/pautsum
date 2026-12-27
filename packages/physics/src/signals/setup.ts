import { hasTwo, usesElements, type Group, type Project } from '@ultrasim/core';
import { elementsOf, type GroupPlan } from '../beams/beams.ts';
import { filterAt, squareAt, weightsOf } from '../pulser.ts';
import { listen } from './signals.ts';
import { leastLayer } from '../techniques.ts';
import { DEG, nearFieldRect, refract } from '../waves.ts';

/** Something a person should know about the pulser, the receiver and the scan. */
export type SetupNote =
  /** Echoes of one shot are still on their way when the next one goes out. `most`: highest PRF, Hz. */
  | { code: 'prfHigh'; most: number }
  /** The probe is faster than the instrument. `most`: highest speed, m/s. `lost`: share of the places without data. */
  | { code: 'paceHigh'; most: number; lost: number }
  /** A peak between two samples can look this much lower, dB. */
  | { code: 'samplingLow'; group: number; level: number }
  /** The sound of the part is weaker than on the block, and the correction does not make up for it: dB too little. */
  | { code: 'transferOff'; level: number }
  /** Elements that do not work. `level`: how much weaker the echo gets, dB. */
  | { code: 'deadElements'; group: number; count: number; of: number; level: number }
  | { code: 'wedgeSmall'; group: number }
  /** So many beams are steered further than the elements send well: the weakest of them, dB. */
  | { code: 'steerWeak'; group: number; count: number; level: number }
  /** The focus lies behind the near field: it does not focus. */
  | { code: 'noFocus'; group: number; near: number }
  /** The filter takes this much of the centre frequency away, dB. */
  | { code: 'filterOff'; group: number; level: number }
  /** The pulse sends this much less than one of half a period, dB. `best`: that width, s. */
  | { code: 'pulseOff'; group: number; level: number; best: number }
  /** The surface echoes again before the back wall does. `least`: way through water or delay line that is enough. */
  | { code: 'layerShort'; group: number; least: number }
  /** Gate or last leg ends behind the range. `need`: sound path, metres. */
  | { code: 'rangeShort'; group: number; need: number };

const dB = (v: number) => 20 * Math.log10(Math.max(1e-6, v));

/** Shots for one place along the weld, all groups one after the other. TFM: every element fires once. */
export const shotsOf = (project: Project, plans: readonly GroupPlan[]): number =>
  project.signal.averages *
  plans.reduce((sum, plan, i) => {
    const group = project.groups[i] as Group;
    if (group.kind === 'tfm') return sum + (plan.stand ? group.active : 0);
    if (!plan.beams.length) return sum;
    // A probe that is moved across the weld fires one beam in each line.
    return sum + (hasTwo(group.kind) || group.kind === 'surface' || plan.moves ? 1 : plan.beams.length);
  }, 0);

/**
 * Highest PRF, Hz: the next shot waits until the longest time on the screen is over, the way through the wedge there
 * and back included. The firing delays, at most about a microsecond, are left out. TFM is not counted. null: no beams.
 */
export function mostPrf(project: Project, plans: readonly GroupPlan[]): number | null {
  const longest = plans.reduce((most, plan, i) => {
    const group = project.groups[i] as Group;
    if (group.kind === 'tfm' || !plan.beams.length) return most;
    const wedge = Math.max(...plan.beams.map((b) => b.wedgePath)) / (group.wedge?.velocity ?? plan.c);
    return Math.max(most, 2 * wedge + listen(group, plan) / plan.c);
  }, 0);
  return longest > 0 ? 1 / longest : null;
}

/** Highest speed along the weld, m/s: every step of the scan must have all its shots. v = PRF x step / shots. */
export function mostPace(project: Project, plans: readonly GroupPlan[]): number | null {
  const shots = shotsOf(project, plans);
  return shots ? (project.signal.prf * project.signal.step) / shots : null;
}

/** Limits of ours for a warning, dB. */
const SAMPLING = -1;
const STEER = -6;
const PASS = -3;

export function reviewSetup(project: Project, plans: readonly GroupPlan[]): SetupNote[] {
  const notes: SetupNote[] = [];
  const { signal, job, groups } = project;
  const prf = mostPrf(project, plans);
  if (prf !== null && signal.prf > prf) notes.push({ code: 'prfHigh', most: prf });
  const pace = mostPace(project, plans);
  // A thousandth more is the rounding of the number on the screen.
  if (pace !== null && job.pace !== null && job.pace > pace * 1.001)
    notes.push({ code: 'paceHigh', most: pace, lost: 1 - pace / job.pace });
  const short = signal.surfaceLoss - signal.transfer;
  if (Math.abs(short) > 0.05) notes.push({ code: 'transferOff', level: short });

  plans.forEach((plan, index) => {
    const group = groups[index] as Group;
    const { probe, wedge } = group;
    const f0 = probe?.frequency;
    if (!probe || !f0 || (!plan.beams.length && !plan.stand)) return;
    const at = { group: index };
    // Two samples lie at most half a step to each side of the peak of a wave: cos(pi f / rate) of it is left.
    const level = f0 * 2 < signal.sampling ? dB(Math.cos((Math.PI * f0) / signal.sampling)) : -120;
    if (level < SAMPLING) notes.push({ code: 'samplingLow', ...at, level });

    const pass = dB(filterAt(group, f0));
    if (pass < PASS) notes.push({ code: 'filterOff', ...at, level: pass });
    const sent = dB(Math.abs(squareAt(group.pulseWidth, f0, f0)));
    if (sent < PASS) notes.push({ code: 'pulseOff', ...at, level: sent, best: 1 / (2 * f0) });

    if (group.kind !== 'tfm' && group.range > 0) {
      const { legFrom, legTo } = group;
      const legs = hasTwo(group.kind) ? 0 : legTo;
      const need = Math.max(
        ...(group.kind === 'zonal' ? [] : [group.gateATo, group.gateBTo]),
        ...plan.beams.map((b) => b.legs.slice(0, Math.max(legFrom, legs)).reduce((s, l) => s + l.length, 0)),
      );
      if (need > group.range + 1e-9) notes.push({ code: 'rangeShort', ...at, need });
    }
    // Straight down through a layer: its second surface echo must not hide the wall.
    const down = plan.beams.find((b) => Math.abs(b.angle) < 1);
    if (down && wedge?.velocity && wedge.angle === 0 && !hasTwo(group.kind)) {
      const wall = down.legs[0]?.length ?? 0;
      const least = leastLayer(wall, wedge.velocity, plan.c);
      if (down.wedgePath < least) notes.push({ code: 'layerShort', ...at, least });
    }
    if (!usesElements(group.kind)) return;

    const last = group.first + group.active - 1;
    const dead = group.dead.filter((n) => n <= (probe.elements ?? 0));
    const active = group.kind === 'linear' ? dead : dead.filter((n) => n >= group.first && n <= last);
    if (active.length) {
      const all = { ...group, dead: [] };
      const worst = plan.beams.length
        ? Math.min(...plan.beams.map((b) => share(group, all, b.elements ?? [group.first, last])))
        : share(group, all, [group.first, last]);
      notes.push({
        code: 'deadElements',
        ...at,
        count: active.length,
        of: probe.elements ?? 0,
        level: 2 * dB(worst),
      });
    }

    const row = elementsOf(group);
    if (wedge && !row.needs.length) {
      const half = (row.pitch / 2) * Math.cos((wedge.angle ?? 0) * DEG);
      const used = row.at.slice(
        group.kind === 'linear' ? 0 : group.first - 1,
        group.kind === 'linear' ? undefined : last,
      );
      const [low, high] = [
        Math.min(...used.map(([x]) => x)) - half,
        Math.max(...used.map(([x]) => x)) + half,
      ];
      const front = wedge.front as number;
      const long = wedge.length !== null && low < front - wedge.length - 1e-6;
      const behind =
        wedge.length !== null &&
        plan.beams.some((b) => (b.s - b.stand) * b.way < front - (wedge.length as number) - 1e-6);
      const wide = wedge.width !== null && probe.elevation !== null && probe.elevation > wedge.width + 1e-9;
      if (long || high > front + 1e-6 || behind || wide) notes.push({ code: 'wedgeSmall', ...at });
    }

    if (probe.pitch) {
      const c1 = wedge?.velocity ?? plan.c;
      const width = probe.pitch - (probe.gap ?? 0);
      // One element sends sin(x) / x to the side, x = pi w sin(angle) / wavelength (PHYSICS.md 4.1), and hears the same.
      const levels = plan.beams.map((b) => {
        const steer = (wedge ? (refract(b.angle, plan.c, c1) ?? 0) : b.angle) - (wedge?.angle ?? 0);
        const x = (Math.PI * width * Math.sin(steer * DEG) * f0) / c1;
        return 2 * dB(Math.abs(x) < 1e-9 ? 1 : Math.abs(Math.sin(x) / x));
      });
      const weak = levels.filter((l) => l < STEER);
      if (weak.length) notes.push({ code: 'steerWeak', ...at, count: weak.length, level: Math.min(...weak) });
    }

    const { elevation } = probe;
    const beyond = plan.beams.flatMap(({ focus, size }) => {
      if (!focus || !size) return [];
      const near = nearFieldRect(size, elevation ?? size, plan.wavelength);
      return focus > near ? [near] : [];
    });
    if (beyond.length) notes.push({ code: 'noFocus', ...at, near: Math.min(...beyond) });
  });
  return notes;
}

/** How much sound the aperture still sends, 0 to 1. */
const share = (group: Group, all: Group, [first, last]: readonly [number, number]) => {
  const sum = (g: Group) => weightsOf(g, first, last).reduce((a, b) => a + b, 0);
  return sum(group) / sum(all);
};
