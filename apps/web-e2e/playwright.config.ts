import { defineConfig, devices } from '@playwright/test';

import { BASE_URL } from './fixtures/env.js';

/**
 * Browser tests against a running TaidoHub stack. In CI the SPA is served by
 * the production Caddyfile in front of the built backend (see the `web-e2e`
 * job in .github/workflows/ci.yml). Locally, point E2E_BASE_URL at whatever
 * serves the frontend; README.md in this folder has the details.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  ...(process.env.CI ? { workers: 2 } : {}),
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: process.env.CI ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'setup',
      testDir: './setup',
      testMatch: /.*\.setup\.ts/,
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Optional: use an installed Chrome instead of Playwright's Chromium.
        ...(process.env.E2E_CHROMIUM_PATH
          ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } }
          : {}),
      },
      dependencies: ['setup'],
    },
    {
      // The guided tour switches the `guided-tour` flag on, which offers the
      // tour to every user who has not answered it. It runs after the other
      // tests, so the offer never covers a page they are using.
      name: 'tour',
      testDir: './tour',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.E2E_CHROMIUM_PATH
          ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } }
          : {}),
      },
      dependencies: ['chromium'],
    },
  ],
});
