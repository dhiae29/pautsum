import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the production build (vite preview), so the service worker is real.
// PW_CHANNEL=msedge uses the installed Edge instead of Playwright's own Chromium download.
const channel = process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {};
export default defineConfig({
  testDir: 'apps/web/e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173/', trace: 'retain-on-failure', ...channel },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...channel } },
    // Phone profile (ROADMAP.md 2): small screen and touch. CPU throttling arrives with the Phase 4 timing gate.
    { name: 'phone', use: { ...devices['Pixel 5'], ...channel } },
  ],
});
