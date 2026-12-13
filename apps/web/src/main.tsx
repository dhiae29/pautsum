import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { CORE_VERSION } from '@ultrasim/core';
import { t, lang, dir } from './i18n/index.ts';
import { theme } from './state.ts';
import { SINGLE } from './components.tsx';
import { ValidationPage, SettingsPage } from './pages.tsx';
import { TofdWorkspace } from './tofd/TofdWorkspace.tsx';
import { UtWorkspace } from './ut/UtWorkspace.tsx';
import { PautWorkspace } from './array/PautWorkspace.tsx';
import { TfmWorkspace } from './array/TfmWorkspace.tsx';
import './styles.css';

const ROUTES = ['ut', 'tofd', 'paut', 'tfm', 'validation', 'options'] as const; // not 'settings': claude.ai reserves that address
type Route = (typeof ROUTES)[number];
const fromHash = (): Route => { const h = location.hash.slice(1) as Route; return ROUTES.includes(h) ? h : 'ut'; };

function App() {
  const [route, setRoute] = useState<Route>(fromHash());
  useEffect(() => { const f = (): void => setRoute(fromHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => {
    const h = document.documentElement;
    h.lang = lang.value; h.dir = dir.value; h.dataset.theme = theme.value;
    document.title = t('app.name');
  }, [lang.value, dir.value, theme.value]);
  const ws = (k: Route, sub?: string) => (
    <a href={`#${k}`} aria-current={route === k ? 'page' : undefined} data-testid={`nav-${k}`}>{t(`nav.${k}`)}{sub && <small>{t(sub)}</small>}</a>
  );
  return (
    <>
      <header class="top">
        <div><h1>{t('app.name')}</h1><p>{t('app.tagline')}</p></div>
        <nav class="tabs" aria-label={t('nav.main')}>
          {ws('ut', 'ws.ut.sub')}{ws('tofd', 'ws.tofd.sub')}{ws('paut', 'ws.paut.sub')}{ws('tfm', 'ws.tfm.sub')}
        </nav>
        <nav class="aux">{ws('validation')}{ws('options')}</nav>
      </header>
      <p class="disclaimer" role="note" data-testid="disclaimer">{t('disclaimer')}</p>
      <main>
        {route === 'ut' && <UtWorkspace />}
        {route === 'tofd' && <TofdWorkspace />}
        {route === 'paut' && <PautWorkspace />}
        {route === 'tfm' && <TfmWorkspace />}
        {route === 'validation' && <ValidationPage />}
        {route === 'options' && <SettingsPage />}
      </main>
      <footer>
        <a href="#validation">{t('footer.version', { version: CORE_VERSION })}</a> · {t('footer.affiliation')} · {t('footer.licence')}
      </footer>
    </>
  );
}

render(<App />, document.getElementById('app') as HTMLElement);
if (!SINGLE) registerSW({ immediate: true });
