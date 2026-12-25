import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { COMMANDS, keyText, type Command } from './commands.ts';
import { useExam } from './exam.ts';
import { useProject } from './store.ts';
import { usePrefs, useUi } from './ui.ts';

const plain =
  'min-h-8 rounded border border-line bg-panel px-3 hover:border-accent disabled:opacity-45 disabled:hover:border-line pointer-coarse:min-h-11';

function Menu({ label, items }: { label: string; items: (keyof typeof COMMANDS)[] }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className={plain}>{label}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-[1000] min-w-56 rounded border border-line bg-panel p-1 shadow-[0_8px_24px_rgb(0_0_0/0.35)]"
        >
          {items.map((name) => {
            const c: Omit<Command, 'id'> = COMMANDS[name];
            return (
              <DropdownMenu.Item
                key={name}
                onSelect={c.run}
                className="flex min-h-8 items-center justify-between gap-6 rounded px-2.5 outline-none data-highlighted:bg-accent data-highlighted:text-accent-ink pointer-coarse:min-h-11"
              >
                <span>{c.label}</span>
                {c.key && (
                  <kbd dir="ltr" className="num text-xs">
                    {keyText(c.key)}
                  </kbd>
                )}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function NameField() {
  const { t } = useTranslation();
  const name = useProject((s) => s.project.name);
  const [draft, setDraft] = useState<string | null>(null);
  const finish = () => {
    const next = draft?.trim();
    setDraft(null);
    const { project, change } = useProject.getState();
    // An empty name goes back to the old one.
    if (next && next !== project.name) change({ ...project, name: next });
  };
  return (
    <input
      aria-label={t('bar.name')}
      maxLength={120}
      dir="auto"
      data-typing={(draft !== null && draft !== name) || undefined}
      className="h-8 w-40 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 text-base font-medium hover:border-line focus:border-accent focus:bg-field sm:max-w-80 pointer-coarse:h-11"
      value={draft ?? name}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

export type Layout = 'desk' | 'tablet' | 'phone';

export function Bar({ layout }: { layout: Layout }) {
  const { t } = useTranslation();
  const canUndo = useProject((s) => s.past.length > 0);
  const canRedo = useProject((s) => s.future.length > 0);
  const name = useProject((s) => s.project.name);
  const unit = usePrefs((s) => s.unit);
  const edit = layout !== 'phone';
  const examOn = useExam((s) => s.running);
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-1.5">
      <h1 className="text-base font-semibold max-sm:sr-only">UltraSim NDT</h1>
      <Menu
        label={t('bar.file')}
        items={[
          ...(edit ? (['wizard', 'new', 'template'] as const) : []),
          'projects',
          'open',
          'save',
          'link',
          ...(edit ? (['dxf', 'stl'] as const) : []),
          'print',
          'picture',
        ]}
      />
      <Menu
        label={t('bar.view')}
        items={[
          'unit',
          'units',
          'language',
          'theme',
          'fit',
          'compare',
          'beam3d',
          'blocks',
          ...(layout === 'desk' ? (['reset', 'layoutAnalyse', 'layoutTfm', 'layoutTeach'] as const) : []),
        ]}
      />
      <Menu
        label={t('bar.learn')}
        items={[
          'lessons',
          'questions',
          ...(edit ? (['exam'] as const) : []),
          'checklist',
          'pod',
          'glossary',
          'help',
        ]}
      />
      {examOn && (
        <button
          className="min-h-8 rounded bg-accent px-3 font-medium text-accent-ink pointer-coarse:min-h-11"
          onClick={COMMANDS.exam.run}
        >
          {t('exam.toAnswer')}
        </button>
      )}
      {edit && (
        <button className={plain} onClick={COMMANDS.library.run}>
          {t('bar.library')}
        </button>
      )}
      {edit ? (
        <>
          <button className={plain} disabled={!canUndo} onClick={COMMANDS.undo.run}>
            {t('bar.undo')}
          </button>
          <button className={plain} disabled={!canRedo} onClick={COMMANDS.redo.run}>
            {t('bar.redo')}
          </button>
          <NameField />
        </>
      ) : (
        <p dir="auto" className="min-w-0 flex-1 truncate text-base font-medium">
          {name}
        </p>
      )}
      <button className={`${plain} ms-auto`} onClick={COMMANDS.unit.run}>
        {t('bar.unit', { unit: unit.length === 'in' ? t('bar.inch') : unit.length })}
      </button>
      {layout === 'desk' && (
        <button
          className={`${plain} flex items-center gap-2`}
          onClick={() => useUi.setState({ dialog: 'commands' })}
        >
          {t('bar.commands')}
          <kbd dir="ltr" className="num text-xs text-mute">
            {keyText('k')}
          </kbd>
        </button>
      )}
    </header>
  );
}
