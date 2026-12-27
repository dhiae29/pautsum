import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App.tsx';
import { Landing } from './Landing.tsx';
import { loadOwn } from './library.ts';
import { watchExam } from './exam.ts';
import { startBeam3 } from './workers/beam3d.ts';
import { startCompare } from './workers/compare.ts';
import { startCoverage } from './workers/plan.ts';
import { startMissed } from './workers/missed.ts';
import { keepResults, startSignals } from './workers/signals.ts';
import { startTfm } from './workers/tfm.ts';
import { openAtStart, startAutosave } from './projects.ts';
import './styles.css';

// Keeps a copy of the app on the device, so it opens without internet. A new version loads by itself.
registerSW({ immediate: true });

// ?about: the public page. It opens no project and starts no workers.
if (new URLSearchParams(location.search).has('about')) {
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <Landing />
    </StrictMode>,
  );
} else {
  void loadOwn();
  void openAtStart().then(() => {
    startAutosave();
    watchExam();
    keepResults();
    startCoverage();
    startMissed();
    startCompare();
    startBeam3();
    startSignals();
    startTfm();
    createRoot(document.getElementById('root') as HTMLElement).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
}
