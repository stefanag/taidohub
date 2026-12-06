import { BEHIND_CADDY } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

import type { Locator, Page } from '@playwright/test';

/**
 * Pages anyone can open. The shared fixture already fails a test on any CSP
 * violation or browser error, so loading each page is a check in itself.
 *
 * Tagged @smoke: read-only and signed out, so they also run against staging
 * after each deploy (the `smoke` job in .github/workflows/deploy.yml).
 */
const PAGES: { path: string; shows: (page: Page) => Locator }[] = [
  { path: '/login', shows: (page) => page.getByRole('button', { name: 'Sign in', exact: true }) },
  // Whether the form or "not open yet" shows depends on a feature flag; the heading is always there.
  { path: '/register', shows: (page) => page.getByRole('heading', { name: 'Create an account' }) },
  { path: '/forgot-password', shows: (page) => page.getByRole('button', { name: 'Send link' }) },
];

for (const { path, shows } of PAGES) {
  test(`${path} renders without browser errors`, { tag: '@smoke' }, async ({ page }) => {
    await page.goto(path);
    await expect(shows(page)).toBeVisible();
  });
}

test.describe('security headers', { tag: '@smoke' }, () => {
  test.skip(!BEHIND_CADDY, 'Only the production Caddyfile sets these (E2E_BEHIND_CADDY=true).');

  test('the SPA is served with the Caddyfile security headers', async ({ request }) => {
    const res = await request.get('/login');
    expect(res.status()).toBe(200);

    const headers = res.headers();
    const csp = headers['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['cross-origin-opener-policy']).toBe('same-origin');
  });

  test('the API keeps the headers helmet sets instead of the SPA policy', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
    // The SPA policy's img-src is only added by the Caddyfile's frontend block.
    expect(res.headers()['content-security-policy'] ?? '').not.toContain('blob: https:');
  });
});
