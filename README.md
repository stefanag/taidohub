# TaidoHub

A digital training companion for a taido federation: belt ranks, techniques and patterns, grading
requirements, students' progress and grading history, training logs and the organisation hierarchy
from international federation down to club. The interface is in English, Swedish and Finnish.

A TypeScript monorepo on **pnpm workspaces + Turborepo**: a **React** frontend organised by
**Feature-Sliced Design**, a **NestJS** REST backend over **PostgreSQL 18** with **Drizzle ORM**,
identity through **better-auth**, authorization through **CASL**, and one Zod **contracts** package
as the HTTP boundary. Staging and production run on **Hetzner**, deployed by GitHub Actions.

Working rules for contributors (and for Claude) are in [CLAUDE.md](CLAUDE.md); the visual design
system is in [DESIGN.md](DESIGN.md).

---

## 1. What is this

- **Frontend**: Vite + React 19 + TanStack Router/Query + Tailwind + shadcn/ui, organised by
  **Feature-Sliced Design v2.1**, translated with i18next (`en`, `sv`, `fi`).
- **Backend**: NestJS 11 on Express, Drizzle over PostgreSQL, better-auth for sessions (email and
  password, Google), CASL for authorization, REST under `/api`, an MCP server for AI clients at
  `/api/mcp`.
- **`@repo/contracts`**: Zod schemas with `.meta()` metadata are the **single source of truth** for
  DTOs, runtime validation, the generated OpenAPI spec, shared TS types and route constants.
- **Docs**: Swagger UI at `/api/docs`, plus a committed `openapi.json`/`openapi.yaml` that CI guards
  against drift.
- **Tests**: Vitest unit tests in every workspace, backend e2e tests against a real Postgres, and
  Playwright browser tests (with axe accessibility checks) against the built app behind the
  production Caddyfile.

---

## 2. Monorepo layout

```
taidohub/
├── apps/
│   ├── frontend/                  # Vite + React 19 + FSD
│   ├── backend/                   # NestJS + Drizzle + better-auth + CASL (+ MCP server)
│   └── web-e2e/                   # Playwright browser tests (see its README)
├── packages/
│   ├── contracts/                 # Zod schemas + OpenAPI metadata (HTTP boundary)
│   │   └── openapi/               # generated openapi.json/.yaml (committed)
│   ├── tsconfig/                  # base + react-vite/nest/node-lib presets
│   └── eslint-config/             # flat config: ./base ./react ./node
├── deploy/hetzner/                # Dockerfile, Compose, Caddyfile, deploy/backup/restore/seed scripts
├── docs/                          # architecture.md, guides, information model, history
│   ├── information-model/         # PlantUML diagrams generated from the schema (committed)
│   ├── history/                   # finished architecture plans and old design mockups
│   └── superpowers/               # dated spec/plan pairs, one per shipped feature (history)
├── .github/workflows/
│   ├── ci.yml                     # lint • typecheck • arch • build • test • e2e • web e2e • openapi-sync
│   └── deploy.yml                 # staging after CI on main (+ smoke tests), production on approval
├── turbo.json
├── pnpm-workspace.yaml
└── .env.example                   # local development settings
```

---

## 3. Prerequisites

| Tool       | Version   | Notes                                                                                                                                                       |
| ---------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js    | `>=22.14` | CI uses Node 24.                                                                                                                                            |
| pnpm       | `11.1.2`  | `corepack enable && corepack prepare pnpm@11.1.2 --activate`                                                                                                |
| PostgreSQL | 18        | Native install, or Docker (`pnpm --filter backend db:dev:up`). An older local version (17) mostly works; upgrade if a query behaves differently than in CI. |
| Docker     | optional  | Local Postgres via Compose, and serving the frontend through Caddy for the browser tests.                                                                   |

---

## 4. Quick start (local dev)

```bash
cp .env.example .env
# Edit .env: DATABASE_URL, DIRECT_URL, BETTER_AUTH_SECRET (openssl rand -hex 32), SYSADMIN_*

pnpm install
pnpm --filter @repo/contracts build      # contracts must be built once before backend/frontend
pnpm --filter backend db:dev:up          # optional: Postgres 18 in Docker on localhost:5432
pnpm --filter backend db:migrate         # applies apps/backend/drizzle/*.sql via DIRECT_URL
pnpm --filter backend db:seed            # sysadmin, belt catalogue, organisations, reference data
pnpm dev                                 # frontend + backend + contracts watcher
```

Sign in at the frontend with `SYSADMIN_EMAIL` / `SYSADMIN_PASSWORD`. Without `SMTP_HOST`, e-mails
(invitations, address confirmations, password resets) are printed to the backend console, links
included. Several features sit behind feature flags (§14) that a sysadmin turns on under
_Administration → Feature flags_.

More on the local database, including a native Windows install: [`docs/local-database.md`](docs/local-database.md).

| Service    | URL                              |
| ---------- | -------------------------------- |
| Frontend   | http://localhost:5173            |
| Backend    | http://localhost:3001            |
| Swagger UI | http://localhost:3001/api/docs   |
| Health     | http://localhost:3001/api/health |

---

## 5. Turbo pipelines

| Task                            | What it does                                                                         | Where it runs    |
| ------------------------------- | ------------------------------------------------------------------------------------ | ---------------- |
| `dev`                           | Dev servers and the contracts watcher.                                               | every workspace  |
| `build`                         | Compile output. Depends on `^build`.                                                 | every workspace  |
| `lint`                          | ESLint flat config.                                                                  | every workspace  |
| `typecheck`                     | `tsc --noEmit`.                                                                      | every workspace  |
| `test`                          | Vitest unit tests.                                                                   | apps + contracts |
| `test:e2e`                      | Vitest e2e via supertest.                                                            | `backend`        |
| `arch`                          | Steiger FSD layer/import rules, plus a route-mount check.                            | `frontend`       |
| `storybook` / `build-storybook` | Storybook.                                                                           | `frontend`       |
| `db:generate` / `db:migrate`    | Drizzle Kit migration SQL / apply it via `DIRECT_URL`.                               | `backend`        |
| `openapi:generate`              | Build the backend and write `openapi.json`/`.yaml` to `packages/contracts/openapi/`. | `backend`        |
| `clean`                         | Remove build artefacts.                                                              | every workspace  |

The Playwright tests are not a Turbo task: they need a running stack (`pnpm --filter web-e2e
test:web`, §15).

---

## 6. `@repo/contracts`: the boundary

Every HTTP DTO is a Zod schema in `packages/contracts/src/*`, described with
`.meta({ id, description, example })` and turned into OpenAPI with `zod-openapi`. One subpath per
domain area (`@repo/contracts/organisations`, `/ranks`, `/grading-requirements`, `/legal-documents`,
`/errors`, `/routes`, …; the full list is in `packages/contracts/package.json`).

- **Backend** wraps schemas with `nestjs-zod`'s `createZodDto` for validation and Swagger in one step.
- **Frontend** parses every response through the same schemas and types its MSW handlers from them.
- **OpenAPI** comes from the same schema objects, so the spec, the validators and the TS types can't
  drift. When a schema changes, regenerate and commit the spec; CI's `openapi-sync` job fails
  otherwise:

```bash
pnpm --filter @repo/contracts build
pnpm --filter backend openapi:generate
git add packages/contracts/openapi/
```

`@repo/contracts/errors` also holds `ErrorCodes` (every error code the API sends) and
`VALIDATION_MESSAGES` (the schemas' own validation messages); see §8.

---

## 7. Frontend rules (FSD and i18n)

Layers, top to bottom; imports may only flow **downward**:

```
app  →  pages  →  widgets  →  features  →  entities  →  shared
```

- `app/` and `shared/` have **segments** only (no slices).
- `pages/`, `widgets/`, `features/`, `entities/` have **slices** (`features/auth-by-email/`,
  `entities/label/`, …) with **segments** (`ui/`, `model/`, `api/`, `lib/`).
- **Same-layer slices never import each other.** Compose one layer up.
- Every slice exposes a **public API** through `index.ts`; import the slice, never its internals.

| Concern                                         | Lives in                                                          |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| shadcn primitives                               | `shared/ui/`                                                      |
| `cn(...)` helper                                | `shared/lib/utils.ts`                                             |
| `fetch` wrapper, error texts (`errorMessage()`) | `shared/api/`                                                     |
| `QueryClient`                                   | `shared/api/queryClient.ts`                                       |
| All routing                                     | `app/router/` (TanStack Router; `routeTree.gen.ts` is generated)  |
| Providers (Query, Router, Auth, Ability)        | `app/providers/`                                                  |
| CASL `defineAbilityFor`                         | `shared/lib/casl/` (subjects/actions from `@repo/contracts/casl`) |
| Translations                                    | `src/i18n/locales/{en,sv,fi}.json`                                |

`pnpm arch` runs Steiger over `apps/frontend/src/` in CI.

**Every user-facing string goes through `useTranslation()` and exists in all three locale files.**
`src/i18n/keys.test.ts` fails if a literal `t('…')` key is missing from any of them, if the files
differ in keys, or if an API error code has no text. Dates and numbers are formatted with
`i18n/formatters.ts`, which follows the language chosen in the app.

---

## 8. Backend rules

- **Module shape**: `schema/<n>.ts` → `<n>.repository.ts` (the only file touching Drizzle) →
  `<n>.service.ts` → `<n>.controller.ts` → `<n>.abilities.ts` → `<n>.module.ts`. Cross-module access
  goes through the owning module's exported **service**, never its repository.
- **REST**: plural-noun resources, standard verbs, JSON. Everything under `/api`
  (`app.setGlobalPrefix('api')`); better-auth is mounted at `/api/auth/*` with `app.use(...)`.
- **Validation**: controllers take Zod DTOs from `@repo/contracts` via `createZodDto`.
- **Error envelope**: every error response is `{ error: { code, message, params?, details? } }`,
  built by `AllExceptionsFilter` and defined once in `@repo/contracts/errors`.
  - `code` is the error's stable identity. Every code is listed in `ErrorCodes`; a backend test fails
    on an unlisted one.
  - `params` carries values a client needs to word the error, e.g. `{ level: 3 }` for `LEVEL_TAKEN`.
  - `message` is English for logs and API users. **The web app never shows it**: it translates
    `code` with `params` (`errors.api.<CODE>`), better-auth errors by their own codes
    (`errors.auth.<CODE>`), and the schemas' `VALIDATION_MESSAGES` (`validation.<key>`).
- **Request context**: `UserContextInterceptor` runs each handler inside the signed-in user's
  context, so services can use `AbilityFactory.forCurrentRequest()`.

---

## 9. Database

- **PostgreSQL 18** everywhere: CI, the Docker Compose files and the Hetzner servers. The backend
  talks to it with `postgres-js` + Drizzle.
- **`DATABASE_URL`** is the runtime connection, **`DIRECT_URL`** the migration connection. Locally
  and on the servers they point at the same database; they stay separate so a pooler can be added
  without touching the migration path.
- **Migrations** are generated with `pnpm --filter backend db:generate` (never hand-written, never
  edited after they ship) and applied with `db:migrate`. On the servers they run only from
  `deploy/hetzner/deploy.sh`, before the new app starts.
- **better-auth tables** (`user`, `session`, `account`, `verification`, …) are Drizzle tables in the
  same database, migrated by the same pipeline.
- **Seeding**: `pnpm --filter backend db:seed` creates the sysadmin and the reference data.
  `SEED_DEMO_DATA=true` adds a fictional demo club. The club roster (`SEED_CLUB_MEMBERS`) holds real
  names and a shared password: local development only, never on a server reachable from the
  internet. Deployed environments are seeded only with `deploy/hetzner/seed.sh`.
- **Information model**: `docs/information-model/` holds one PlantUML entity-relationship diagram
  per area of the schema, plus an overview, generated from the Drizzle tables. After a schema
  change, run `pnpm --filter backend info-model:generate` and commit the result; CI fails
  otherwise. A new schema file needs a place in `info-model/areas.ts` first. Only the `.puml`
  files are committed: the SVGs are rendered with the pinned `plantuml/plantuml` image when the
  app is built. `pnpm --filter backend info-model:render` renders them locally (Docker, or a
  `plantuml.jar` of the same version in `PLANTUML_JAR`).

---

## 10. Origins and cookies

- **Deployed**: one origin per environment. `https://www.taidohub.se` and
  `https://staging.taidohub.se` serve the SPA at `/`, the API at `/api`, and the OAuth discovery
  documents at `/.well-known/oauth-*`, all through Caddy. `taidohub.se` only redirects to
  `https://www.taidohub.se` (`SITE_REDIRECT_FROM`).
- **Locally**: the frontend (`http://localhost:5173`) and the backend (`http://localhost:3001`) are
  different origins.
  - The backend enables CORS with `credentials: true` for the origins in `WEB_ORIGIN`.
  - The frontend's `shared/api/httpClient.ts` sends `credentials: 'include'`.
  - The frontend reaches the API at `VITE_API_URL`, which is baked in at build time.
- **Session cookie** (better-auth, HTTP-only): `sameSite: 'lax'` without `secure` in development;
  `sameSite: 'none'` and `secure` in production, which needs HTTPS.
- **Security headers**:
  - Caddy sends a Content-Security-Policy and the other security headers for the SPA (see the
    `Caddyfile`).
  - The API gets its headers from helmet.
  - The Playwright tests check both.

---

## 11. Swagger

Swagger UI is at `/api/docs` whenever `NODE_ENV !== 'production'`, or with `ENABLE_SWAGGER=true`.
Sign in through the frontend in the same browser and the session cookie is sent along; otherwise call
`POST /api/auth/sign-in/email` from _Try it out_. `pnpm --filter backend openapi:generate` writes the
static spec without a database.

### System documentation in the app

Sysadmins find this README, `DESIGN.md`, the operations documents in `deploy/hetzner/`, everything
under `docs/` (including the specs and plans) and the information model under
_Admin → System documentation_ (`/admin/system-docs`). The documents are bundled into the
frontend at build time and rendered from Markdown; links between them stay in the app, and links
to other files go to GitHub. A new Markdown file in those places appears there by itself.

---

## 12. Authentication

`/api/auth/*` belongs to **better-auth** (`app.use('/api/auth', toNodeHandler(auth))`, `@Public()`).

- **Email and password**: sign-in, password reset, and confirming the e-mail address.
- **Google**: sign-in and registration. Users can link and unlink Google on their profile. Needs
  `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- **Invitations**: an admin invites someone. The invitee sets a password, or continues with Google,
  from a one-time link and accepts the applicable legal texts.
- **Self-registration** (flag `self-registration`): adults register themselves, confirm their
  address, and can then ask to join a club (flag `club-join-requests`).
- **Legal texts**: terms of use, privacy notices and the cookie policy are edited and published under
  _Administration → Terms and privacy_. They are shown at `/legal/<owner>/<kind>` and accepted at
  invitation and registration.
- **E-mail**: sent over SMTP (Brevo in staging and production); printed to the console when
  `SMTP_HOST` is unset.

The session cookie is HTTP-only. The frontend has no database client and no keys; the cookie is the
only credential that reaches the browser.

---

## 13. Authorization

Two layers, both required for anything with per-record rules:

1. **Controller gate**: `@CheckAbility('update', 'Organisation')` on the handler; `AbilityGuard`
   checks the action and subject before the method runs.
2. **Service check**: `ForbiddenError.from(ability).throwUnlessCan(...)` on the concrete record, for
   rules the gate can't see (ownership, organisation scope, status).

Every route needs a session (global `AuthGuard`) unless it is `@Public()`. Rules are contributed per
module by `@AbilityContributor()` classes, which `AbilityFactory` discovers at startup. The frontend
gates its UI with the same subjects and actions (`@casl/react`); the backend always enforces.

### 13.1 Connecting an AI client (MCP)

TaidoHub runs an MCP server at `/api/mcp` on the same origin as the app. AI clients sign in with
OAuth 2.1 against better-auth (no client registration needed: clients identify themselves with a
Client ID Metadata Document). Only **sysadmins** and **organisation admins** can connect; everyone
else is refused at the consent screen and by the server.

- **Claude Code:** `claude mcp add --transport http taidohub https://www.taidohub.se/api/mcp`, then run
  `/mcp` and choose _Authenticate_.
- **Claude.ai / Claude desktop:** Settings → Connectors → _Add custom connector_, URL
  `https://www.taidohub.se/api/mcp`, then _Connect_.
- **Staging:** the same with `https://staging.taidohub.se/api/mcp`.

The tools read organisations, students, progress, next-rank requirements and statistics with the
signed-in user's permissions.

Writes are only proposed (`propose_rank_entry`). They appear under **Pending operations** in the web
app and are saved only when the user who proposed them approves there.

Design and conventions for new tools:
[`docs/superpowers/specs/2026-11-24-mcp-module-design.md`](docs/superpowers/specs/2026-11-24-mcp-module-design.md).

---

## 14. Feature flags

Features in progress are off until a sysadmin turns them on (_Administration → Feature flags_). The
codes live in `FEATURE_FLAG_CODES` (`@repo/contracts/feature-flags`); each new flag also needs a
migration that inserts it.

| Flag                           | Turns on                                      |
| ------------------------------ | --------------------------------------------- |
| `grading-history`              | Students record their past gradings           |
| `grading-history-verification` | Instructors verify recorded gradings          |
| `instructor-feedback`          | Instructors' feedback on students' progress   |
| `self-registration`            | Registering without an invitation             |
| `grading-readiness`            | How ready a student is for the next grading   |
| `training-log`                 | The training log                              |
| `club-join-requests`           | Asking to join a club, and approving requests |
| `self-test`                    | Terminology self-test                         |

---

## 15. Testing

| What          | Command                          | Notes                                                                                                                                                                                                      |
| ------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests    | `pnpm test`                      | Vitest in every workspace. The backend mocks the Drizzle client; the frontend uses Testing Library and MSW.                                                                                                |
| Backend e2e   | `pnpm test:e2e`                  | Boots a real Nest app against Postgres. Needs `TEST_DATABASE_URL` etc. (`apps/backend/.env.e2e.example`); `pnpm --filter backend test:e2e:all` starts a Postgres container, migrates, runs and removes it. |
| Browser tests | `pnpm --filter web-e2e test:web` | Playwright (Chromium) against the built backend and frontend, served through the production `Caddyfile`. See [`apps/web-e2e/README.md`](apps/web-e2e/README.md).                                           |

The browser tests fail on any CSP violation, page error, `console.error` or API 5xx, and run axe
(WCAG 2.1 A/AA) on the main pages and dialogs; serious and critical findings fail. Tests tagged
`@smoke` are signed out and read-only, and also run against staging after every deploy.

Before a PR, run the `ci-verify` checklist (`.claude/skills/ci-verify/`); it mirrors CI.

---

## 16. GitHub Actions

### `ci.yml`: on pull requests and pushes to `main`

1. **lint • typecheck • arch • build • test**: the Turbo tasks, a check that
   `docs/information-model/` matches the schema, then Storybook, uploaded as an artefact.
2. **backend e2e**: a `postgres:18-alpine` service container, migrations, then
   `pnpm --filter backend test:e2e`.
3. **web e2e (Playwright)**:
   - builds and seeds (never the club roster), renders the information-model diagrams, then starts
     the backend;
   - serves the frontend with the `caddy:2` image and `deploy/hetzner/Caddyfile`, so a Caddyfile
     that doesn't load fails the PR;
   - runs the Playwright suite and uploads the report and traces.
4. **openapi spec is committed**: regenerates the spec and fails if `packages/contracts/openapi/`
   differs.

No external secrets are needed; the e2e jobs use throwaway values for their ephemeral databases.

### `deploy.yml`: staging and production

- **Staging** deploys when CI passes on `main` (the repository variable `STAGING_AUTO_DEPLOY` can
  pause this). The `smoke` job then runs the `@smoke` browser tests against staging. There is no
  staging server at the moment: it became production, and staging deploys stay paused
  (`STAGING_AUTO_DEPLOY=false`) until a new one is set up.
- **Production** is a manual run of the same workflow and needs a reviewer's approval.

Each deploy builds the `app` and `web` images, pushes them to GHCR, takes a backup and runs
`deploy/hetzner/deploy.sh` on the server, which migrates the database before starting the new app.

---

## 17. Deployment (Hetzner)

Each environment is one Hetzner server running three containers with Docker Compose:

- **`web`**: Caddy, for TLS, the SPA and the reverse proxy.
- **`app`**: the NestJS backend.
- **`db`**: PostgreSQL 18.

There are nightly encrypted backups to a Storage Box, and secrets live in `/opt/taidohub/.env` on each
server, never in the repo or a workflow. Deploying, migrating and seeding go through GitHub Actions
and the scripts in `deploy/hetzner/` only; never by hand on a server.

- Setup, costs, backups and restores: [`deploy/hetzner/README.md`](deploy/hetzner/README.md)
- Turning the staging server into production:
  [`deploy/hetzner/PROMOTE-STAGING-TO-PRODUCTION.md`](deploy/hetzner/PROMOTE-STAGING-TO-PRODUCTION.md)

---

## 18. Troubleshooting

| Symptom                                                 | Cause                                                                   | Fix                                                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Backend exits at startup with a Zod error               | A required variable is missing from `.env`.                             | Compare with `.env.example`; the error names the variable.                                   |
| Login seems to work locally but the next request is 401 | The session cookie isn't sent across origins.                           | `WEB_ORIGIN` must list the exact frontend URL, and `VITE_API_URL` must point at the backend. |
| No e-mail arrives locally                               | `SMTP_HOST` is unset (on purpose).                                      | The link is in the backend console.                                                          |
| A page is missing in the menu                           | It's behind a feature flag.                                             | Turn it on under _Administration → Feature flags_.                                           |
| CI fails on `openapi-sync`                              | The committed spec doesn't match the code.                              | `pnpm --filter backend openapi:generate`, commit `packages/contracts/openapi/`.              |
| `keys.test.ts` fails                                    | A translation key is missing in a locale, or an error code has no text. | Add the key to `en.json`, `sv.json` and `fi.json`.                                           |
| `error-codes.spec.ts` fails                             | The backend sends a code that isn't in `ErrorCodes`.                    | Add it to `ErrorCodes` and give it `errors.api.<CODE>` in the three locales.                 |
| `pnpm arch` complains about an import                   | An FSD layer was crossed or a slice's internals imported.               | Import only from a slice's `index.ts`, and only from a layer below.                          |
| web e2e fails only on a CSP or console error            | The page did something the Caddyfile's CSP forbids, or logged an error. | The test output names the directive or message; see the trace in the uploaded report.        |

---

## 19. References

- Feature-Sliced Design: https://feature-sliced.design/docs/get-started/overview
- NestJS: https://docs.nestjs.com
- nestjs-zod: https://github.com/BenLorantfy/nestjs-zod
- zod-openapi: https://github.com/samchungy/zod-openapi
- Drizzle ORM: https://orm.drizzle.team
- better-auth: https://www.better-auth.com
- CASL: https://casl.js.org
- Playwright: https://playwright.dev
- Turborepo: https://turborepo.com/docs
- pnpm workspaces: https://pnpm.io/workspaces
