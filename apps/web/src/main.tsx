import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App.tsx';
import { loadOwn } from './library.ts';
import { startCoverage } from './plan.ts';
import { startSignals } from './signals.ts';
import { startTfm } from './tfm.ts';
import { openAtStart, startAutosave } from './projects.ts';
import './styles.css';

// Keeps a copy of the app on the device, so it opens without internet. A new version loads by itself.
registerSW({ immediate: true });

void loadOwn();
void openAtStart().then(() => {
  startAutosave();
  startCoverage();
  startSignals();
  startTfm();
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
