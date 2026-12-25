import { defineConfig, devices } from '@playwright/test';

// Tests run against the production build, so the offline worker and the security policy are real.
// PW_CHANNEL=msedge uses the installed Edge instead of Playwright's own browser download.
const channel = process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {};

export default defineConfig({
  testDir: 'apps/web/e2e',
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  // On GitHub each failed test is also a note on the run: the log itself needs a sign-in.
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: { baseURL: 'http://localhost:4173/', trace: 'retain-on-failure', ...channel },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'desktop',
      testMatch: [
        'analysis.spec.ts',
        'corrosion.spec.ts',
        'techniques.spec.ts',
        'app.spec.ts',
        'shapes.spec.ts',
        'library.spec.ts',
        'plan.spec.ts',
        'signals.spec.ts',
        'wave.spec.ts',
        'print.spec.ts',
        'learn.spec.ts',
        'blocks.spec.ts',
        'job.spec.ts',
        'setup.spec.ts',
        'training.spec.ts',
        'languages.spec.ts',
        'beam3d.spec.ts',
        'extras.spec.ts',
      ],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...channel },
    },
    {
      name: 'tfm',
      testMatch: 'tfm.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        ...channel,
        launchOptions: { args: ['--enable-unsafe-webgpu'] },
      },
    },
    {
      name: 'tablet',
      grep: /tablet: /,
      testMatch: 'compact.spec.ts',
      use: { ...devices['Galaxy Tab S4 landscape'], ...channel },
    },
    {
      name: 'phone',
      grep: /phone: /,
      testMatch: 'compact.spec.ts',
      use: { ...devices['Pixel 5'], ...channel },
    },
  ],
});
