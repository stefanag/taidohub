# Playwright end-to-end tests for the web interface: proposal

> **Status today (2026-12-07):** Phases 0–2 shipped (PR #127, #129, #130). This document is history:
> where it disagrees with the code or [`docs/architecture.md`](../../architecture.md), those win.

Status: **decided 2026-12-05; phases 0, 1 and 2 implemented** (see "Decisions" and the "as built" sections).

## Why

Today the web interface is tested in three layers, and none of them sees the whole system:

| Layer           | Tool                                          | What it misses                                        |
| --------------- | --------------------------------------------- | ----------------------------------------------------- |
| Component tests | Vitest + Testing Library, API mocked with MSW | Real backend, real routing, real cookies, the browser |
| Backend e2e     | Vitest + supertest against Postgres           | The SPA entirely                                      |
| Storybook       | Visual review, built in CI                    | Data, navigation, authorization                       |

Recent problems that a browser test against the real stack would have caught, or proved absent:

- **CSP (PR #125).** The Content-Security-Policy was checked by hand in headless Chrome. A
  Playwright fixture that fails on any `securitypolicyviolation` event would guard it permanently,
  and running the real `Caddyfile` in CI would catch a syntax error before deploy.
- **Age groups (PR #123).** The "Krav efter ålder" panel only renders when both a requirement set
  and a kyu/dan rank are selected. Whether it appears was settled by clicking through staging. A
  test would have recorded the expected flow.
- **Cross-cutting flows** (invitation → Google or password → legal acceptance → dashboard;
  self-registration → email verification → club join request → approval) span several modules and
  pages. Unit tests cover the pieces, not the sequence.

## Proposal in one paragraph

Add a new workspace, `apps/web-e2e`, using `@playwright/test` with Chromium only. In CI a new job
builds the contracts, backend and frontend, starts Postgres (service container, PostgreSQL 18 as
elsewhere), migrates and seeds it, starts the built backend, and serves the built SPA **through the
real `deploy/hetzner/Caddyfile`** (official `caddy` Docker image) so security headers and routing are
exactly production's. Tests sign in through the real better-auth endpoints, create their own data
through the public API, and drive the UI by accessible role and name. A shared fixture fails a test
on any CSP violation, uncaught page error or `console.error`. Phase 1 is a small smoke suite
(about ten tests) covering the flows above; it grows with features.

## Decisions

Proposed defaults are marked **(proposed)**.

1. **New dependency.** `@playwright/test` (dev only, in `apps/web-e2e`), and in CI the Chromium
   browser via `playwright install --with-deps chromium` plus the `caddy:2` Docker image.
   Optional: `@axe-core/playwright` for accessibility checks (see 6).
2. **When it runs.** (a) Every PR, as a required check **(proposed)**; (b) only on `main` and
   nightly; (c) manually. Expected runtime for phase 1: about 4–6 minutes including builds.
3. **Browsers.** Chromium only **(proposed)**. Firefox/WebKit can be added as extra projects later
   if users report browser-specific issues.
4. **Where it serves the SPA from.** Real Caddy in Docker with the production `Caddyfile`
   **(proposed)**, or `vite preview` (simpler, but no CSP/headers and no Caddyfile check).
5. **Staging smoke.** A separate, read-only run against `staging.taidohub.se` after each staging
   deploy: the login page loads, security headers present, no CSP violations. No sign-in, no
   writes, no real accounts. Proposed for phase 2, not now.
6. **Accessibility.** Run axe on each page visited in the smoke suite and fail on serious/critical
   violations (needs `@axe-core/playwright`). Proposed for phase 2.

### Recorded answers (2026-12-05)

1. `@playwright/test` and the `caddy:2` image are approved. `@axe-core/playwright` is not, until phase 2.
2. Runs on every PR, as a required check.
3. Chromium only.
4. Real Caddy with the production `Caddyfile`.
5. Phase 2 (staging smoke, axe) waits until phases 0–1 are done.

## Phase 0 as built

Differences from the sections below, decided while building:

- Seeding is a CI step (`node apps/backend/dist/src/infrastructure/database/seed.js`), not
  Playwright global setup, so the test runner never needs database credentials.
- The script is `test:web` (not part of `pnpm test`, which needs no database or Docker); there is no
  turbo task for it.
- Phase 0 needs only the sysadmin role; the other roles are added to `setup/auth.setup.ts` with the
  first test that needs them. Feature flags are likewise enabled when a test first needs one.
- The age-group test creates its own requirement sets through the API and deletes them afterwards,
  so it never edits the seeded sets. Mon ranks exist only in an organisation's own ladder, so the
  mon case uses a set for that organisation.

## Phase 1 as built

- One PR for all seven remaining specs instead of one per two or three: they share the setup and
  fixtures, and PRs are not stacked.
- Tests 2 and 6 are one spec (`self-registration-and-join`): the registrant is the person who then
  asks to join. Tests 3 and 4 are one spec (`invitation-and-legal`).
- Test 4 as planned ("asked to accept on the next visit") describes a gate that doesn't exist yet;
  legal texts are accepted on the set-password and registration pages. The spec checks the
  set-password page: the published platform terms are listed and must be accepted. A re-acceptance
  test follows when that gate is built.
- Setup uses the seeded clubs Test Club (TESTCL) and Strömstad Sensu Dojo (SENSU) instead of
  creating a club: creating an organisation over HTTP answered 500 (fixed in #128). Setup can create
  its own club once that is merged.
- Users that tests share are all created in setup, and creating one accepts whatever platform texts
  are published, so a test publishing new terms never breaks another test's sign-in.

## Phase 2 as built

Decided 2026-12-05: `@axe-core/playwright` approved; serious and critical violations fail.

- `fixtures/a11y.ts` runs axe (WCAG 2.1 A/AA) and fails on serious/critical findings; the full
  result is attached to the report. `tests/accessibility.spec.ts` checks the main page of each area
  as each role sees it (19 pages).
- The first run found only colour contrast and label problems, fixed in the same PR:
  - the sidebar's active item (gold on `primary`, 4.2:1) now sits on a new `primary-strong`
    (`#26508c`, 5.2:1);
  - `muted-foreground` darkened from 46.9% to 42% lightness (4.4:1 → 5.3:1 on `surface`);
  - `destructive` uses the `error` red (`#ba1a1a`) instead of shadcn's `#ef4444` (3.6:1);
  - the login page's language switcher used the gold `onDark` variant on a light panel (1.4:1);
  - the profile form's date pickers had an `aria-label` that didn't contain their visible text
    (WCAG 2.5.3); the `<Label htmlFor>` already names them.
- Staging smoke: the signed-out, read-only tests are tagged `@smoke` (public pages, security
  headers, the signed-out accessibility checks). The `smoke` job in `deploy.yml` runs them against
  `SITE_URL` after every staging deploy, with `--no-deps`, so nothing signs in or writes.
- Setup now creates the run's two clubs itself (under the seeded Test National Federation), now that
  #128 fixed organisation writes over HTTP.

## Layout

```
apps/web-e2e/
  package.json            # @playwright/test; scripts: test, test:ui, report
  playwright.config.ts    # baseURL, projects: setup → chromium, trace on first retry
  tsconfig.json
  global-setup.ts         # migrate, seed, enable feature flags, create role users
  fixtures/
    test.ts               # extends `test`: guards (CSP, page errors, console.error), api client, i18n
    api.ts                # typed API helpers; responses parsed with @repo/contracts schemas
    users.ts              # role users and their storageState files
    email.ts              # reads links from the backend's console email log
  tests/
    auth.spec.ts
    self-registration.spec.ts
    invitation.spec.ts
    legal.spec.ts
    rank-requirements-age-groups.spec.ts
    club-join-requests.spec.ts
    training-log.spec.ts
    public-pages.spec.ts
```

A separate workspace, not `apps/frontend`:

- Steiger and the FSD layer rules stay about the app, not the tests.
- The frontend's Vitest config doesn't pick up `*.spec.ts` meant for Playwright.
- `turbo` can depend on `frontend#build` and `backend#build` explicitly.

The workspace imports `@repo/contracts` only (Hard Rule 4: no hand-written DTOs). It never imports
from `apps/frontend/src` or `apps/backend/src`.

## How the stack runs

### CI job `web-e2e`

```yaml
web-e2e:
  runs-on: ubuntu-latest
  services:
    postgres: { image: postgres:18-alpine, ... } # same as backend-e2e
  env:
    DATABASE_URL / DIRECT_URL: postgresql://postgres:postgres@localhost:5432/app_test
    BETTER_AUTH_URL: http://localhost:8080
    WEB_ORIGIN: http://localhost:8080
    WEB_APP_URL: http://localhost:8080
    BETTER_AUTH_SECRET: <test-only value, as backend-e2e>
    NODE_ENV: test
  steps:
    - pnpm install --frozen-lockfile
    - pnpm --filter @repo/contracts build
    - pnpm --filter backend build && pnpm --filter backend db:migrate
    - VITE_API_URL=http://localhost:8080 pnpm --filter frontend build
    - pnpm --filter web-e2e exec playwright install --with-deps chromium
    - node apps/backend/dist/src/main.js > backend.log & # port 3001
    - docker run -d --network host --add-host app:127.0.0.1 \
      -e SITE_DOMAIN=:8080 \
      -v $PWD/deploy/hetzner/Caddyfile:/etc/caddy/Caddyfile:ro \
      -v $PWD/apps/frontend/dist:/srv:ro caddy:2
    - pnpm --filter web-e2e test
    - upload playwright-report/ and traces (on failure)
```

- `SITE_DOMAIN=:8080` makes Caddy serve plain HTTP on port 8080 with no certificate. The
  `Caddyfile` itself is unchanged; if it has a syntax error, this step fails in the PR rather than
  on staging.
- `reverse_proxy app:3001` resolves through `--add-host`, so `/api/*` reaches the backend
  exactly as in production.
- HSTS is sent but ignored on `http://localhost`.
- No secret from `/opt/taidohub/.env` or a real service is used. The backend runs with the
  console email transport, and Google sign-in is not configured (its button is tested only for
  presence).

### Locally

`pnpm --filter web-e2e test` assumes `pnpm dev` (or the built stack) is running, controlled by
`E2E_BASE_URL` (default `http://localhost:5173`, the Vite dev server) and `E2E_API_URL` (default
`http://localhost:3001`, the backend the dev server calls through `VITE_API_URL`). In CI both are
`http://localhost:8080`. The CSP
guard is skipped when the response has no CSP header, so dev mode still works.
`pnpm --filter web-e2e test:ui` opens Playwright's UI mode.

## Test data

- **Global setup** runs the existing seeders (sysadmin, belt catalog, organisations) with
  `SEED_CLUB_MEMBERS=false`. The club roster with real names never enters this pipeline.
- **Role users.** The setup project creates one user per role through the API (sysadmin from the
  seed; orgadmin, instructor and student in a test club via invitation), signs each in through
  `/api/auth/sign-in/email`, and saves `storageState` files. Tests pick a role with
  `test.use({ storageState: users.instructor })`.
- **Per-test data** is created through the API in the test's own setup, with unique names
  (`E2E <test id> <timestamp>`), and never depends on data from another test. Tests can run in
  parallel workers.
- **Feature flags** used by the tested features (`grading-readiness`, `training-log`,
  `club-join-requests`, `self-test`, …) are enabled through the feature-flags API in global setup.
- **Email links** (verification, invitation, password reset) are read from the backend log, where
  the console email service already prints `[email] <kind> to=<address> url=<link>`. No test-only
  endpoint is added to the backend.

## Writing tests

- **Selectors:** `getByRole`, `getByLabel` and `getByText` with accessible names, so tests also
  push the UI toward being accessible. `data-testid` only where no accessible name exists (none
  today).
- **Language:** tests set `i18nextLng=en` (localStorage and cookie) in the fixture and assert
  English text. The text comes from `en.json`, so a translation change in sv/fi never breaks a test.
  One test per locale checks that switching language works.
- **Waiting:** web-first assertions (`await expect(locator).toBeVisible()`), never fixed sleeps.
- **Guards in the shared fixture:** the test fails on any `securitypolicyviolation` event (listener
  added with `page.addInitScript`), any `pageerror`, and any `console.error` not on a short,
  commented allow-list.
- **Failure artefacts:** trace on first retry, screenshot and video on failure, HTML report uploaded
  by CI. `retries: 1` in CI, `0` locally; a test that only passes on retry is reported as flaky.

## Phase 1 test catalogue

| #   | Spec                           | Flow                                                                                                                                                                    |
| --- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `auth`                         | Password sign-in → dashboard; sign out; wrong password shows an error; signed-out deep link redirects to login and back                                                 |
| 2   | `self-registration`            | Register → verification email link → sign in → legal acceptance → dashboard                                                                                             |
| 3   | `invitation`                   | Orgadmin invites → link from the email log → set password → legal acceptance → member of the club                                                                       |
| 4   | `legal`                        | Sysadmin publishes a new terms version → member is asked to accept on next visit; public `/legal/platform/cookies` renders without sign-in                              |
| 5   | `rank-requirements-age-groups` | Pick set and 1st Kyu → "Requirements by age" panel visible → add group 13–15 → tab appears → change a requirement → save → reload shows it; panel absent for a mon rank |
| 6   | `club-join-requests`           | User without a club requests to join → instructor sees the request → approves → user is a member                                                                        |
| 7   | `training-log`                 | Student adds an entry → listed → edits → deletes                                                                                                                        |
| 8   | `public-pages`                 | Login, register and legal pages: no CSP violations, security headers present (`X-Frame-Options`, `X-Content-Type-Options`, CSP with `frame-ancestors 'none'`)           |
| 9   | `authorization`                | Student cannot reach `/admin/*` (redirect or "not allowed"); instructor sees only their club                                                                            |
| 10  | `i18n`                         | Switching to Svenska and Suomi changes the navigation labels and persists on reload                                                                                     |

Each new feature then adds its own happy-path spec, as `.spec.ts` and `.e2e.spec.ts` are added today.

## Changes to repository rules

- `CLAUDE.md`, Definition of Done: "`pnpm --filter web-e2e test` passes if `apps/frontend` or
  `deploy/hetzner/Caddyfile` changed", and a line under Testing describing the workspace.
- `.claude/skills/ci-verify/`: add the `web-e2e` job so the local gate keeps mirroring CI.
- `turbo.json`: a `test:web` task depending on `frontend#build` and `backend#build`, not part of
  `pnpm test` (it needs Postgres and Docker).

## Phases

- **Phase 0 (one PR):** workspace, config, fixtures and guards, CI job, tests 1, 5 and 8. This
  proves the pipeline end to end, including the Caddyfile check.
- **Phase 1:** the remaining catalogue tests, one PR per two or three specs.
- **Phase 2 (after a decision):** axe accessibility checks; read-only staging smoke after deploy.

## Risks

- **Flakiness.** Mitigated by web-first assertions, per-test data, no shared state, and traces.
  A flaky test is fixed or quarantined (`test.fixme` with an issue), not retried silently.
- **CI time.** About 4–6 minutes, run in parallel with the existing jobs. Builds could later be
  shared with `build-test` through artefacts.
- **Maintenance.** Role-based selectors and English text from `en.json` keep tests stable through
  restyling and translation edits. A test that breaks because the UI changed on purpose is updated in
  the same PR.
