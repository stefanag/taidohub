# Build Version Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Status:** agreed (Stefan, 2026-12-18): the version is the commit date and short id; everyone sees
it.

**Goal:** Show which build of TaidoHub runs, in the app and in `/api/health`, and check after each
deploy that the server runs the commit just deployed.

**Architecture:**

- Version: `2026-12-18.3f9a1c2` (machine), shown as `2026-12-18 · 3f9a1c2`; `dev` without a commit.
  `buildInfoFrom()` in `@repo/contracts/health` builds it, for both the server and the web app.
- `deploy.yml` passes `APP_COMMIT`, `APP_COMMIT_DATE` (UTC) and `APP_ENVIRONMENT` as build
  arguments to both images. The Dockerfile bakes them into the app image's environment and into the
  Vite build (`VITE_APP_*`), declared after the backend build so the cache holds. `deploy.sh`
  records `DEPLOYED_AT` in `.image.env`; compose passes it as `APP_DEPLOYED_AT`.
- `/api/health` returns `version`, `commit`, `commitDate`, `environment`, `deployedAt`
  (`HealthResponseSchema`). The deploy's smoke test fails when `commit` is not the deployed SHA.
- Web: `shared/config/build-info.ts` (`WEB_BUILD`, `displayVersion`); in `widgets/appsidebar` the
  version line at the bottom of the menu (a "Staging" mark on staging) and "About TaidoHub" in the
  user menu: app and server versions, environment, deploy time, copy for a bug report, and a reload
  offer when the app is older than the server.

## Tasks

- [x] Contract, health endpoint and tests.
- [x] Dockerfile, deploy workflow, `deploy.sh`, compose, deploy README.
- [x] Build info, version line, About dialog, i18n (en/sv/fi), help, tests, Playwright spec.
- [x] `ci-verify` gate and PR. The Docker and workflow changes are first exercised by the next
      staging deploy (no Docker daemon locally).
