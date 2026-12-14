import {
  decodeLink,
  encodeLink,
  readProject,
  writeProject,
  type Project,
  type ReadResult,
} from '@ultrasim/core';
import { ask, pickFile, saveText } from './files.ts';
import i18n from './i18n/index.ts';
import { useProject } from './store.ts';
import { say, usePrefs } from './ui.ts';
import { readText } from './words.ts';

export interface Saved {
  id: string;
  project: Project;
  changed: number;
}

const OPEN = 'ultrasim-open-project';

// ---- storage in this browser ----

export const listProjects = async () =>
  (await ask<Saved[]>('projects', 'readonly', (s) => s.getAll() as IDBRequest<Saved[]>)).sort(
    (a, b) => b.changed - a.changed,
  );

export const deleteProject = (id: string) => ask('projects', 'readwrite', (s) => s.delete(id));

let timer = 0;
let warned = false;
let latest: Saved | null = null;

/** Writes the open project at once, so closing the page never loses the last change. */
function keepOpen() {
  const { id, project } = useProject.getState();
  latest = { id, project, changed: Date.now() };
  try {
    localStorage.setItem(OPEN, JSON.stringify(latest));
  } catch {
    // saveNow tells the user when nothing can be saved.
  }
}

/** Writes it into the list of projects. */
async function saveNow() {
  clearTimeout(timer);
  timer = 0;
  if (!latest) return;
  const entry = latest;
  try {
    await ask('projects', 'readwrite', (s) => s.put(entry));
    warned = false;
  } catch {
    // Private windows and full disks. Say it once, not at every change.
    if (!warned) say(i18n.t('message.storage'), true);
    warned = true;
  }
}

export function startAutosave() {
  useProject.subscribe((now, before) => {
    if (now.project === before.project || now.id !== before.id) return;
    keepOpen();
    clearTimeout(timer);
    timer = window.setTimeout(() => void saveNow(), 400);
  });
}

// ---- open ----

async function switchTo(project: Project, id?: string) {
  if (timer) await saveNow();
  useProject.getState().open(project, id);
  keepOpen();
  await saveNow();
}

async function receive(result: ReadResult) {
  if (!result.ok) return say(readText(i18n.t, result, usePrefs.getState().unit), true);
  await switchTo(result.project);
  say(i18n.t('message.opened', { name: result.project.name }));
}

export const newProject = (project: Project) => switchTo(project);

export function openFile() {
  pickFile('.json,application/json', async (file) =>
    receive(file.size > 8_000_000 ? { ok: false, reason: 'tooLarge' } : readProject(await file.text())),
  );
}

/** A project from the list may be from an older version of the app, so it is read like a file. */
export async function openSaved({ id, project }: Saved) {
  const result = readProject(JSON.stringify(project));
  if (result.ok) await switchTo(result.project, id);
  else say(readText(i18n.t, result, usePrefs.getState().unit), true);
}

/** Opens the project in the address ("#p=..."), and takes it out of the address so a reload keeps later changes. */
async function openAddress(): Promise<boolean> {
  const code = /^#p=(.+)$/.exec(location.hash)?.[1];
  if (!code) return false;
  history.replaceState(null, '', location.pathname + location.search);
  const result = await decodeLink(code);
  await receive(result);
  return result.ok;
}

/** Puts back the project of the last visit, then opens a project from the address if there is one. */
export async function openAtStart() {
  addEventListener('hashchange', () => void openAddress());
  try {
    const saved = JSON.parse(localStorage.getItem(OPEN) ?? 'null') as Saved | null;
    const checked = saved && readProject(JSON.stringify(saved.project));
    if (saved && checked?.ok) {
      useProject.getState().open(checked.project, saved.id);
      // The page may have closed before the list was written.
      latest = { ...saved, project: checked.project };
      await saveNow();
    }
  } catch {
    // No storage, or damaged: start with the first project.
  }
  await openAddress();
}

// ---- send ----

export function saveFile() {
  const { project } = useProject.getState();
  saveText(`${project.name}.ultrasim.json`, writeProject(project), 'application/json');
}

export async function copyLink() {
  try {
    const url = `${location.origin}${location.pathname}#p=${await encodeLink(useProject.getState().project)}`;
    await navigator.clipboard.writeText(url);
    say(url.length > 2000 ? i18n.t('message.linkLong', { count: url.length }) : i18n.t('message.linkCopied'));
  } catch {
    say(i18n.t('message.linkFailed'), true);
  }
}
