import { emptyRecord, withValue, type Entry, type Group, type Wedge } from '@ultrasim/core';
import { computedWedge, measuredWedge, type WedgeFault } from '@ultrasim/physics';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { plain, Window } from './Dialogs.tsx';
import { Choice } from '../form.tsx';
import { putRecord } from '../library.ts';
import { groupAt, useProject } from '../store.ts';
import { usePrefs, useUi } from '../ui.ts';
import { ValueBox } from '../ValueBox.tsx';
import { valueText } from '../words.ts';
import { named } from '../i18n/index.ts';

/** Rexolite, as the makers print it. The user sees it and can type another one. */
const PLASTIC = 2330;
const put = (record: Wedge) => putRecord({ type: 'wedge', record } as Entry);

function Fault({ fault }: { fault: WedgeFault }) {
  const { t } = useTranslation();
  return (
    <p role="alert" className="mt-2 text-gap">
      {t(`wedge.fault.${fault}`)}
    </p>
  );
}

function Results({ rows }: { rows: [string, string][] }) {
  return (
    <dl aria-live="polite" className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-mute">{name}</dt>
          <dd className="num text-end" dir="ltr">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Compute({ group }: { group: Group }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const material = useProject((s) => s.project.material);
  const [wave, setWave] = useState(group.wave);
  const [nominal, setNominal] = useState(group.wave === 'L' ? 60 : 55);
  const [velocity, setVelocity] = useState(group.wedge?.velocity ?? PLASTIC);
  const [under, setUnder] = useState(0.004);
  const { probe } = group;
  const c = wave === 'L' ? material.cL : material.cT;
  if (!probe) return <p className="mt-3">{t('wedge.noProbe')}</p>;
  if (c === null) return <p className="mt-3">{t('wedge.noSpeed')}</p>;
  const words = {
    name: t('wedge.computedName', {
      probe: named(probe.name),
      angle: nominal,
      wave: wave === 'L' ? 'L' : 'S',
    }),
    note: t('wedge.computedNote'),
  };
  const made = computedWedge({ probe, wave, nominal, velocity, c, under }, words);
  const keep = (set: (v: number) => void) => (v: number | null) => {
    if (v !== null) set(v);
    return null;
  };
  return (
    <>
      <p className="mt-3 text-mute">{t('wedge.computeText', { name: named(probe.name) })}</p>
      <div className="mt-2 grid gap-x-10 sm:grid-cols-2">
        <Choice
          id="wedge-wave"
          label={t('field.wedge.wave')}
          value={wave}
          options={(['T', 'L'] as const).map((w) => [w, t(`choice.wedge.wave.${w}`)])}
          onChange={(w) => setWave(w as 'T')}
        />
        <ValueBox
          label={t('field.wedge.nominal')}
          field="wedge.nominal"
          value={nominal}
          onChange={keep(setNominal)}
        />
        <ValueBox
          label={t('field.wedge.velocity')}
          field="wedge.velocity"
          value={velocity}
          onChange={keep(setVelocity)}
        />
        <ValueBox label={t('wedge.under')} field="wedge.height" value={under} onChange={keep(setUnder)} />
      </div>
      {typeof made === 'string' ? (
        <Fault fault={made} />
      ) : (
        <>
          <Results
            rows={(['angle', 'height', 'front', 'length', 'width', 'tall'] as const).map((k) => [
              t(`wedge.out.${k}`),
              valueText(t, `wedge.${k}`, made[k], unit),
            ])}
          />
          <p className="mt-2 text-xs text-mute">{t('wedge.computedNote')}</p>
          <button className={`${plain} mt-3`} onClick={() => put(made)}>
            {t('wedge.use')}
          </button>
        </>
      )}
    </>
  );
}

function Measure({ group }: { group: Group }) {
  const { t } = useTranslation();
  const unit = usePrefs((s) => s.unit);
  const [velocity, setVelocity] = useState<number | null>(group.wedge?.velocity ?? null);
  const [first, setFirst] = useState<number | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [front, setFront] = useState<number | null>(null);
  const { probe } = group;
  if (!probe?.elements || !probe.pitch) return <p className="mt-3">{t('wedge.noArray')}</p>;
  const { elements, pitch } = probe;
  const found =
    velocity !== null && first !== null && last !== null
      ? measuredWedge({ elements, pitch, velocity, first, last })
      : null;
  const keep = (set: (v: number | null) => void) => (v: number | null) => {
    set(v);
    return null;
  };
  const apply = (r: { angle: number; height: number }) => {
    let wedge =
      group.wedge ??
      ({
        ...emptyRecord('wedge', t('wedge.measuredName')).record,
        wave: group.wave,
        fits: probe.fits,
      } as Wedge);
    const values = { velocity, ...r, reference: 'first', front };
    for (const [k, v] of Object.entries(values)) wedge = withValue(wedge, k, v);
    put(wedge);
  };
  return (
    <>
      <ol className="mt-3 list-decimal space-y-1 ps-5">
        {(['clean', 'speed', 'first', 'last', 'front'] as const).map((k) => (
          <li key={k}>{t(`wedge.steps.${k}`, { last: elements })}</li>
        ))}
      </ol>
      <div className="mt-2 grid gap-x-10 sm:grid-cols-2">
        {(
          [
            ['velocity', 'wedge.velocity', velocity, setVelocity],
            ['first', 'calibration.delay', first, setFirst],
            ['last', 'calibration.delay', last, setLast],
            ['front', 'wedge.front', front, setFront],
          ] as const
        ).map(([k, field, value, set]) => (
          <ValueBox
            key={k}
            label={t(`wedge.read.${k}`, { last: elements })}
            field={field}
            value={value}
            canBeEmpty
            onChange={keep(set)}
          />
        ))}
      </div>
      {typeof found === 'string' && <Fault fault={found} />}
      {found && typeof found === 'object' && (
        <>
          <Results
            rows={(['angle', 'height'] as const).map((k) => [
              t(`wedge.out.${k}`),
              valueText(t, `wedge.${k}`, found[k], unit),
            ])}
          />
          <button className={`${plain} mt-3`} onClick={() => apply(found)}>
            {t('wedge.use')}
          </button>
        </>
      )}
    </>
  );
}

/** A wedge from numbers: worked out for the probe, or measured on the real one. */
export function WedgeWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'wedge');
  const group = useProject((s) => groupAt(s.project, s.active));
  const [way, setWay] = useState<'compute' | 'measure'>('compute');
  return (
    <Window
      open={open}
      className="top-[8vh] !w-[min(44rem,calc(100vw-2rem))]"
      title={<Dialog.Title className="text-lg font-semibold">{t('wedge.title')}</Dialog.Title>}
    >
      <div role="group" aria-label={t('wedge.title')} className="mt-3 flex gap-2">
        {(['compute', 'measure'] as const).map((w) => (
          <button
            key={w}
            aria-pressed={way === w}
            className={`${plain} aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink`}
            onClick={() => setWay(w)}
          >
            {t(`wedge.${w}`)}
          </button>
        ))}
      </div>
      {!group ? (
        <p className="mt-3">{t('wedge.noProbe')}</p>
      ) : way === 'compute' ? (
        <Compute group={group} />
      ) : (
        <Measure group={group} />
      )}
      <div className="mt-4 flex justify-end">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </Window>
  );
}
