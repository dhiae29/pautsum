import {
  hasTwo,
  isArray,
  isPair,
  MOST_DEAD,
  MOST_GROUPS,
  newGroup,
  readElements,
  usesElements,
  type Group,
  type Project,
} from '@ultrasim/core';
import { keptShare, pcsFor, speedsAt, type FaceResult } from '@ultrasim/physics';
import { memo, useDeferredValue } from 'react';
import { useTranslation } from 'react-i18next';
import { saveLaws } from '../exports.ts';
import { Explain } from '../Explain.tsx';
import { factsOf, wallOf } from '../facts.ts';
import { button, Fields, TextField } from '../form.tsx';
import { NumberField } from '../NumberField.tsx';
import { useMissed } from '../workers/missed.ts';
import { plansOf, useCoverage } from '../workers/plan.ts';
import { activeIndex, setField, useProject, withGroup } from '../store.ts';
import { Trust } from '../Trust.tsx';
import { say, usePrefs, useUi } from '../ui.ts';
import { factText, numberText, percent } from '../words.ts';

const setGroups = (groups: Group[], active: number) => {
  const { project, change } = useProject.getState();
  if (!change({ ...project, groups })) useProject.setState({ active });
  useUi.setState({ beam: 0 });
};
/** The smallest number that no group has as its name. */
const freeName = (groups: Group[]) => {
  for (let i = 1; ; i++) if (!groups.some((g) => g.name === String(i))) return String(i);
};

function GroupList() {
  const { t } = useTranslation();
  const groups = useProject((s) => s.project.groups);
  const active = useProject(activeIndex);
  const full = groups.length >= MOST_GROUPS;
  const now = groups[active];
  const add = (g: Group) => setGroups([...groups, { ...g, name: freeName(groups) }], groups.length);
  return (
    <>
      {groups.length > 0 && (
        <ul aria-label={t('group.title')} className="mb-2 divide-y divide-line rounded border border-line">
          {groups.map((g, i) => (
            <li key={i}>
              <button
                aria-current={i === active || undefined}
                className={`flex min-h-8 w-full items-center gap-3 px-2 text-start pointer-coarse:min-h-11 ${i === active ? 'bg-accent text-accent-ink' : 'hover:bg-bg'}`}
                onClick={() => {
                  useProject.setState({ active: i });
                  useUi.setState({ beam: 0 });
                }}
              >
                <bdi className="max-w-24 min-w-4 truncate font-medium">{g.name}</bdi>
                <span className="min-w-0 flex-1 truncate">{t(`choice.group.kind.${g.kind}`)}</span>
                {!isPair(g.kind) && (
                  <span className="text-xs">
                    {t(`group.${g.face === 'left' || g.face === 'right' ? 'side' : 'flat'}-${g.side}`)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {groups.length === 0 && <p className="mb-2 text-mute">{t('group.none')}</p>}
      <div className="mb-2 flex flex-wrap gap-2">
        <button className={button} disabled={full} onClick={() => add(newGroup('1', now?.probe, now?.wedge))}>
          {t('group.add')}
        </button>
        {now ? (
          <>
            <button
              className={button}
              disabled={full}
              onClick={() =>
                add(hasTwo(now.kind) ? now : { ...now, side: now.side === 'before' ? 'after' : 'before' })
              }
            >
              {t(hasTwo(now.kind) ? 'group.copySame' : 'group.copy')}
            </button>
            <button
              className={button}
              onClick={() => setGroups(groups.toSpliced(active, 1), Math.max(0, active - 1))}
            >
              {t('group.remove')}
            </button>
          </>
        ) : (
          <button className={button} onClick={() => useUi.setState({ dialog: 'templates' })}>
            {t('group.template')}
          </button>
        )}
      </div>
      {full && <p className="mb-2 text-xs text-mute">{t('group.most')}</p>}
    </>
  );
}

/** One beam of the group, its legs, and the numbers behind it. */
const Beams = memo(function Beams({ project, group }: { project: Project; group: Group }) {
  const { t, i18n } = useTranslation();
  const active = useProject(activeIndex);
  const unit = usePrefs((s) => s.unit);
  const wanted = useUi((s) => s.beam);
  const plan = plansOf(project)[active];
  const n = Math.min(wanted, (plan?.beams.length ?? 0) - 1);
  const beam = plan?.beams[n];
  if (!plan || !beam) return <p className="mt-3 text-mute">{t('group.noBeams')}</p>;
  const text = (v: number, as: Parameters<typeof factText>[1]) => factText(v, as, unit, i18n.language);
  const kept = (leg: (typeof beam.legs)[number]) => {
    const { cL, cT } = speedsAt(project, leg);
    return cL && cT ? `${Math.round(keptShare(leg.wave, leg.angle, cL, cT) * 100)} %` : '–';
  };
  const wall = wallOf(project);
  const count = plan.beams.length;
  const cell = 'px-1 font-normal';
  return (
    <>
      <section className="mt-3 border-t border-line pt-2">
        <h3 className="font-semibold">
          {t('group.beamAt', { n: n + 1, count, angle: text(beam.angle, 'angle') })}
        </h3>
        {count > 1 && (
          <input
            type="range"
            aria-label={t('group.beam', { n: n + 1, count })}
            aria-valuetext={text(beam.angle, 'angle')}
            className="w-full accent-accent pointer-coarse:h-11"
            min={0}
            max={count - 1}
            value={n}
            onChange={(e) => useUi.setState({ beam: Number(e.target.value) })}
          />
        )}
        {beam.elements && (
          <p className="text-mute">{t('group.elements', { from: beam.elements[0], to: beam.elements[1] })}</p>
        )}
        {beam.zone && (
          <p data-testid="zone">
            {t('group.zone', {
              from: text(beam.zone.from, 'length'),
              to: text(beam.zone.to, 'length'),
              off: text(beam.zone.off, 'angle'),
              path: text(beam.zone.path, 'length'),
            })}
          </p>
        )}
        {beam.legs.length > 0 && (
          <table className="mt-1 w-full text-end">
            <caption className="sr-only">{t('group.legs')}</caption>
            <thead className="align-bottom text-xs text-mute">
              <tr>
                <th className="text-start font-normal">{t('group.leg')}</th>
                <th className={cell}>{t('group.path')}</th>
                <th className={cell}>{t('group.wall')}</th>
                <th className={cell}>{t('group.kept')}</th>
              </tr>
            </thead>
            <tbody className="num">
              {beam.legs.map((leg, i) => (
                <tr key={i} className="border-t border-line">
                  <th scope="row" className="py-0.5 text-start font-normal whitespace-nowrap">
                    <span
                      aria-hidden
                      className="me-1.5 inline-block h-1 w-4 align-middle"
                      style={{ background: `var(--leg${(i % 3) + 1})` }}
                    />
                    {i + 1}
                  </th>
                  <td>{text(leg.length, 'length')}</td>
                  <td>{text(leg.angle, 'angle')}</td>
                  <td>{kept(leg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="mt-3 border-t border-line pt-2">
        <h3 className="font-semibold">{t('group.numbers')}</h3>
        <dl>
          {factsOf(project, group, plan, n).map((f) => (
            <div key={f.id} className="flex items-center gap-2 py-0.5">
              <dt className="min-w-0 flex-1 text-mute">{t(`explain.${f.id}.name`)}</dt>
              <dd className="flex items-center gap-2">
                <span dir="ltr" className="num">
                  {text(f.value, f.as)}
                </span>
                <Explain id={f.id} from={f.from} />
              </dd>
            </div>
          ))}
        </dl>
        {group.kind === 'tofd' && wall && (
          <button
            className={`${button} mt-2`}
            onClick={() => {
              const { project: now, change } = useProject.getState();
              change(setField(now, 'group.pcs', Math.round(pcsFor((wall * 2) / 3, beam.angle) * 1e4) / 1e4));
            }}
          >
            {t('group.pcsAt')}
          </button>
        )}
        {isArray(group.kind) && (
          <button className={`${button} mt-2`} onClick={() => saveLaws(project, group, plan)}>
            {t('group.laws')}
          </button>
        )}
      </section>
    </>
  );
});

export function GroupForm({ big }: { big: boolean }) {
  const { t } = useTranslation();
  const project = useProject((s) => s.project);
  const active = useProject(activeIndex);
  const group = project.groups[active];
  // While a probe is dragged the drawing comes first, and the table follows when there is time.
  const late = useDeferredValue(project);
  const lateGroup = late.groups[active];
  return (
    <>
      <GroupList />
      {project.weld && (
        <button
          className={`${button} mb-2`}
          onClick={() => useUi.setState({ dialog: 'wizard', wizard: 'plan' })}
        >
          {t('wizard.find')}
        </button>
      )}
      {group && (
        <>
          <TextField
            key={group.name}
            id="group-name"
            label={t('group.name')}
            value={group.name}
            most={60}
            onChange={(name) => {
              const { project, change } = useProject.getState();
              change(withGroup(project, (g) => ({ ...g, name })));
            }}
          />
          <Fields section="group" big={big} />
          {usesElements(group.kind) && (
            <TextField
              key={`dead ${group.dead.join()}`}
              id="group-dead"
              label={t('group.dead')}
              value={group.dead.join(', ')}
              most={300}
              canBeEmpty
              onChange={(typed) => {
                const dead = readElements(typed, group.probe?.elements ?? 512);
                if (!dead) return say(t('group.notElements', { most: MOST_DEAD }), true);
                const { project, change } = useProject.getState();
                change(withGroup(project, (g) => ({ ...g, dead })));
              }}
            />
          )}
          {lateGroup && <Beams project={late} group={lateGroup} />}
        </>
      )}
    </>
  );
}

/** What the sound never reached, and why. */
function MissedList({ project }: { project: Project }) {
  const { t, i18n } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const { missed, of } = useMissed();
  const known = of === project;
  const span = (from: number, to: number) => ({
    // The grid is a quarter of a millimetre: more digits would say nothing.
    from: numberText('part.thickness', Math.round(from * 1e4) / 1e4, unit, i18n.language),
    to: factText(to, 'length', unit, i18n.language),
  });
  return (
    <section className="mt-3 border-t border-line pt-2" aria-busy={!known}>
      <h3 className="font-semibold">{t('coverage.missed')}</h3>
      {!known ? (
        <p className="mt-1 text-mute">{t('coverage.busy')}</p>
      ) : missed === 'failed' ? null : !missed.length ? (
        <p className="mt-1 text-mute">{t('coverage.missedNone')}</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-mute">{t('coverage.missedText')}</p>
          <ul className="mt-1" data-testid="missed">
            {missed.map((m, i) => (
              <li key={i} className="border-t border-line py-1">
                <p className="flex gap-2">
                  <span className="flex-1">
                    {t(`coverage.${m.zone}Part`)}, {t('coverage.depth', span(m.from[1], m.to[1]))},{' '}
                    {t('coverage.across', span(m.from[0], m.to[0]))}
                  </span>
                  <span dir="ltr" className="num">
                    {percent(m.share, unit, i18n.language)}
                  </span>
                </p>
                <p className="text-mute">{t(`coverage.why_${m.why}`)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function CoverageForm() {
  const { t, i18n } = useTranslation();
  const project = useProject((s) => s.project);
  const unit = usePrefs((s) => s.unit);
  const { coverage, of } = useCoverage();
  const show = useUi((s) => s.show);
  if (!project.weld || !project.groups.length) return <p className="text-mute">{t('coverage.none')}</p>;
  if (!coverage) return <p className="text-mute">{t('coverage.busy')}</p>;
  const limit = project.plan.bevelLimit;
  const deep = (v: number) => factText(v, 'length', unit, i18n.language);
  const angle = (v: number) => factText(v, 'angle', unit, i18n.language);
  const cell = 'px-1 font-normal';
  const rightOf = (f: FaceResult) => f.a[0] + f.b[0] >= 0;
  const faces = coverage.faces.toSorted(
    (a, b) => Number(rightOf(a)) - Number(rightOf(b)) || a.a[1] + a.b[1] - b.a[1] - b.b[1],
  );
  return (
    <div aria-busy={of !== project}>
      <dl>
        {(['weld', 'haz'] as const).map((k) => {
          const share = coverage[k];
          if (share === null) return null;
          return (
            <div key={k} className="flex items-center gap-2 py-0.5">
              <dt className="flex-1">{t(`coverage.${k}`)}</dt>
              <dd className="flex items-center gap-2">
                <span dir="ltr" className="num text-lg" data-testid={`coverage-${k}`}>
                  {percent(share, unit, i18n.language)}
                </span>
                {k === 'weld' && <Explain id="coverage" />}
              </dd>
            </div>
          );
        })}
      </dl>
      <Trust of="beams" />
      <p className="mt-1 text-xs text-mute">{t('coverage.meaning')}</p>
      {coverage.skipped.length > 0 && (
        <ul className="mt-2 grid gap-1">
          {coverage.skipped.map((s) => (
            <li key={s.group}>{t(`coverage.skip_${s.why}`, { name: project.groups[s.group]?.name })}</li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-4">
        {(['beams', 'coverage'] as const).map((k) => (
          <label key={k} className="flex items-center gap-1.5 pointer-coarse:min-h-11">
            <input
              type="checkbox"
              checked={show[k]}
              onChange={(e) => useUi.setState({ show: { ...show, [k]: e.target.checked } })}
            />
            {t(k === 'beams' ? 'coverage.showBeams' : 'coverage.showCoverage')}
          </label>
        ))}
      </div>
      <MissedList project={project} />
      <section className="mt-3 border-t border-line pt-2">
        <h3 className="flex items-center gap-2 font-semibold">
          {t('coverage.bevel')}
          <Explain id="bevel" />
        </h3>
        <p className="mt-1 text-xs text-mute">{t('coverage.bevelText')}</p>
        <NumberField field="plan.bevelLimit" />
        <table className="mt-1 w-full text-end">
          <thead className="align-bottom text-xs text-mute">
            <tr>
              <th className="text-start font-normal">{t('coverage.face')}</th>
              <th className={cell}>{t('coverage.best')}</th>
              <th className={cell}>{t('coverage.worst')}</th>
              <th className={cell}>{t('coverage.within', { limit: angle(limit) })}</th>
            </tr>
          </thead>
          <tbody>
            {faces.map((f, i) => {
              const found = f.angles.filter((a) => a !== null);
              // A face that lies flat has no depth of its own to name it by, so its place across is given.
              const flat = Math.abs(f.a[1] - f.b[1]) < Math.abs(f.a[0] - f.b[0]) / 10;
              const ends = flat ? [f.a[0], f.b[0]] : [f.a[1], f.b[1]];
              const [from, to] = [Math.min(...ends), Math.max(...ends)];
              const where = flat
                ? 'coverage.faceFlat'
                : rightOf(f)
                  ? 'coverage.faceRight'
                  : 'coverage.faceLeft';
              const good = found.filter((a) => a <= limit).length;
              return (
                <tr key={i} className="border-t border-line">
                  <th scope="row" className="py-1 text-start font-normal">
                    {t(where, {
                      from: numberText('part.thickness', from, unit, i18n.language),
                      to: deep(to),
                    })}
                  </th>
                  <td className="num">{found.length ? angle(Math.min(...found)) : t('coverage.never')}</td>
                  <td className="num">
                    {found.length === f.angles.length ? angle(Math.max(...found)) : t('coverage.never')}
                  </td>
                  <td className="num">{Math.round((100 * good) / f.angles.length)} %</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
