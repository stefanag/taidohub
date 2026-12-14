import { Api } from '../fixtures/api.js';
import { BEHIND_CADDY, storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique, world } from '../fixtures/world.js';

import type { BrowserContext, Page } from '@playwright/test';

/**
 * The installable app (docs/superpowers/plans/2026-12-13-installable-app-and-offline-protocols.md):
 * the web app manifest, the service worker, a start without a network (stages 1 and 2) and
 * recording a grading protocol without one (stage 3).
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

test.describe('signed in, without a network', () => {
  // One at a time: they turn the global offline-protocols flag on and off.
  test.describe.configure({ mode: 'serial' });
  test.use({
    storageState: storageState.instructor,
    allowedConsoleError: /net::ERR_INTERNET_DISCONNECTED|Failed to fetch/,
  });

  // Only changes what the app does offline, so the other tests running
  // meanwhile are not affected.
  test.beforeAll(async () => {
    const api = await Api.as(storageState.sysadmin);
    try {
      await api.setFeatureFlag('offline-protocols', true);
    } finally {
      await api.dispose();
    }
  });

  test.afterAll(async () => {
    const api = await Api.as(storageState.sysadmin);
    try {
      await api.setFeatureFlag('offline-protocols', false);
    } finally {
      await api.dispose();
    }
  });

  /** Signs in online once, so the app has its shell, flags and session. */
  async function openOnlineThenGoOffline(page: Page, context: BrowserContext) {
    await page.goto('/dashboard');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('taidohub.offline.session') !== null))
      .toBe(true);
    // The cookie stays the only credential: no token on the device.
    expect(
      await page.evaluate(() => localStorage.getItem('taidohub.offline.session')),
    ).not.toContain('token');
    await context.setOffline(true);
  }

  test('opens the app with the last session; other pages say they need a network', async ({
    page,
    context,
  }) => {
    await openOnlineThenGoOffline(page, context);
    await page.reload();

    await expect(page.getByTestId('offline-status')).toHaveText('Offline');
    await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();
    await expect(
      page.getByText('This page needs a network connection.', { exact: false }),
    ).toBeVisible();
    // The sidebar still knows who is signed in.
    await expect(page.locator('div[data-side="left"]').getByText(/@example\.com/)).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByTestId('offline-status')).toHaveCount(0);
    await expect(page.getByTestId('app-offline')).toHaveCount(0);
  });

  test('opens a grading protocol page without a network', async ({ page, context }) => {
    await openOnlineThenGoOffline(page, context);
    // Stage 2 only lets the page open; its data comes with stage 3.
    await page.goto(
      '/gradings/00000000-0000-4000-8000-000000000001/enrolments/00000000-0000-4000-8000-000000000002/protocol',
    );
    await expect(page.getByTestId('offline-status')).toBeVisible();
    await expect(page.getByTestId('app-offline')).toHaveCount(0);
    await expect(page).toHaveURL(/\/protocol$/);
  });

  /** A grading today with the instructor as head examiner and the student enrolled. */
  async function gradingToday(): Promise<{ eventId: string; enrolmentId: string }> {
    const w = world();
    const api = await Api.as(storageState.sysadmin);
    try {
      const club = (await api.gradingOrganisers()).find((o) => o.id === w.club.id)!;
      const rank = club.ranks[4] ?? club.ranks[0]!;
      await api.appointExaminer(w.federation.id, w.users.instructor.id, rank.id);
      const event = await api.createGradingEvent({
        organisationId: w.club.id,
        date: new Date().toISOString().slice(0, 10),
        title: `E2E offline ${unique()}`,
        status: 'published',
        rankIds: [rank.id],
      });
      await api.setGradingExaminers(event.id, [{ userId: w.users.instructor.id, isHead: true }]);
      await api.enrolInGrading(event.id, w.users.student.id, rank.id);
      const detail = await api.gradingEvent(event.id);
      return {
        eventId: event.id,
        enrolmentId: detail.enrolments.find((e) => e.userId === w.users.student.id)!.id,
      };
    } finally {
      await api.dispose();
    }
  }

  /** Opens the grading with a network, which prepares it, then its protocol. */
  async function prepareAndOpen(page: Page, eventId: string, enrolmentId: string) {
    await page.goto('/dashboard');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.goto(`/gradings/${eventId}`);
    await expect(page.getByTestId('offline-readiness')).toContainText('Ready for offline use');
    await page.goto(`/gradings/${eventId}/enrolments/${enrolmentId}/protocol`);
    // Preparing started the examiner's protocol, so it opens for recording.
    await expect(page.getByTestId('record-protocol')).toBeVisible();
  }

  const scoreStatus = (page: Page) => page.getByTestId('protocol-score-bar').getByRole('status');

  test('records a protocol without a network, across a reload, and sends it after', async ({
    page,
    context,
  }) => {
    const { eventId, enrolmentId } = await gradingToday();
    await prepareAndOpen(page, eventId, enrolmentId);

    await context.setOffline(true);
    await page.locator('[data-checkpoint="kiso.rei.shui"]').click();
    await page.locator('[data-checkpoint="kihon.keri.bui"]').click();
    await page.getByLabel('Good points').fill('Strong kiai');
    await page.getByLabel('Bad points').click();
    await expect(page.getByTestId('protocol-score')).toHaveText('98');
    await expect(scoreStatus(page)).toHaveText('Offline – 3 changes waiting');
    await expect(page.getByTestId('protocol-offline')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark protocol done' })).toBeDisabled();

    // The app restarts without a network: the changes are still there.
    await page.reload();
    await expect(page.getByTestId('protocol-score')).toHaveText('98');
    await expect(page.locator('[data-checkpoint="kihon.keri.bui"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByLabel('Good points')).toHaveValue('Strong kiai');
    await expect(scoreStatus(page)).toHaveText('Offline – 3 changes waiting');
    await expect(page.getByTestId('offline-status')).toHaveText('Offline · 3 changes waiting');

    await context.setOffline(false);
    await expect(scoreStatus(page)).toHaveText('Saved');
    const api = await Api.as(storageState.instructor);
    try {
      const own = (await api.gradingProtocols(enrolmentId)).protocols.find(
        (p) => p.examinerUserId === world().users.instructor.id,
      )!;
      expect(own.marks.map((m) => m.checkpointKey).sort()).toEqual([
        'kihon.keri.bui',
        'kiso.rei.shui',
      ]);
      expect(own.goodPoints).toBe('Strong kiai');
    } finally {
      await api.dispose();
    }
  });

  test('keeps a change the server refuses, until the examiner discards it', async ({
    page,
    context,
  }) => {
    const { eventId, enrolmentId } = await gradingToday();
    await prepareAndOpen(page, eventId, enrolmentId);

    await context.setOffline(true);
    await page.locator('[data-checkpoint="kiso.rei.shui"]').click();
    await expect(scoreStatus(page)).toHaveText('Offline – 1 change waiting');
    // Meanwhile the protocol is marked done elsewhere, which locks it.
    const api = await Api.as(storageState.instructor);
    try {
      const own = (await api.gradingProtocols(enrolmentId)).protocols.find(
        (p) => p.examinerUserId === world().users.instructor.id,
      )!;
      await api.lockGradingProtocol(own.id);
    } finally {
      await api.dispose();
    }

    await context.setOffline(false);
    const refused = page.getByTestId('rejected-changes');
    await expect(refused).toContainText('1 change was refused by the server');
    await expect(page.getByTestId('rejected-status')).toHaveText('1 change refused');
    await page.reload();
    await expect(refused).toBeVisible();
    await refused.getByRole('button', { name: 'Discard' }).click();
    await expect(refused).toHaveCount(0);
    await expect(page.getByTestId('rejected-status')).toHaveCount(0);
  });
});
