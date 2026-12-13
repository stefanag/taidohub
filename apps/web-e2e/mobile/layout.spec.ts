import { type Role, storageState } from '../fixtures/env.js';
import { measureMobileLayout } from '../fixtures/mobile.js';
import { expect, test } from '../fixtures/test.js';

import { KNOWN_ISSUES } from './known-issues.js';
import { MOBILE_PAGES } from './pages.js';

/**
 * Every page, on a phone: no sideways scrolling, tap targets of at least
 * 24 px, and no fields iOS zooms into. Pages still being fixed are listed in
 * known-issues.ts, and must match it exactly.
 */
for (const [who, pages] of Object.entries(MOBILE_PAGES)) {
  if (pages.length === 0) continue;
  test.describe(`as ${who}`, () => {
    test.use({
      storageState: who === 'public' ? { cookies: [], origins: [] } : storageState[who as Role],
    });

    for (const target of pages) {
      test(target.key, async ({ page }, testInfo) => {
        await page.goto(target.path());
        await expect(page.locator('main').first()).toBeVisible();
        await target.prepare?.(page);

        const report = await measureMobileLayout(page);
        await testInfo.attach('screenshot', {
          body: await page.screenshot(),
          contentType: 'image/png',
        });
        const project = testInfo.project.name as keyof typeof KNOWN_ISSUES;
        const known = KNOWN_ISSUES[project]?.[target.key] ?? [];
        expect(report.issues, report.details.join('\n')).toEqual(known);
      });
    }
  });
}
