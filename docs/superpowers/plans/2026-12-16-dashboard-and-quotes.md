# Dashboard and Quotes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

Status: **agreed** 2026-12-16 (decisions 1–11). Two PRs: quotes first, then the dashboard.
§2 must be answered before stage 1 starts.

**Goal:** a fresher dashboard for signed-in users, about the user's own status and progress, and,
for instructors and organisation admins, what needs their attention. It has three parts:

- a status card for the current rank, with the rank's own picture from the belt catalog;
- a card with a randomly chosen quote, which clubs manage themselves;
- an "Att hantera" (needs attention) section for staff.

**Architecture:**

- **New `quotes` backend module**, with:
  - a `quotes` table, scoped to an organisation, or system-wide when `organisation_id` is null;
  - CASL rules through an ability contributor;
  - private background pictures through the `files` module (new purpose `quote-background`).
- **New `dashboard` backend module**, with one read endpoint that collects counts from other
  modules' exported services.
- **Frontend:**
  - new `entities/quote`;
  - features for quote management and the quote card;
  - a status card widget and an attention widget;
  - a rebuilt `pages/dashboard`;
  - two quote pages (club and system).

**Tech Stack:** NestJS 11, Drizzle, CASL, `@repo/contracts` (Zod), React 19, TanStack Query,
Tailwind 4, FSD, Playwright with axe. No new dependency.

**Spec:** the design canvas "Taidohub dashboard – förslag" (claude.ai artifact
`MfSxpMTM62X2pHBXJSGWp9`, 2026-12-16). It has three artboards: desktop overview, phone overview,
and the club quote page. It builds on the user's rank-card mock-up and the enso SVG the user
supplied.

## 1. Decisions (agreed)

1. **Who manages a club's quotes:** the club's orgadmins and instructors.
2. **Standard quotes:** system-wide quotes (`organisation_id` null) are managed by sysadmin only,
   and shown to users without a club.
3. **Language:** one quote per language. Each quote has `lang` (`sv` | `en` | `fi`); the dashboard
   shows quotes in the user's language.
4. **Backgrounds:** a quote's own picture is visible to signed-in users only, so it is a _private_
   file. Without a picture, the quote chooses between a gradient and the standard picture.
5. **Standard picture:** the enso circle the user supplied (`noun_Enso_4015928.svg`), drawn in gold
   on dark navy.
6. **Belt picture in the status card:** the rank's own uploaded picture from the belt catalog
   (`BeltRank.imageUrl`, PR #170). When the rank has none, the belt is drawn in the rank's colour
   with the existing belt graphic.

## 2. Decisions on the open questions (agreed 2026-12-16)

7. **Club with no quote in the user's language:** show the system standard quotes in that
   language.
8. **Which club for a user in several clubs:** the club of the user's most recently updated
   `student` membership (the requirement-resolution rule in `taido-domain`); an instructor or
   orgadmin without one uses their first club membership.
9. **Rollout:** no feature flag. The new dashboard replaces the current one directly.
10. **Enso picture:** public domain, so no licence issue; it ships as the standard background.
11. **Standard quotes at launch:** three Japanese proverbs (七転び八起き, 継続は力なり, 初心忘る
    べからず) with their Japanese text, in sv, en and fi.

## 3. Global constraints

- Hard Rules 1–9 of `CLAUDE.md` apply. In particular:
  - repositories are the only Drizzle users;
  - CASL rules come from a contributor, with the service-level instance check for organisation
    scope;
  - every DTO lives in `@repo/contracts`;
  - every new string goes in en, sv and fi;
  - migrations come only from `db:generate`.
- New modules start from the `add-module` skill; new slices from `add-fsd-slice`.
- Every new table and column is classified in `copy-policy.ts`:
  - `quotes`: every column `keep`. A quote's text is club content, not personal data, and
    `created_by_user_id` points at a user that the copy pseudonymises anyway.
  - A pseudonymised copy carries no private files, so a quote's background reads 404 there. The
    card then falls back to the quote's fallback background (an `<img onError>` fallback).
- The status card reads the current rank from `useNextRank`, the grading history (existing). It
  must not add a second source of truth for "current rank".
- The attention endpoint returns **counts and links only**, never names or personal data. Each
  count is computed with the user's own CASL ability, so it never counts what the user may not
  open.
- `/api/files/:id` for `quote-background` files: `canRead` = any signed-in user. The session is
  already required, which matches decision 4.
- Each stage is its own PR from `main`, through the full `ci-verify` gate.

## 4. File map

### Contracts (`packages/contracts`)

- `src/quotes.ts` (new):
  - `QuoteSchema`, with these fields:
    - `id`, `organisationId` (nullable), `lang`, `text`, `originalText` (nullable);
    - `source` (nullable), `background` (`{ kind: 'image', url } | { kind: 'gradient' } | {
kind: 'standard' }`), `createdAt`, `updatedAt`.
  - `CreateQuoteSchema`, `UpdateQuoteSchema`, `QuoteListQuerySchema` (`organisationId` | `system`,
    `lang`), `RandomQuoteQuerySchema` (`lang`).
- `src/dashboard.ts` (new): `AttentionSummarySchema`. A list of `{ kind, count, href }`:
  - `kind` ∈ `joinRequests` | `pendingOperations` | `protocolsToApprove` | `conditionsToFollowUp`
    | `upcomingGradingEnrolments`.
- `src/files.ts`: add the purpose `quote-background` (private; PNG, JPEG or WebP; 2 MB).
- `src/routes.ts`: `QuotesRoutes`, `DashboardRoutes`.
- `src/casl.ts`: subject `Quote`.
- `src/errors.ts`: none expected. Existing codes cover the failures.
- Tests: `__tests__/quotes.test.ts` and `__tests__/dashboard.test.ts` (examples round-trip).

### Backend (`apps/backend`)

- **Schema:**
  - `infrastructure/database/schema/quotes.ts` (new): `quotes`, with these columns:
    - `organisation_id` FK, nullable;
    - `lang`, `text`, `original_text`, `source`;
    - `background_file_id` FK → `stored_files`, `on delete set null`;
    - `fallback_background` (`gradient` | `standard`);
    - `created_by_user_id`, timestamps.
    - Index on `(organisation_id, lang)`.
  - Add `quotes.ts` to the platform area in `info-model/areas.ts`.
- **Migration:** generated: the table.
- **`modules/quotes/`** (new): repository, service, controller, abilities, module, and specs for
  each.
  - The service decides the club (decision 8) and picks a random quote: club quotes in `lang`, else
    system quotes in `lang` (decision 7).
  - It also sets and removes a background through `FilesService.store` and `remove`, in the
    pattern of `BeltRanksService.setImage`.
- **`modules/quotes/quotes.abilities.ts`** sets these rules:
  - `read Quote`: any signed-in user (the random pick and the lists are scoped in the service);
  - `manage Quote` with `{ organisationId: m.organisationId }`: each `orgadmin` or `instructor`
    membership;
  - `manage Quote`: sysadmin, including `organisationId: null`.
- **`modules/files/file-purposes.ts`**: the `quote-background` read rule (any signed-in user).
- **`modules/dashboard/`** (new): `DashboardService.attention(user)`.
  - It calls the exported services of `club-join-requests`, `pending-operations` and
    `grading-events` (protocols to approve as head examiner, conditions to follow up, enrolments
    in the next grading of the user's clubs).
  - It adds the small count methods those services need, each with the user's ability.
- **Seeds:** the standard quotes from decision 11 go into the reference-data seed that `seed.sh` runs.
- **Tests:**
  - `test/e2e/quotes.e2e.spec.ts`:
    - who can list, create, change and delete, for club and system scopes;
    - the random pick and its fallback;
    - the background upload as a private file (401 when signed out).
  - `test/e2e/dashboard.e2e.spec.ts`: counts per role; nothing counted that the user may not open.

### Frontend (`apps/frontend/src`)

- **`entities/quote`:** API, query hooks and `QuoteBackground` (picture | gradient | enso),
  with `.api.test.ts`.
- **`features/quote-editor`:**
  - form with language, text, original text, source, background picture (`FileUploadField`,
    purpose `quote-background`) and fallback choice;
  - live preview;
  - delete with confirmation.
- **`features/quote-card`:** dashboard card with a random quote and a "new quote" button. It
  falls back to the gradient or enso when a picture fails to load.
- **`widgets/rank-status-card`:**
  - current rank and date, verified seal, and rank picture (`apiUrl(imageUrl)`, else
    `BeltGraphic`);
  - progress to the next rank (`calculateRankProgress`) and requirements met;
  - this week's training goal and the next grading date.
- **`widgets/attention-list`:** the "Att hantera" cards, from the attention endpoint.
- **`pages/dashboard`:** the new layout replaces the current one.
- **`pages/club-quotes`** (`/club/quotes`) and **`pages/admin-quotes`** (`/admin/quotes`):
  - language tabs, list, and editor panel;
  - route files under `app/router/routes/`, plus nav entries ("Klubbens citat" under Klubb,
    "Standardcitat" under System).
- `entities/quote/ui/enso.svg`: the supplied enso (public domain), used as a CSS mask in gold.
- i18n: `dashboard.status.*`, `dashboard.quote.*`, `dashboard.attention.*`, `quotes.*`,
  `nav.clubQuotes` and `nav.systemQuotes`, in en, sv and fi.
- Help: a page in `help/` on managing quotes, plus a mention in the dashboard help.

### Web tests (`apps/web-e2e`)

- `tests/quotes.spec.ts`: an orgadmin adds a quote with a background picture, and a member sees
  it on the dashboard. A student cannot open `/club/quotes`.
- `tests/dashboard.spec.ts`: the status card shows the rank picture, and the attention list
  matches each role.
- The mobile projects get the new pages in `mobile/pages.ts`.

## 5. Stages

Each stage is one PR from `main`; stage 2 starts once stage 1 is merged.

- [x] **Stage 1 – quotes.** Contracts, schema and migration, the `quotes` module with its
      abilities, the `quote-background` purpose, the standard-quote seed, copy-policy, info-model
      and OpenAPI regeneration; `entities/quote`, `features/quote-editor`, the club and system
      pages with nav and routes; i18n, help; unit, e2e and Playwright tests.
- [ ] **Stage 2 – new dashboard.** The `dashboard` module (attention counts) with the count
      methods in the owning services; the status card, quote card, attention list, "Min
      träning" row and phone layout replacing the current page; i18n, help; tests including
      mobile and axe.

## 6. Checks per stage

The `ci-verify` skill, in full: lint, typecheck, arch, unit tests, backend e2e, build, OpenAPI
drift, the migration applied locally, `info-model:generate`, the three locale files, and the
Playwright projects, run in the documented order.
