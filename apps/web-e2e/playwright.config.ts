import { defineConfig, devices } from '@playwright/test';

import { BASE_URL } from './fixtures/env.js';

/**
 * Browser tests against a running TaidoHub stack. In CI the SPA is served by
 * the production Caddyfile in front of the built backend (see the `web-e2e`
 * job in .github/workflows/ci.yml). Locally, point E2E_BASE_URL at whatever
 * serves the frontend; README.md in this folder has the details.
 */
// Optional: use an installed Chrome instead of Playwright's Chromium.
const chromiumPath = process.env.E2E_CHROMIUM_PATH
  ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } }
  : {};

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
    // The installed app's service worker caches the app. Tests see the
    // network as it is; tests/pwa.spec.ts allows the worker to test it.
    serviceWorkers: 'block',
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
      // Data for the mobile tests: a grading with an enrolment. After the
      // desktop tests, so it never changes what they set up.
      name: 'mobile-setup',
      testDir: './mobile',
      testMatch: /.*\.setup\.ts/,
      dependencies: ['chromium'],
    },
    {
      // Every page on a phone, and on the narrowest screen WCAG 1.4.10
      // (Reflow) asks for. Chromium with a phone's viewport, touch and user
      // agent: CI installs Chromium only.
      name: 'mobile-390',
      testDir: './mobile',
      testMatch: /.*\.spec\.ts/,
      use: { ...devices['iPhone 13'], browserName: 'chromium', ...chromiumPath },
      dependencies: ['mobile-setup'],
    },
    {
      name: 'mobile-320',
      testDir: './mobile',
      testMatch: /.*\.spec\.ts/,
      use: {
        ...devices['iPhone SE'],
        viewport: { width: 320, height: 640 },
        browserName: 'chromium',
        ...chromiumPath,
      },
      dependencies: ['mobile-setup'],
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
      dependencies: ['chromium', 'mobile-390', 'mobile-320'],
    },
    {
      // Offline protocols switch the `offline-protocols` flag on, which also
      // changes what a grading page does with a network (it prepares the
      // grading and starts the examiner's protocols). They run last, after
      // the tour, so no other test sees the flag on.
      name: 'offline',
      testDir: './offline',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.E2E_CHROMIUM_PATH
          ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } }
          : {}),
      },
      dependencies: ['tour'],
    },
  ],
});
