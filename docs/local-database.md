# Local database

How to run PostgreSQL locally for development. The app needs nothing but PostgreSQL: auth is
`better-auth` and database access is plain `postgres-js` + Drizzle. CI, the Docker Compose files and
the Hetzner servers all run PostgreSQL 18; the deployed databases are covered in
[deploy/hetzner/README.md](../deploy/hetzner/README.md).

---

## 1. Local Postgres for dev

There is no shared development database: every developer runs their own, which can be wiped and
re-seeded at will.

### One-time setup

Pick ONE of two paths:

- **Docker Desktop** — PostgreSQL 18, as in CI and on the servers; one command wipes and re-hydrates. Larger install (~1 GB, needs WSL2, admin + reboot). Works cross-platform.
- **Native Postgres on Windows via winget** — lighter install, no WSL2 needed. Windows-only. Reset is more manual.

Both end at the same point: a Postgres reachable at `localhost:5432` with database `taidohub_dev`.

#### Path A: Docker Desktop

1. Install Docker Desktop (or Colima on macOS).
2. Bring the container up:
   ```bash
   pnpm --filter backend db:dev:up
   ```
3. Point `.env` at localhost. Set BOTH values to the same URL (they stay two variables so a pooler can be added in front of the runtime connection without touching migrations):
   ```dotenv
   DATABASE_URL=postgres://taidohub:taidohub@localhost:5432/taidohub_dev
   DIRECT_URL=postgres://taidohub:taidohub@localhost:5432/taidohub_dev
   ```
4. Apply the schema and seed:
   ```bash
   pnpm --filter backend db:dev:migrate
   pnpm --filter backend db:dev:seed
   ```
5. Start the app:
   ```bash
   pnpm dev
   ```

#### Path B: Native Postgres on Windows (via winget)

Windows-only, no Docker. UAC prompts appear during install and (optionally) during daily start/stop.

1. Install PostgreSQL as a Windows service. The commands below use 17, which the `db:native:*` scripts expect (service `postgresql-x64-17`); 18 matches CI and the servers more closely, but then adjust the service name in `apps/backend/package.json`. Superuser password is set to `postgres` here — dev-only, do not reuse:
   ```powershell
   winget install PostgreSQL.PostgreSQL.17 `
     --accept-source-agreements --accept-package-agreements `
     --custom "--mode unattended --unattendedmodeui minimal --superpassword postgres --serverport 5432 --disable-components pgAdmin,stackbuilder"
   ```
   The installer runs elevated — click **Yes** on the UAC prompt. It sets up the service `postgresql-x64-17` on port 5432 and starts it.

2. Create the app role, the database, and (explicitly) the `public` schema. The winget installer on Windows sometimes creates a database without `public` — Drizzle's migrations then fail with a cryptic `3F000 / no schema has been selected` because the app's `search_path` (`"$user", public`) resolves to nothing writable. Creating the schema owned by `taidohub` avoids that trap. Run from Git Bash or WSL — adjust the psql path if you installed to a non-default location:
   ```bash
   export PGPASSWORD=postgres
   PSQL='/c/Program Files/PostgreSQL/17/bin/psql.exe'
   "$PSQL" -U postgres -h localhost -p 5432 -c "CREATE USER taidohub WITH PASSWORD 'taidohub' CREATEDB;"
   "$PSQL" -U postgres -h localhost -p 5432 -c "CREATE DATABASE taidohub_dev OWNER taidohub;"
   "$PSQL" -U postgres -h localhost -p 5432 -d taidohub_dev -c "CREATE SCHEMA IF NOT EXISTS public AUTHORIZATION taidohub;"
   unset PGPASSWORD
   ```

3. Same `.env` change as Path A — set both URLs to `postgres://taidohub:taidohub@localhost:5432/taidohub_dev`.

4. Same migrate + seed as Path A:
   ```bash
   pnpm --filter backend db:migrate
   pnpm --filter backend db:seed
   ```
   (The `db:dev:migrate` / `db:dev:seed` aliases work here too — they're just wrappers.)

5. Start the app:
   ```bash
   pnpm dev
   ```

**Optional — start/stop the service with the dev workflow.** By default the service is set to `Automatic` startup (runs from Windows boot). To flip it to on-demand and control it explicitly:
```powershell
Set-Service postgresql-x64-17 -StartupType Manual   # admin, one-time
```
Then start/stop alongside your dev sessions:
```bash
pnpm --filter backend db:native:up    # Start-Service (UAC each time)
pnpm --filter backend db:native:down  # Stop-Service  (UAC each time)
```
UAC-on-every-start gets old fast. If you use this workflow daily, grant your user account service-control rights once (Windows-standard chore, out of scope here) or just leave the service on `Automatic` — idle Postgres uses ~50 MB, marginal.

### Daily workflow

Data persists across restarts on both paths (Docker: named volume; native: the service's data dir), so day-to-day you just `pnpm dev` and forget about the DB.

| Task | Docker (Path A) | Native (Path B) |
|---|---|---|
| Start local Postgres | `pnpm --filter backend db:dev:up` | `pnpm --filter backend db:native:up` (or leave the service on `Automatic`) |
| Stop | `pnpm --filter backend db:dev:down` | `pnpm --filter backend db:native:down` |
| Apply new migrations after `db:generate` | `pnpm --filter backend db:dev:migrate` | same |
| Re-seed after a schema change | `pnpm --filter backend db:dev:seed` | same |
| Full reset — wipe data, re-migrate, re-seed | `pnpm --filter backend db:dev:reset` | manual: `DROP DATABASE taidohub_dev; CREATE DATABASE taidohub_dev OWNER taidohub;` then re-migrate + re-seed |
| Open Drizzle Studio against local DB | `pnpm --filter backend db:studio` | same |

### After changing `.env`

> **Restart `pnpm dev` after ANY `.env` change.** Vite inlines `VITE_*` vars (including `VITE_API_URL`) at dev-server startup, not per request — so the frontend bundle keeps calling the previous backend URL until you Ctrl-C and start again. Symptom: sign-in appears to hang or hits an unexpected origin even though `curl` against the correct backend works. Same applies to the backend for `DATABASE_URL` / `DIRECT_URL` — Nest reads them once on boot.

### Troubleshooting

**Port 5432 already in use.** You have another Postgres on 5432 (system install, another project's container). Two options:

- Stop the other one: `sudo systemctl stop postgresql` (Linux) or quit Postgres.app (macOS).
- Override the port:
  ```bash
  DEV_POSTGRES_PORT=15432 pnpm --filter backend db:dev:up
  ```
  Then update `.env` URLs to `...@localhost:15432/taidohub_dev`.

**"password authentication failed".** Your `.env` URLs don't match the container's credentials. The compose file hardcodes `taidohub` / `taidohub` — copy the URLs from the section above verbatim.

**"database taidohub_dev does not exist".** The container was created against a different db name (perhaps from an old compose file). Wipe and start over: `pnpm --filter backend db:dev:reset`.

**Everything looks weird after a schema change.** `db:dev:reset` is the hammer — wipes the volume, re-migrates from `apps/backend/drizzle/*.sql`, re-seeds.

**`db:migrate` fails with `3F000` / "no schema has been selected to create in"** (native path, Path B only). The winget PG17 installer created the DB without a `public` schema. Check with `SELECT nspname FROM pg_namespace;` — if `public` is missing, create it (once), then re-run migrate:
```bash
export PGPASSWORD=postgres
PSQL='/c/Program Files/PostgreSQL/17/bin/psql.exe'
"$PSQL" -U postgres -h localhost -p 5432 -d taidohub_dev -c "CREATE SCHEMA IF NOT EXISTS public AUTHORIZATION taidohub;"
unset PGPASSWORD
pnpm --filter backend db:migrate
```
Setup instructions above now include this step, so it should only bite databases created before this note.
