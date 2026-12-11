# Plan: Copying the production database to staging

Status: **agreed and shipped** 2026-12-11 (decisions in §4). Requested 2026-12-11.

## 1. What is asked

- A routine for copying the production database to staging.
- It can copy **with or without pseudonymisation** (added 2026-12-11).

## 2. How it is built

- **One manual workflow**, `.github/workflows/copy-production-to-staging.yml`, with the input
  `mode: pseudonymised | raw`. Each mode runs in its own GitHub environment with required reviewers:
  `copy-to-staging` and `copy-to-staging-raw`.
- **Export on production**, `deploy/hetzner/export-copy.sh`:
  - copies the database into a throwaway Postgres container whose data lives in memory;
  - cleans it there with the production app image (`copy-clean.cli.js`), so the cleaning always
    matches production's schema;
  - streams a header line and a custom-format dump to stdout.
- **The stream** is piped straight from one SSH session to the other. It is never written to disk on
  GitHub.
- **Import on staging**, `deploy/hetzner/import-copy.sh`:
  1. checks the header, and refuses a raw copy while `SMTP_HOST` is set;
  2. dumps staging's database for rollback and saves the feature flags;
  3. empties the `public` and `drizzle` schemas, then loads the copy;
  4. refuses a copy with migrations that staging's image does not have;
  5. migrates, then restores the flags and the app.

  Any failure restores the rollback dump. After the import, `.copy-state` records the mode and time.

- **Keys** are locked with `restrict,command=…`:
  - one production key per mode, so the pseudonymised environment can never get a raw dump;
  - one staging key for the import.
- **Expiry of raw copies**: `import-copy.sh --expire`, run daily from deploy's crontab on staging,
  pseudonymises a raw copy in place once it is 7 days old. It then runs `VACUUM FULL` and
  `CHECKPOINT`.
- **Backups**: `backup.sh` skips the database while `.copy-state` says `mode=raw`, so neither local
  dumps nor restic snapshots hold a raw copy.

## 3. What is cleaned

`apps/backend/src/infrastructure/database/copy/copy-policy.ts` classifies every table and column.
`copy-policy.spec.ts` fails when the schema and the policy differ, and when a pseudonymised column
has no statement in `copy-clean.ts`.

- **Truncated in both modes** (13 tables): `account`, `session`, `verification`, `jwks`, the six
  `oauth_*` tables, `oauth_resource`, `audit_log` and `pending_operation`. Each holds secrets or full
  snapshots of personal data.
- **Pseudonymised mode, rewritten.** Each user gets a fictional first and last name, derived from
  their id, so the same person has the same name everywhere:
  - names in `user`, `user_profile`, the snapshots on `grading_enrolment`, and the examiner names on
    enrolments and protocols;
  - e-mail becomes `u-<id>@example.org`;
  - birth dates keep the year and become 1 July;
  - `sex` is drawn from F/M;
  - enrolments of deleted accounts become "Former member";
  - other examiner names become "Examiner";
  - condition descriptions and feedback bodies get placeholder text.
- **Pseudonymised mode, emptied**:
  - avatar and ban reason;
  - profile address, citizenships and "about me";
  - protocol comments and notes;
  - rank-history notes, condition resolutions, training notes, progress notes, join-request messages
    and grading-event notes;
  - club contact e-mail.
- **Kept**: everything else, including club addresses, grading results, scores, protocol marks,
  statistics and legal documents.

## 4. Decisions (2026-12-11, Stefan Agnvall, all as proposed)

| #   | Question                           | Decision                                                                                             |
| --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1   | Purpose approved by the federation | Both modes go into the record of processing activities before the first run.                         |
| 2   | The `CLAUDE.md` rule on real names | Rewritten: a raw copy through this routine is the one allowed exception, under the conditions above. |
| 3   | Who approves a run                 | Pseudonymised: Stefan and the other sysadmins. Raw: Stefan only.                                     |
| 4   | How long a raw copy stays          | At most 7 days, then pseudonymised in place.                                                         |
| 5   | E-mail with a raw copy             | The import requires staging's SMTP to be off.                                                        |
| 6   | Route for raw data                 | Through the GitHub runner as a stream; no server holds a key to the other.                           |
| 7   | How often                          | On demand; each copy replaces the previous one entirely.                                             |
| 8   | `user_profile.sex` (pseudonymised) | Drawn at random from F/M.                                                                            |
| 9   | Club addresses                     | Kept.                                                                                                |

## 5. Verified, and not

- **Unit tests**: the policy covers the schema exactly.
- **Backend e2e** (`copy-clean.e2e.spec.ts`):
  - raw mode keeps personal data and drops secrets;
  - pseudonymised mode leaves none of the seeded personal data in any row of any table, keeps the
    gradings and gives each person one name everywhere;
  - names are stable across runs.
- **The scripts**: run end to end against two local PostgreSQL 16 databases, with a stand-in for
  `docker` (Docker Hub was not reachable). The runs covered both modes, the SMTP refusal, the backup
  skip, the 7-day expiry and the rollback when the copy is ahead of staging.
- **Not run**: the scripts on the servers, the throwaway container itself, and the workflow. The
  one-time setup in `deploy/hetzner/README.md` §9 (keys, environments, crontab) is manual.
