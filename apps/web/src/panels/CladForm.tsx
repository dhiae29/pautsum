import { canClad, LIBRARY, type Clad, type Material } from '@ultrasim/core';
import { useTranslation } from 'react-i18next';
import { Choice } from '../form.tsx';
import { named } from '../i18n/index.ts';
import { useProject } from '../store.ts';
import { say, usePrefs } from '../ui.ts';
import { problemText } from '../words.ts';

/** Stainless steels and nickel alloys of the library with everything a clad needs. */
const METALS = LIBRARY.flatMap(({ record }) => {
  const { name, group, cL, cT, density } = record as Material;
  return (group === 'stainless' || group === 'nickel') && cL && cT && density
    ? [{ name, cL, cT, density }]
    : [];
});
/** An example to start from, not a recommendation. */
const FIRST = 3e-3;

/** Another metal on the inside of the wall. Its numbers are fields of the component. */
export function CladForm() {
  const { t } = useTranslation();
  const part = useProject((s) => s.project.part);
  const clad = useProject((s) => s.project.clad);
  if (!canClad(part)) return null;
  const same = (m: Omit<Clad, 'thickness'>) =>
    m.cL === clad?.cL && m.cT === clad.cT && m.density === clad.density;
  const now = !clad ? 'none' : (METALS.find(same)?.name ?? 'own');
  const choose = (name: string) => {
    const { project, change } = useProject.getState();
    const metal = METALS.find((m) => m.name === name);
    if (!metal && name !== 'none') return;
    const { cL, cT, density } = metal ?? {};
    const next = metal && ({ thickness: clad?.thickness ?? FIRST, cL, cT, density } as Clad);
    const problem = change({ ...project, clad: next ?? null });
    if (problem) say(problemText(t, problem, usePrefs.getState().unit), true);
  };
  return (
    <section className="mt-4 border-t border-line pt-2">
      <h3 className="font-semibold">{t('clad.title')}</h3>
      <Choice
        id="form-clad"
        label={t('clad.metal')}
        value={now}
        options={[
          ['none', t('clad.none')],
          ...METALS.map((m): [string, string] => [m.name, named(m.name)]),
          ...(now === 'own' ? [['own', t('clad.own')] as [string, string]] : []),
        ]}
        onChange={choose}
      />
      {clad && <p className="text-xs text-mute">{t('clad.text')}</p>}
    </section>
  );
}
