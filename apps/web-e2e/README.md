# web-e2e: browser tests for the web interface

Playwright tests that drive the real SPA against the real backend and
database. The plan and the reasoning behind it are in
`docs/superpowers/plans/2026-12-05-playwright-web-e2e.md`.

## How CI runs them

The `web-e2e` job in `.github/workflows/ci.yml` builds the backend and the
frontend, migrates and seeds a Postgres 18 service container, starts the
backend on :3001 and serves the frontend build through the **production
`deploy/hetzner/Caddyfile`** in the `caddy:2` image on :8080. A Caddyfile
that fails to load, or a missing security header, fails the PR.

## Running locally

You need a seeded database, the backend and something serving the frontend.
The closest match to CI is the built stack behind Caddy:

```bash
# 1. Database: migrate and seed a scratch database (never SEED_CLUB_MEMBERS=true here).
pnpm --filter @repo/contracts build && pnpm --filter backend build
pnpm --filter backend db:migrate
SYSADMIN_EMAIL=e2e-sysadmin@example.com SYSADMIN_PASSWORD=e2e-sysadmin-password \
  SEED_CLUB_MEMBERS=false node apps/backend/dist/src/infrastructure/database/seed.js

# 2. Backend on :3001, with BETTER_AUTH_URL / WEB_ORIGIN / WEB_APP_URL = http://localhost:8080
#    and NODE_ENV=test (plain-HTTP cookies). No mail provider: e-mails go to the log.
#    Uploaded files go to ./uploads, which Caddy serves at /files/*.
mkdir -p uploads/public uploads/private
UPLOAD_DIR="$PWD/uploads" node apps/backend/dist/src/main.js > backend.log 2>&1

# 3. Frontend through Caddy on :8080 (Docker).
VITE_API_URL=http://localhost:8080 pnpm --filter frontend build
docker run --rm --network host --add-host app:127.0.0.1 \
  -e SITE_DOMAIN=:8080 -e ACME_EMAIL=e2e@example.com \
  -v "$PWD/deploy/hetzner/Caddyfile:/etc/caddy/Caddyfile:ro" \
  -v "$PWD/apps/frontend/dist:/srv:ro" -v "$PWD/uploads:/uploads:ro" caddy:2

# 4. Tests.
pnpm --filter web-e2e exec playwright install chromium   # once
E2E_BASE_URL=http://localhost:8080 E2E_API_URL=http://localhost:8080 E2E_BEHIND_CADDY=true \
E2E_SYSADMIN_EMAIL=e2e-sysadmin@example.com E2E_SYSADMIN_PASSWORD=e2e-sysadmin-password \
E2E_BACKEND_LOG="$PWD/backend.log" pnpm --filter web-e2e test:web
```

Against `pnpm dev` instead, leave `E2E_BASE_URL` (`:5173`) and `E2E_API_URL`
(`:3001`) at their defaults and drop `E2E_BEHIND_CADDY`. The security-header
tests are then skipped.

| Variable                                      | Default                 | Meaning                                                          |
| --------------------------------------------- | ----------------------- | ---------------------------------------------------------------- |
| `E2E_BASE_URL`                                | `http://localhost:5173` | Where the SPA is served                                          |
| `E2E_API_URL`                                 | `http://localhost:3001` | Where the API answers (same as the SPA behind Caddy)             |
| `E2E_BEHIND_CADDY`                            | unset                   | `true` runs the security-header checks                           |
| `E2E_SYSADMIN_EMAIL`, `E2E_SYSADMIN_PASSWORD` | none                    | The sysadmin the seed created                                    |
| `E2E_BACKEND_LOG`                             | none                    | File the backend's output goes to; e-mail links are read from it |
| `E2E_CHROMIUM_PATH`                           | unset                   | Use an installed Chrome/Chromium instead of Playwright's         |

`pnpm --filter web-e2e test:web:ui` opens Playwright's UI mode;
`pnpm --filter web-e2e report` opens the last HTML report.

## Writing tests

- Import `test` and `expect` from `fixtures/test.ts`, never from
  `@playwright/test` directly: the fixture fails a test on any CSP violation,
  page error, `console.error` or API 5xx, and sets the UI language to English.
  A test that takes the network away on purpose names the one console error
  it expects with `test.use({ allowedConsoleError: /…/ })`.
- Service workers are blocked in every test (`serviceWorkers: 'block'` in
  `playwright.config.ts`) except `tests/pwa.spec.ts` and `offline/`, which
  test the installed app's worker.
- A test that switches a feature flag every user sees on runs in its own
  project after the others, never beside them: `tour/` (`guided-tour`) and
  then `offline/` (`offline-protocols`, which also changes what a grading
  page does with a network).
- Find elements by role and accessible name (`getByRole`, `getByLabel`) and
  assert English text from `en.json`. Avoid CSS selectors and `data-testid`.
- Create the data a test needs through `fixtures/api.ts` (typed with
  `@repo/contracts`), give it a unique name, and delete it afterwards. Never
  depend on data another test created.
- Signed-in tests use `test.use({ storageState: storageState.<role> })`. The
  `setup` project creates this run's users (`fixtures/world.ts`: orgadmin,
  instructor and student in a club created for the run, a student in a second
  run club,
  and a user for the language test) and saves their sessions. Create every
  user that tests share in setup, before any test publishes a legal text, so
  setting a password never races a publish.
- Links from e-mails (verification, invitation, password reset) come from
  `emailLink()` in `fixtures/email.ts`.
- Registration allows five attempts per IP address an hour; restart the
  backend to reset it when rerunning locally.
- `expectAccessible(page, testInfo, label)` from `fixtures/a11y.ts` runs axe
  (WCAG 2.1 A/AA) and fails on serious or critical findings. Add a page to
  `tests/accessibility.spec.ts` when you add a new area.
- The `mobile-390` and `mobile-320` projects (`mobile/`) open every page in
  `mobile/pages.ts` at phone width and check for sideways scrolling, tap
  targets under 24 px (axe `target-size`) and fields under 16 px, which iOS
  zooms into. Pages still being fixed are listed in `mobile/known-issues.ts`
  and must match it exactly: remove an entry when you fix it, and never add
  one for a new page. Add a page to `mobile/pages.ts` when you add a route.
- Tag a test `{ tag: '@smoke' }` only if it is signed out and read-only: the
  `smoke` job in `.github/workflows/deploy.yml` runs those against staging
  after each deploy (`--project=chromium --no-deps --grep @smoke`).
- Use web-first assertions (`await expect(locator).toBeVisible()`), never
  fixed waits.
