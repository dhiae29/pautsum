import {
  decodeLink,
  encodeLink,
  readProject,
  writeProject,
  type Project,
  type ReadResult,
} from '@ultrasim/core';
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

let db: Promise<IDBDatabase> | undefined;
const opened = () =>
  (db ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('ultrasim', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('storage'));
  }));

async function ask<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await opened()).transaction('projects', mode);
  const r = what(tx.objectStore('projects'));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('storage'));
  });
}

export const listProjects = async () =>
  (await ask<Saved[]>('readonly', (s) => s.getAll() as IDBRequest<Saved[]>)).sort(
    (a, b) => b.changed - a.changed,
  );

export const deleteProject = (id: string) => ask('readwrite', (s) => s.delete(id));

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
    await ask('readwrite', (s) => s.put(entry));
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

export const openSaved = ({ id, project }: Saved) => switchTo(project, id);
export const newProject = (project: Project) => switchTo(project);

export function openFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 8_000_000) return void receive({ ok: false, reason: 'tooLarge' });
    void file.text().then((text) => receive(readProject(text)));
  };
  input.click();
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
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([writeProject(project)], { type: 'application/json' }));
  // Characters that Windows, macOS or Linux refuse in file names.
  a.download = `${project.name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-')}.ultrasim.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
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
