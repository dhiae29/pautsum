import { fromTemplate, TEMPLATES, type TemplateName } from '@ultrasim/core';
import { Command as Palette } from 'cmdk';
import { AlertDialog, Dialog } from 'radix-ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { commandList, keyText, type Command } from '../commands.ts';
import { deleteProject, listProjects, newProject, openSaved, type Saved } from '../projects.ts';
import { useProject } from '../store.ts';
import { say, usePrefs, useUi } from '../ui.ts';

// "screen": not on paper, where the page of an open window is printed instead.
const overlay = 'screen fixed inset-0 z-[1000] bg-black/55';
const box =
  'screen fixed start-1/2 z-[1001] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 rtl:translate-x-1/2 rounded border border-line bg-panel p-5 shadow-[0_12px_40px_rgb(0_0_0/0.45)]';
export const plain =
  'min-h-8 rounded border border-line bg-panel px-3 hover:border-accent disabled:opacity-45 pointer-coarse:min-h-11';
const main = 'min-h-9 rounded bg-accent px-4 font-medium text-accent-ink pointer-coarse:min-h-11';

const close = () => useUi.setState({ dialog: null });

/** Shown once, before the first use. */
export function Welcome() {
  const { t } = useTranslation();
  const read = usePrefs((s) => s.noticeRead);
  return (
    <AlertDialog.Root open={!read}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlay} />
        <AlertDialog.Content className={`${box} top-[22vh]`}>
          <AlertDialog.Title className="text-lg font-semibold">{t('welcome.title')}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-base">{t('welcome.text')}</AlertDialog.Description>
          <p className="mt-2 text-base text-mute">{t('welcome.privacy')}</p>
          <div className="mt-4 flex justify-end">
            <AlertDialog.Action className={main} onClick={() => usePrefs.setState({ noticeRead: true })}>
              {t('welcome.ok')}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function Window(props: {
  open: boolean;
  className: string;
  title: ReactNode;
  children: ReactNode;
  /** Runs after the window has given the focus back to where it was. */
  onFocusBack?: () => void;
}) {
  return (
    <Dialog.Root open={props.open} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content
          aria-describedby={undefined}
          className={`${box} ${props.className}`}
          onCloseAutoFocus={() => props.onFocusBack?.()}
        >
          {props.title}
          {props.children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function CommandWindow({ allowed }: { allowed: (c: Command) => boolean }) {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'commands');
  // A command that moves the focus must run after the window has given the focus back, or the focus undoes it.
  const chosen = useRef<Command | null>(null);
  return (
    <Window
      open={open}
      className="top-[12vh] !p-0"
      onFocusBack={() => {
        const c = chosen.current;
        chosen.current = null;
        // The focus is given back in the same task: a timer runs after it.
        if (c) setTimeout(c.run);
      }}
      title={<Dialog.Title className="sr-only">{t('bar.commands')}</Dialog.Title>}
    >
      <Palette label={t('command.find')} loop>
        <Palette.Input
          placeholder={t('command.find')}
          className="h-12 w-full border-b border-line bg-transparent px-4 text-base outline-none placeholder:text-mute"
        />
        <Palette.List className="max-h-[50vh] overflow-auto p-1.5">
          <Palette.Empty className="p-3 text-mute">{t('command.none')}</Palette.Empty>
          {commandList()
            .filter(allowed)
            .map((c) => (
              <Palette.Item
                key={c.id}
                value={c.label}
                onSelect={() => {
                  chosen.current = c;
                  close();
                }}
                className="flex min-h-9 cursor-pointer items-center justify-between gap-4 rounded px-2.5 data-[selected=true]:bg-accent data-[selected=true]:text-accent-ink pointer-coarse:min-h-11"
              >
                <span>{c.label}</span>
                {c.key && (
                  <kbd dir="ltr" className="num text-xs">
                    {keyText(c.key)}
                  </kbd>
                )}
              </Palette.Item>
            ))}
        </Palette.List>
      </Palette>
    </Window>
  );
}

export function ProjectsWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'projects');
  return (
    <Window
      open={open}
      className="top-[12vh]"
      title={<Dialog.Title className="text-lg font-semibold">{t('projects.title')}</Dialog.Title>}
    >
      <ProjectList />
      <p className="mt-3 text-mute">{t('projects.note')}</p>
      <div className="mt-4 flex justify-end">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </Window>
  );
}

export function TemplateWindow() {
  const { t } = useTranslation();
  const open = useUi((s) => s.dialog === 'templates');
  return (
    <Window
      open={open}
      className="top-[12vh]"
      title={<Dialog.Title className="text-lg font-semibold">{t('template.title')}</Dialog.Title>}
    >
      <p className="mt-1 text-mute">{t('template.text')}</p>
      <ul className="mt-3 max-h-[60vh] divide-y divide-line overflow-auto rounded border border-line">
        {(Object.keys(TEMPLATES) as TemplateName[]).map((name) => (
          <li key={name}>
            <button
              className="w-full p-2.5 text-start hover:bg-bg"
              onClick={() => {
                void newProject(fromTemplate(name, t(`template.${name}`)));
                close();
              }}
            >
              <span className="block font-medium">{t(`template.${name}`)}</span>
              <span className="text-mute">{t(`template.${name}Text`)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end">
        <Dialog.Close className={plain}>{t('projects.close')}</Dialog.Close>
      </div>
    </Window>
  );
}

function ProjectList() {
  const { t, i18n } = useTranslation();
  const current = useProject((s) => s.id);
  const [saved, setSaved] = useState<Saved[] | null>(null);
  useEffect(() => {
    listProjects().then(setSaved, () => {
      setSaved([]);
      say(t('message.storage'), true);
    });
  }, [t]);
  if (!saved) return null;
  if (!saved.length) return <p className="mt-3">{t('projects.empty')}</p>;
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
    numberingSystem: 'latn',
  });
  const remove = (id: string) =>
    deleteProject(id).then(
      () => setSaved(saved.filter((s) => s.id !== id)),
      () => say(t('message.storage'), true),
    );
  return (
    <ul className="mt-3 max-h-[50vh] divide-y divide-line overflow-auto rounded border border-line">
      {saved.map((p) => (
        <li key={p.id} className="flex items-center gap-2 p-2">
          <button
            className="min-w-0 flex-1 rounded p-1 text-start hover:text-accent"
            aria-label={t('projects.open', { name: p.project.name })}
            onClick={() => void openSaved(p).then(close)}
          >
            <span className="block truncate font-medium">{p.project.name}</span>
            <span className="text-xs text-mute">
              {p.id === current ? t('projects.current') : date.format(p.changed)}
            </span>
          </button>
          {/* The open project would come back with the next change, so it cannot be deleted here. */}
          {p.id !== current && (
            <ConfirmDelete
              label={t('projects.deleteLabel', { name: p.project.name })}
              name={p.project.name}
              text={t('projects.deleteText')}
              onDelete={() => void remove(p.id)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** One short message at a time. Good news leaves by itself; a problem stays until it is closed. */
export function Message() {
  const { t } = useTranslation();
  const message = useUi((s) => s.message);
  useEffect(() => {
    if (!message || message.bad) return;
    const timer = setTimeout(() => useUi.setState({ message: null }), 6000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div
      id="message"
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-12 z-[900] flex justify-center px-4"
    >
      {message && (
        <div
          className={`pointer-events-auto flex max-w-xl items-center gap-3 rounded border bg-panel py-2 ps-4 pe-2 ${message.bad ? 'border-gap' : 'border-line'}`}
        >
          <span>{message.text}</span>
          <button
            className="grid size-8 shrink-0 place-items-center rounded hover:bg-bg pointer-coarse:size-11"
            aria-label={t('message.dismiss')}
            onClick={() => useUi.setState({ message: null })}
          >
            <span aria-hidden>×</span>
          </button>
        </div>
      )}
    </div>
  );
}

/** A delete button that asks first: for what cannot be undone. */
export function ConfirmDelete(props: { label: string; name: string; text: string; onDelete: () => void }) {
  const { t } = useTranslation();
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger className={plain} aria-label={props.label}>
        {t('projects.delete')}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlay} />
        <AlertDialog.Content className={`${box} top-[25vh]`}>
          <AlertDialog.Title className="text-lg font-semibold break-words">
            {t('projects.deleteTitle', { name: props.name })}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2">{props.text}</AlertDialog.Description>
          <div className="mt-4 flex justify-end gap-2">
            <AlertDialog.Cancel className={plain}>{t('projects.cancel')}</AlertDialog.Cancel>
            <AlertDialog.Action className={main} onClick={props.onDelete}>
              {t('projects.delete')}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
