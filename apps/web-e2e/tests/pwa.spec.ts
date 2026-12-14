import { BEHIND_CADDY } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * The installable app (docs/superpowers/plans/2026-12-13-installable-app-and-offline-protocols.md):
 * the web app manifest, the service worker, and a signed-out start without a network. The
 * signed-in offline tests turn a global flag on, so they run in their own project
 * (`offline/`), after the others.
 */
test.use({ serviceWorkers: 'allow' });

test.describe('installable app', () => {
  test('serves a web app manifest with its icons', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as {
      name: string;
      start_url: string;
      display: string;
      icons: { src: string; sizes: string; purpose?: string }[];
    };
    expect(manifest.name).toBe('TaidoHub');
    expect(manifest.start_url).toBe('/dashboard');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.map((i) => i.sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    );
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons) {
      const img = await request.get(icon.src);
      expect(img.status(), icon.src).toBe(200);
      expect(img.headers()['content-type']).toBe('image/png');
    }
  });

  test('Caddy never lets a browser keep an old service worker', async ({ request }) => {
    test.skip(!BEHIND_CADDY, 'Only the production Caddyfile sets these (E2E_BEHIND_CADDY=true).');
    for (const path of ['/sw.js', '/registerSW.js', '/manifest.webmanifest']) {
      const res = await request.get(path);
      expect(res.headers()['cache-control'], path).toBe('no-cache');
    }
    const manifest = await request.get('/manifest.webmanifest');
    expect(manifest.headers()['content-type']).toContain('application/manifest+json');
  });

  test.describe('without a network', () => {
    // Going offline on purpose: the app's requests fail, and Chrome logs each.
    test.use({ allowedConsoleError: /net::ERR_INTERNET_DISCONNECTED|Failed to fetch/ });

    test('starts from the cache and says it is offline', async ({ page, context }) => {
      await page.goto('/login');
      const support = await page.evaluate(() => ({
        secure: isSecureContext,
        serviceWorker: 'serviceWorker' in navigator,
      }));
      expect(support, 'a secure context with service workers').toEqual({
        secure: true,
        serviceWorker: true,
      });
      await expect
        .poll(() =>
          page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
        )
        .toBe(1);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      // The first load installs the worker; the next one is served by it.
      await page.reload();
      await expect
        .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
        .toBe(true);

      await context.setOffline(true);
      await page.reload();
      await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();

      // Back online, the app carries on by itself.
      await context.setOffline(false);
      await expect(page.getByTestId('app-offline')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    });
  });
});
