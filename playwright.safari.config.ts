import { devices } from '@playwright/test';
import base from './playwright.config.ts';

// The same tests in WebKit, the engine of Safari. Runs on a Mac at GitHub (.github/workflows/safari.yml).
const as = {
  desktop: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
  tablet: devices['iPad Pro 11 landscape'],
  phone: devices['iPhone 13'],
};

export default {
  ...base,
  projects: [
    ...(base.projects ?? []).map((p) => ({
      ...p,
      use: p.name === 'tablet' ? as.tablet : p.name === 'phone' ? as.phone : as.desktop,
    })),
    { name: 'speed', testMatch: 'speed.mac.ts', use: as.desktop },
  ],
};
