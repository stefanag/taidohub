# Architecture

How TaidoHub is built today. Setup, commands and conventions are in the [README](../README.md); the
visual design system is in [DESIGN.md](../DESIGN.md); the tables are drawn in the
[information model](information-model/README.md). The dated documents under `docs/history/` and
`docs/superpowers/` record how the solution got here and why; where they disagree with this
document or the code, they are out of date.

## 1. System overview

```
browser ──HTTPS──▶ Caddy (web) ──┬── /                     SPA: static files (React build)
                                 ├── /files/*              public uploaded files (uploads volume, read-only)
                                 ├── /api/*                ┐
                                 ├── /api/auth/*           │ NestJS backend (app) ──▶ PostgreSQL 18 (db)
                                 ├── /api/mcp              │        │
                                 └── /.well-known/oauth-*  ┘        └──▶ SMTP (Brevo)
AI client (MCP) ──HTTPS + OAuth bearer token──▶ /api/mcp
```

- **One origin per environment**: `https://www.taidohub.se` in production (`taidohub.se` redirects
  there); `https://staging.taidohub.se` when a staging server exists. Caddy terminates TLS, serves
  the SPA with its security headers and Content-Security-Policy, and proxies the rest to the
  backend. There is no separate API domain and no cross-site cookie.
- **Three containers per server** (Docker Compose on one Hetzner server): `web` (Caddy with the
  built SPA), `app` (the backend) and `db` (PostgreSQL), plus the `uploads` volume the app writes
  uploaded files to and Caddy reads. Backups (database and files) go nightly to a Storage Box. See
  [deploy/hetzner/README.md](../deploy/hetzner/README.md).
- **Monorepo**: `apps/backend`, `apps/frontend`, `apps/web-e2e` (browser tests) and
  `packages/contracts` (the HTTP boundary), plus shared TypeScript and ESLint presets.

## 2. Backend

NestJS 11 on Express, in `apps/backend/src`.

### Request pipeline

1. **Express middleware** (`main.ts`): helmet, compression, cookie parsing, CORS for the origins in
   `WEB_ORIGIN` (only relevant locally, where frontend and backend are different origins).
2. **Mounted before Nest's router**: better-auth at `/api/auth/*` and the OAuth discovery documents;
   the MCP server at `/api/mcp`, which authenticates with a bearer token, not the session cookie.
3. **Global guards**, in order:
   - `AuthGuard`: every route needs a session unless it is `@Public()`. It loads the user row and
     memberships (cached per user for 30 s in `AuthUserCache`, invalidated when roles,
     deactivation or memberships change) and sets `req.user`.
   - `AbilityGuard`: the `@CheckAbility(action, subject)` gate on the handler.
   - `FeatureFlagGuard`: a route marked `@RequireFeatureFlag(code)` answers 404 while the flag is
     off.
4. **Interceptors**: `UserContextInterceptor` runs the handler inside the user's
   `AsyncLocalStorage` context (so `AbilityFactory.forCurrentRequest()` works anywhere below);
   `LoggingInterceptor` logs method, URL, status and duration.
5. **Validation**: `ZodValidationPipe` against the `@repo/contracts` schema of each DTO.
6. **Errors**: `AllExceptionsFilter` turns every error into
   `{ error: { code, message, params?, details? } }`. Codes are listed in `ErrorCodes`
   (`@repo/contracts/errors`); the web app translates them, never `message`.

### Modules

Each module in `src/modules/` follows schema → repository → service → controller → abilities →
module (README §8). REST paths are under `/api`.

| Area                  | Modules                                                                                                     | Main routes                                                                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity              | `auth`, `registration`, `profile`, `users`, `user-impersonation`, `account-export`                          | `/auth`, `/registration`, `/account`, `/users`, `/admin/impersonate-user`                                                                                               |
| Organisations         | `organisations`, `memberships`, `club-join-requests`                                                        | `/admin/organisations`, `/memberships`, `/club-join-requests`                                                                                                           |
| Ranks                 | `belt-catalog`, `rank-history`, `grading-history-projection`                                                | `/belt-systems`, `/ranks`, `/shogo-titles`, `/public/ranks`, `/rank-history`, `/grading-events`                                                                         |
| Gradings              | `grading-events`                                                                                            | `/grading-events`, `/grading-enrolments`, `/grading-examiners`, `/grading-conditions`, `/grading-results`, `/grading-protocols`, `/grading-guest`, `/me/guest-gradings` |
| Curriculum            | `technique`, `pattern`, `classification-category`, `labels`                                                 | `/techniques`, `/patterns`, `/classification-categories`, `/labels`                                                                                                     |
| Requirements          | `grading-requirements`                                                                                      | `/requirement-sets`, `/requirements`                                                                                                                                    |
| Students and training | `progress`, `students`, `feedback`, `training-log`, `pending-operations`                                    | `/progress`, `/students`, `/feedback`, `/training-sessions`, `/training-goals`, `/pending-operations`                                                                   |
| Legal                 | `legal-documents`                                                                                           | `/legal`, `/legal-documents`                                                                                                                                            |
| Platform              | `audit-log`, `feature-flags`, `statistics`, `health`, `mcp`, `files`, `quotes`, `dashboard`, `guided-tours` | `/admin/audit-log`, `/feature-flags`, `/statistics`, `/health`, `/files`, `/quotes`, `/dashboard`, `/me/tours`                                                          |

**Guest enrolment** (`guest-grading-enrolment`, plan 2026-12-19): a grading's organisers turn on a
shared link (`grading_event.guest_link_token`); through it a taidoka aged 13 or over enrols without
an account (`grading_guest_application`, public `/grading-guest/*`, rate limited). The guest
confirms their address, then only the event's examiners approve, which inserts a normal enrolment
with `user_id` NULL and the person written on it, so protocols, results and the federation report
work unchanged. A pass (also corrected, two-step or a fulfilled condition) is mailed to the guest.
A user whose verified email matches attaches the grading (`/me/guest-gradings`), which registers the
passes in their rank history. Emails and tokens (stored as SHA-256 hashes) are erased 12 months
after the grading by a daily job. Web: the public pages `pages/grading-guest` (`/grading-guest/$token`,
`/confirm`, `/manage/$token`), the link and applications cards on the grading page, and the claim
section on the dashboard.

Swagger at `/api/docs` (README §11) lists every endpoint; `packages/contracts/openapi/` holds the
same spec as committed files.

`GET /api/health` is public. It answers 200 with `status: ok` when the database answers a query
within two seconds, and 503 with `status: error` and `database: unavailable` when it does not, so
the container healthcheck, the deploy's smoke test and an external monitor all notice a database
that is down or cannot write. It also says which build runs: `version` (the commit date and short
id, `2026-12-18.3f9a1c2`; `dev` locally), `commit`, `commitDate`, `environment` and `deployedAt`,
from the `APP_*` variables the deploy sets (§6).

### Infrastructure (`src/infrastructure/`)

- `database/`: the Drizzle client (`postgres-js`, pool of 10), the schema (one file per area), the
  migrate and seed scripts, seed fixtures, and the information-model generator.
- `auth/`: better-auth (email and password, Google, email verification, password reset, invitations
  through verification tokens, the admin plugin for impersonation, and the JWT and MCP plugins
  that make it the OAuth server for AI clients), `AuthGuard`, `AuthUserCache`, `UserContextService` and its interceptor.
- `ability/`: `AbilityFactory`, `AbilityGuard`, `@CheckAbility`, `@AbilityContributor`.
- **Uploaded files** (`modules/files`): the bytes are files on a file area (`UPLOAD_DIR`; the
  `uploads` volume, `/uploads` in the image), the metadata a `stored_files` row. Every file has a
  purpose (`FILE_PURPOSES` in `@repo/contracts/files`) that sets its types, size and visibility; the
  backend adds who may read it (`file-purposes.ts`). Public files (today: belt pictures) are
  `public/<id>.<ext>`, served by Caddy at `/files/<id>.<ext>` (by the app itself where there is no
  Caddy); private files (today: quote backgrounds) are `private/<id>.<ext>`, read only through `GET /api/files/:id` with a
  session and the purpose's rule. A file is uploaded through the endpoint of what it belongs to
  (`PUT /api/ranks/:id/image`, with that owner's CASL rule), as the file itself; `upload-http.ts`
  reads the allowed types as raw bytes. `FilesService` checks type, size and content (bytes must
  match the type; an SVG may hold no script, handler or outside link), writes the file and lets the
  owner link it; replacing or removing deletes the old file. A file never changes (a new upload is a
  new id), so it is served with a sandboxing CSP and cached for good. The web app's
  `FileUploadField` (`shared/ui`) and `uploadFile` (`shared/api`) do the client side.
- `email/`: SMTP (`SMTP_HOST` set) or console output (unset), with templates for invitations,
  verification, password resets and admin-initiated resets, in the recipient's language.

### Authorization

CASL is the only authorization layer. Each module contributes its rules with an
`@AbilityContributor()` class (24 today); `AbilityFactory` discovers them at startup and builds a
user's ability from all of them. Two layers apply to anything with per-record rules: the controller
gate, and a check on the concrete row inside the service (ownership, organisation scope, status).
Roles: `sysadmin` (platform-wide `manage all`) and per-organisation memberships as `orgadmin`,
`instructor` or `student`.

Rules are flat: a membership matches its own organisation only, because contributors are
synchronous and cannot walk the organisation tree. Where a federation's admins act on organisations
below it, the service attaches the row's `ancestorIds` (`OrganisationsRepository.getAncestorIds()`)
to the subject before checking, and the rule matches on them. So far this covers one field: the
`sbkId` of a Swedish club (a field-level `update` rule in `OrganisationsAbilityRules`).

### Background work

- **Statistics**: database triggers keep structural counts current; a cron job at 03:00 UTC
  (`@nestjs/schedule`) refreshes activity metrics and monthly snapshots
  ([statistics.md](statistics.md)).
- **Audit log**: services record create/update/delete of administered data, including actions taken
  while impersonating, through `AuditLogService`.

### MCP server

`/api/mcp` serves the Model Context Protocol to AI clients. They sign in with OAuth 2.1 against
better-auth; only sysadmins and organisation admins may connect. Tools read with the user's own
permissions (organisations, students, progress, next-rank requirements, statistics); writes are only
proposed (`pending-operations`) and saved when the user approves them in the web app. Design:
[MCP module design](superpowers/specs/2026-11-24-mcp-module-design.md).

### Known deviations from the conventions

The rules in CLAUDE.md describe the target. The code has these older exceptions; new code should
not add to them:

- Services open transactions with the Drizzle client and pass `tx` to repositories, which is
  accepted. A few services also query directly: `auth`, `progress` and `rank-history`.
- Some modules inject another module's repository instead of its service: `statistics`
  (memberships, organisations, users), `grading-requirements` and `rank-history` (memberships,
  organisations), `memberships` (organisations), `profile` (users), `students` (progress) and the
  `labels` controller (organisations).
- Row-level checks build the CASL ability with `createForUser()` in most services; only some use
  the request-cached `forCurrentRequest()`. Building takes about 15 µs, so this costs nothing
  noticeable.

## 3. Data

PostgreSQL 18, 67 tables. The [information model](information-model/README.md) is generated from
the Drizzle schema and drawn per area; CI fails if it drifts. Migrations come from `drizzle-kit
generate` and run through `db:migrate` (`DIRECT_URL`); on the servers only from `deploy.sh`.
Statistics triggers are SQL in the migrations. The better-auth tables (`user`, `session`, `account`,
`verification`, the OAuth tables) are ordinary Drizzle tables in the same database.

Domain rules that the table names don't show (requirement-set resolution up the organisation tree,
kobo classification, `setId = null` meaning global) are in the `taido-domain` skill
(`.claude/skills/taido-domain/`).

## 4. `@repo/contracts`

Zod schemas with `.meta({ id, description, example })`, one file per area, built with tsup to ESM
and CJS. They are the DTOs for the backend's validation and Swagger, the parsers for the frontend's
API responses, the source of the OpenAPI spec, and the shared types. Also here: `ErrorCodes` and
`VALIDATION_MESSAGES`, the CASL subject and action names, route constants and the feature-flag codes.

## 5. Frontend

React 19 + Vite, TanStack Router (file routes in `app/router/routes/`) and TanStack Query, Tailwind
and shadcn/ui, in `apps/frontend/src`, organised by Feature-Sliced Design:

| Layer       | What is there                                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `app/`      | providers (Query, Router, Auth, Ability, feature flags), routes, global styles, Zod config                        |
| `pages/`    | one slice per route, e.g. `admin-users`, `students`, `training`, `admin-system-docs`                              |
| `widgets/`  | composed sections: sidebar, header, impersonation banner, organisation tree, tables, catalogue browser            |
| `features/` | user actions: forms, dialogs, editors, sign-in, joining a club, exporting own data                                |
| `entities/` | one slice per domain noun: `api/` (fetchers parsing through contracts) and `lib/hooks.ts` (queries)               |
| `shared/`   | `ui/` (shadcn primitives), `api/` (HTTP client, query client, error texts), `lib/` (CASL, feature flags, helpers) |

- **Session**: the better-auth client reads the session through the API; the HTTP-only cookie is
  the browser's only credential. `AbilityProvider` builds a CASL ability from the session user
  (`shared/lib/casl`, same subjects and actions as the backend) to hide what the user can't do; the
  backend always enforces.
- **Languages**: i18next with `en`, `sv` and `fi`. Signed in, the language is the user's saved
  `locale`; before that, the last choice in this browser, then the browser's language.
  `keys.test.ts` keeps the three files in step.
- **Start page**: `/` is a public page for clubs and their taidoka (`pages/landing`) on what the
  app gives them, with sign-up and sign-in; a signed-in user goes straight to `/dashboard`. It
  brings its own header. It only claims what the app does today.
- **Dashboard** (`/dashboard`): the user's rank and status (`RankStatusCard`, with the shogo
  title's belt for those who hold one), the quote of the day (`QuoteCard`: club quotes and the
  standard ones, in the user's language), practice reminders, the next grading, training goals, the
  user's own open grading conditions (`widgets/grading-conditions-list`), and what needs the user's
  attention: join requests to decide, changes proposed by an AI client, protocols to approve,
  conditions to follow up, enrolments in the next grading (`AttentionList`, from
  `GET /api/dashboard/attention`; hidden when there is nothing). A user without a club sees a note
  with a button that opens the request to join a club (`features/join-club`).
- **Catalogue pages**: techniques and patterns, for students (`/techniques`, `/patterns`, with their
  progress) and for admins (`/admin/techniques`, `/admin/patterns`), share `widgets/catalogue-browser`:
  a list or cards (remembered per page on the device), a search over all names, and filters per
  classification root (and the user's progress) that combine as "any within a group, all groups
  together", with a count per choice. The whole catalogue is loaded once and filtered in the
  browser (`features/catalogue-filters`); search, filters and view live in the URL.
- **Version**: the deploy bakes the commit and environment into the build (`VITE_APP_*`,
  `shared/config/build-info.ts`). The bottom of the sidebar shows the version to everyone (with a
  "Staging" mark on staging); "About TaidoHub" in the user menu shows the app's and the server's
  versions, the environment and the deploy time, and offers a reload when the app is older than the
  server.
- **Feature flags**: `FeatureFlagsProvider` loads the enabled flags; `<FeatureFlag code="…">` and
  `useFeatureFlag()` hide what is off.
- **Help** (flag `help`): articles in Markdown per language under `entities/help/content/`, with a
  review flag per language in `entities/help/model/catalog.ts`. They are shown in three places: the
  public pages `/help` and `/help/<slug>`; the help panel in the app's top bar, which opens the
  article for the current page; and the "?" buttons (`HelpHint`) next to terms.
- **Guided tour** (flag `guided-tour`): `features/guided-tour` describes each tour as steps that
  point at `data-tour="…"` anchors, and runs them with driver.js (only `lib/run-tour.ts` imports
  it). Getting started is for everyone; the role tours (instructor and examiner, club, federation,
  system) follow the sidebar's groups, from the same roles (`useNavContext()` in
  `widgets/appsidebar`). `TourOffer` in the app layout offers one tour per page load that the user
  has not finished or declined in its current version, never while impersonating; "Tour" in the
  user menu starts any of the user's tours again. Each user's outcome is kept in `user_tour`
  through `GET` and `PUT /api/me/tours`.
- **Installable app**: `vite-plugin-pwa` builds a web app manifest and a Workbox service worker
  that precaches the app shell (`index.html`, the main bundle, fonts) and caches other built
  assets on first use. It never caches `/api` or `/.well-known`. `app/pwa/register.ts` registers
  it in production builds; a new version is offered by `UpdateAvailableBar`, never reloaded
  automatically. "Install the app" in the user menu (`features/install-app`) uses the browser's
  prompt where there is one and the help article otherwise.
- **Starting without a network**: the app remembers the last feature-flag map and the signed-in
  user in localStorage (`shared/lib/offline`; the session without its token, never while
  impersonating, forgotten at sign-out). When the server cannot be reached (no network, a failed
  fetch, or Caddy's 502/503/504 while the app is down; a 500 is an answer, not "offline"), the
  sign-in guard in `_app.tsx` opens with that session, the top bar says "Offline", and every page
  says it needs a network except a grading and its protocols (`app/router/offline.ts`) with the
  `offline-protocols` flag on. Signed out, the app says it is offline (`app/router/boot.tsx`).
- **Offline grading protocols** (`offline-protocols`): opening a grading one examines, from the
  day before to the day after, with a network prepares it (`features/prepare-grading-offline`):
  every protocol is fetched, the examiner's own are started, and they are registered as a kept
  set until three days after the grading (`shared/lib/offline/kept.ts`). Only kept queries and
  waiting protocol changes are written to IndexedDB (`PersistQueryClientProvider` in
  `app/providers/QueryProvider.tsx`). Marks and text changes are mutations under
  `['grading-protocol-changes', protocolId]` whose defaults (`registerProtocolChanges` in
  `entities/grading-protocol/lib/changes.ts`) send them in order per protocol, wait while the
  server cannot be reached, and survive a restart. A change the server refuses is kept as
  rejected until the examiner sends it again or discards it. Marking done, approving, changing
  the checklist and starting a protocol need a network. Sign-out asks first while changes are
  unsent, then clears all of it.
- **System documentation**: sysadmins read this document and the rest under
  _Admin → System documentation_.

## 6. Quality gates and delivery

- **CI** (`.github/workflows/ci.yml`): lint, typecheck, FSD rules (Steiger), build, unit tests and
  the information-model check; backend e2e tests against Postgres 18; Playwright browser tests with
  axe against the built app behind the production Caddyfile, on desktop and at 390 and 320 px
  phone widths; and the OpenAPI drift check.
- **Deploy** (`.github/workflows/deploy.yml`): builds the `app` and `web` images with the commit,
  its date and the environment as build arguments (`APP_COMMIT`, `APP_COMMIT_DATE`,
  `APP_ENVIRONMENT`), pushes them to GHCR, backs up the database and runs
  `deploy/hetzner/deploy.sh`, which migrates before starting the new app, records `DEPLOYED_AT`
  and, once the app is healthy, removes the images of older deploys except the previous one.
  The smoke test then checks that `/api/health` reports the commit just deployed. Production is a
  manual, approved run; staging deploys after CI on `main` (unless `STAGING_AUTO_DEPLOY` is
  `false`) and then runs the `@smoke` tests.
- **Copy production to staging** (`.github/workflows/copy-production-to-staging.yml`): a manual,
  approved run that streams production's database to staging, pseudonymised by default or raw.
  `deploy/hetzner/export-copy.sh` cleans the copy on production with the rules in
  `apps/backend/src/infrastructure/database/copy/copy-policy.ts`; `import-copy.sh` loads it on
  staging, with rollback. The uploaded files travel with it: public ones always, private ones in a
  raw copy only.
