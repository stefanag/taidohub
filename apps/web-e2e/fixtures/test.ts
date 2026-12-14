import { test as base, expect } from '@playwright/test';

/**
 * Console errors that are expected and say nothing about a bug. Keep this
 * list short and say why each entry is here.
 */
const ALLOWED_CONSOLE_ERRORS: RegExp[] = [
  // Chrome logs every 4xx/5xx response this way. Negative tests (a wrong
  // password, a signed-out request) cause 4xx on purpose; 5xx responses are
  // caught separately by the `serverErrors` check below.
  /^Failed to load resource: the server responded with a status of 4\d\d/,
];

type Options = {
  /** UI language set before the app loads; tests assert English text from en.json. */
  uiLanguage: 'en' | 'sv' | 'fi';
  /**
   * One more console error a test expects, on top of ALLOWED_CONSOLE_ERRORS.
   * For a test that takes the network away on purpose; say why at the `test.use`.
   */
  allowedConsoleError: RegExp | null;
};

type Fixtures = {
  /** Runs for every test: fails it on CSP violations, page errors, console errors and API 5xx. */
  browserGuards: void;
};

export const test = base.extend<Options & Fixtures>({
  uiLanguage: ['en', { option: true }],
  allowedConsoleError: [null, { option: true }],

  browserGuards: [
    async ({ page, uiLanguage, allowedConsoleError }, use) => {
      const problems: string[] = [];

      await page.addInitScript((lng) => {
        try {
          localStorage.setItem('i18nextLng', lng);
        } catch {
          // Storage can be unavailable on some pages; the cookie still applies.
        }
        document.addEventListener('securitypolicyviolation', (e) => {
          console.error(
            `[csp] ${e.effectiveDirective} blocked ${e.blockedURI || 'inline'} at ${e.sourceFile}:${e.lineNumber}`,
          );
        });
      }, uiLanguage);

      page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        if (ALLOWED_CONSOLE_ERRORS.some((re) => re.test(text))) return;
        if (allowedConsoleError?.test(text)) return;
        problems.push(`console.error: ${text}`);
      });
      page.on('response', (res) => {
        if (res.status() >= 500) problems.push(`server error: ${res.status()} ${res.url()}`);
      });

      await use();

      expect(problems, 'errors in the browser during this test').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
