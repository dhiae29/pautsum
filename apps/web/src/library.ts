import {
  asOwn,
  fits,
  LIBRARY,
  missing,
  newGroup,
  readDxf,
  readLibrary,
  search,
  suits,
  toCsv,
  toJson,
  withPart,
  type Entry,
  type Group,
  type Part,
  type RecordType,
  sizeOf,
} from '@ultrasim/core';
import { create } from 'zustand';
import i18n from './i18n/index.ts';
import { ask, pickFile, saveText } from './files.ts';
import { recordOf, useProject, withRecord } from './store.ts';
import { say, usePrefs, useUi } from './ui.ts';
import { problemText } from './words.ts';

const t = i18n.t;

interface Stored {
  id: string;
  entry: Entry;
}

/** The records this person added, kept in this browser. The built-in ones are never changed. */
export const useOwn = create<{ own: Entry[] }>()(() => ({ own: [] }));
export const isOwn = (e: Entry) => e.record.id.startsWith('own:');

export async function loadOwn() {
  try {
    const all = await ask<Stored[]>('library', 'readonly', (s) => s.getAll() as IDBRequest<Stored[]>);
    // Read like a file: an older version of the app may have written them.
    const read = readLibrary(toJson(all.map((x) => x.entry)));
    useOwn.setState({ own: read?.entries ?? [] });
  } catch {
    // No storage. Saving a record will say so.
  }
}

async function add(entries: Entry[]): Promise<boolean> {
  const own = asOwn(entries);
  try {
    for (const entry of own) await ask('library', 'readwrite', (s) => s.put({ id: entry.record.id, entry }));
  } catch {
    say(t('message.storage'), true);
    return false;
  }
  const ids = new Set(own.map((e) => e.record.id));
  useOwn.setState((s) => ({ own: [...own, ...s.own.filter((e) => !ids.has(e.record.id))] }));
  return true;
}

export async function removeOwn(id: string) {
  await ask('library', 'readwrite', (s) => s.delete(id)).catch(() => say(t('message.storage'), true));
  useOwn.setState((s) => ({ own: s.own.filter((e) => e.record.id !== id) }));
}

/** Keeps the record of the open project in the own library, under its name. */
export async function keepRecord(type: RecordType) {
  const record = recordOf(useProject.getState().project, type);
  if (!record) return;
  const id = `own:${type}:${record.name}`;
  if (await add([{ type, record: { ...record, id } } as Entry]))
    say(t('library.kept', { name: record.name }));
}

/** Puts a record into the open project. The project holds a copy, so a link or file needs no library. */
export function putRecord({ type, record }: Entry) {
  const { project, change } = useProject.getState();
  // The first probe or wedge starts the first group.
  const ready =
    type === 'material' || project.groups.length ? project : { ...project, groups: [newGroup('1')] };
  const problem = change(withRecord(ready, type, record));
  if (problem) return say(problemText(t, problem, usePrefs.getState().unit), true);
  useUi.setState({ dialog: null, selected: type === 'material' ? 'material' : 'probe' });
}

export interface Filter {
  type: RecordType;
  text: string;
  /** Maker, "own" or "" for all. */
  maker: string;
  complete: boolean;
  /** Case words of the probe in the project, when only fitting wedges are asked for. */
  fitting: string | null;
  /** Only probes and wedges that the technique of this group can use. */
  group: Group | null;
}

const suitsGroup = (e: Entry, g: Group) =>
  e.type === 'probe' ? suits(g.kind, e.record) : e.type !== 'wedge' || e.record.wave === g.wave;

export const filtered = (own: Entry[], f: Filter) =>
  search([...own, ...LIBRARY], f.text).filter(
    (e) =>
      e.type === f.type &&
      (!f.maker || (f.maker === 'own' ? isOwn(e) : e.record.maker === f.maker)) &&
      (!f.complete || missing(e).length === 0) &&
      (!f.group || suitsGroup(e, f.group)) &&
      (f.fitting === null || (e.type === 'wedge' && fits(e.record, { fits: f.fitting }))),
  );

export const MAKERS = [...new Set(LIBRARY.map((e) => e.record.maker))].filter((m) => m !== null).sort();

export function importLibrary() {
  pickFile('.csv,.json,text/csv,application/json', async (file) => {
    const read = file.size > 8_000_000 ? null : readLibrary(await file.text());
    if (!read) return say(t('library.notLibrary'), true);
    if (read.entries.length && !(await add(read.entries))) return;
    const { entries, problems } = read;
    const wrong = problems
      .slice(0, 3)
      .map((p) => t('library.wrongRow', { line: p.line, column: p.column || '?' }))
      .join(' ');
    const more = problems.length > 3 ? ` ${t('library.moreWrong', { count: problems.length - 3 })}` : '';
    say(`${t('library.added', { count: entries.length })} ${wrong}${more}`.trim(), problems.length > 0);
    const type = entries[0]?.type;
    if (type) useUi.setState({ library: type });
  });
}

export const exportCsv = (type: RecordType, entries: Entry[]) =>
  // The mark at the start tells Excel that the text is UTF-8.
  saveText(`ultrasim-${type}.csv`, `\uFEFF${toCsv(type, entries)}`, 'text/csv');
export const exportJson = (entries: Entry[]) =>
  saveText('ultrasim-library.json', toJson(entries), 'application/json');

/** Puts an outline in the place of the component. The weld goes, for it belongs to the old part. */
export function putPart(part: Part): boolean {
  const { project, change } = useProject.getState();
  const problem = change({ ...project, part, weld: null, clad: null });
  if (problem) say(problemText(t, problem, usePrefs.getState().unit), true);
  else useUi.setState((s) => ({ selected: 'part', checks: false, fit: s.fit + 1 }));
  return !problem;
}

/** Opens a drawing as the component of this project. */
export function importDxf() {
  pickFile('.dxf', async (file) => {
    const read = readDxf(file.size > 20_000_000 ? '' : await file.text());
    if (!read.ok) {
      const unit = usePrefs.getState().unit;
      const at = read.reason === 'open' ? read.at.map((v) => v / sizeOf('length', unit)) : [0, 0];
      return say(
        t(`dxf.${read.reason}`, {
          name: read.reason === 'shape' ? read.name : '',
          x: at[0]?.toFixed(2),
          y: (-(at[1] ?? 0)).toFixed(2),
          unit: unit.length,
        }),
        true,
      );
    }
    if (!putPart(read.part)) return;
    say(
      [
        t('dxf.opened', { count: read.part.loops.length }),
        read.unitGuessed && t('dxf.noUnit'),
        read.skipped.length && t('dxf.skipped', { names: read.skipped.join(', ') }),
      ]
        .filter(Boolean)
        .join(' '),
      read.unitGuessed,
    );
  });
}

export const choosePart = (kind: string) => {
  const { project, change } = useProject.getState();
  change(withPart(project, kind as Parameters<typeof withPart>[1]));
  useUi.setState((s) => ({ fit: s.fit + 1 }));
};
