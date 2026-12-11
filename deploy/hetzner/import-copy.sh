#!/usr/bin/env bash
# Replace staging's database with a copy from export-copy.sh, read on stdin.
# The copy-production-to-staging workflow runs it over SSH with a key locked
# to this script in ~deploy/.ssh/authorized_keys:
#
#   restrict,command="/opt/taidohub/import-copy.sh" ssh-ed25519 AAAA… copy-import
#
# Steps: check the header, take a dump of the current database (for rollback
# only), save the feature flags, stop the app, load the copy into an emptied
# database, migrate with staging's image, put the flags back, start. Any
# failure restores the dump taken first. A raw copy is refused while
# staging can send e-mail (SMTP_HOST set).
#
#   import-copy.sh --expire   (deploy's crontab, daily) pseudonymises a raw
#                             copy in place once it is 7 days old.
#
# Afterwards nobody from production can sign in (passwords and sessions are
# never copied). Create a staging sysadmin with ./seed.sh <address>, using an
# address that is not an account in production.
set -Eeuo pipefail

cd "$(dirname "$0")"
set -a; source ./.env; set +a
dc() { docker compose --env-file .env --env-file .image.env "$@"; }
log() { echo "[import-copy] $*" >&2; }
fail() { log "$*"; exit 1; }
psql_db() { dc exec -T db psql -U taidohub -d taidohub -v ON_ERROR_STOP=1 -qAt "$@"; }

STATE=./.copy-state
RAW_DAYS=7

[[ "$SITE_DOMAIN" == "staging.taidohub.se" ]] || fail "refusing: copies are imported on staging only"

wait_healthy() {
  for _ in $(seq 1 40); do
    state="$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q app)" 2>/dev/null || true)"
    [[ "$state" == "healthy" ]] && return 0
    sleep 3
  done
  dc logs --tail 80 app >&2
  fail "the app did not become healthy"
}

# ---------------------------------------------------------------- --expire
if [[ "${1:-}" == "--expire" ]]; then
  [[ -f "$STATE" ]] || exit 0
  mode='' imported_at=0
  # shellcheck disable=SC1090
  source "$STATE"
  [[ "${mode:-}" == "raw" ]] || exit 0
  age_days=$(( ($(date +%s) - imported_at) / 86400 ))
  (( age_days >= RAW_DAYS )) || { log "raw copy is ${age_days} days old; kept until day ${RAW_DAYS}"; exit 0; }

  log "raw copy is ${age_days} days old: pseudonymising it in place"
  dc stop app web
  dc run --rm --no-deps -T \
    -e COPY_TARGET=staging-in-place -e COPY_MODE=pseudonymised -e COPY_SITE_DOMAIN="$SITE_DOMAIN" \
    -e COPY_DATABASE_URL="postgres://taidohub:${POSTGRES_PASSWORD}@db:5432/taidohub" \
    app node dist/src/infrastructure/database/copy/copy-clean.cli.js >&2
  # Rewrite the tables so the old values do not linger in dead row versions.
  psql_db -c 'VACUUM FULL' -c 'CHECKPOINT'
  printf 'mode=pseudonymised\nimported_at=%s\npseudonymised_at=%s\nsource=%q\n' \
    "$imported_at" "$(date +%s)" "${source:-}" > "$STATE"
  dc up -d
  wait_healthy
  log "done: the copy is pseudonymised"
  exit 0
fi

# ---------------------------------------------------------------- import
IFS= read -r header || fail "no copy on stdin"
read -r magic version mode source exported_at <<< "$header"
[[ "$magic" == "TAIDOHUB-COPY" && "$version" == "1" ]] || fail "stdin is not a copy from export-copy.sh"
[[ "$mode" == "pseudonymised" || "$mode" == "raw" ]] || fail "unknown mode: $mode"
if [[ "$mode" == "raw" && -n "${SMTP_HOST:-}" ]]; then
  fail "refusing a raw copy: SMTP_HOST is set, so staging could e-mail real members. Unset it in .env and restart first."
fi
log "importing a $mode copy of $source exported $exported_at"

# Rollback dumps of earlier imports that failed: kept three days, like backups.
find /var/backups/taidohub -name 'copy-before-*.dump' -mtime +3 -delete
before="/var/backups/taidohub/copy-before-$(date -u +%Y%m%dT%H%M%SZ).dump"
dc exec -T db pg_dump -U taidohub -d taidohub --format=custom --no-owner > "$before.partial"
mv "$before.partial" "$before"
flags="$(psql_db -c "SELECT code, CASE WHEN enabled THEN 't' ELSE 'f' END FROM feature_flag" -F ' ')"

empty_database() {
  # The copy brings its own tables, migration history and extensions.
  psql_db -c 'SET client_min_messages = warning' \
    -c 'DROP SCHEMA IF EXISTS drizzle CASCADE' -c 'DROP SCHEMA public CASCADE' -c 'CREATE SCHEMA public'
}
load() {
  empty_database
  dc exec -T db pg_restore -U taidohub -d taidohub --no-owner --no-privileges --exit-on-error
}
migrate() {
  dc run --rm --no-deps -T app node dist/src/infrastructure/database/migrate.js >&2
}
rollback() {
  trap - ERR
  log "import failed: restoring staging as it was before ($before)"
  load < "$before"
  migrate
  dc up -d
  wait_healthy
  log "rolled back; the copy was not imported"
  exit 1
}
trap rollback ERR

dc stop app web
load

# Staging's image must know every migration the copy has been through.
copied="$(psql_db -c 'SELECT count(*) FROM drizzle.__drizzle_migrations')"
known="$(dc run --rm --no-deps -T app node -p "require('./drizzle/meta/_journal.json').entries.length")"
if (( copied > known )); then
  log "the copy has $copied migrations, staging's image only $known: deploy staging first"
  false
fi
migrate

while read -r code enabled; do
  [[ -z "$code" ]] && continue
  [[ "$code" =~ ^[a-z0-9-]+$ && ( "$enabled" == "t" || "$enabled" == "f" ) ]] || continue
  psql_db -c "INSERT INTO feature_flag (code, enabled) VALUES ('$code', '$enabled')
              ON CONFLICT (code) DO UPDATE SET enabled = excluded.enabled, updated_by_id = NULL"
done <<< "$flags"

trap - ERR
printf 'mode=%s\nimported_at=%s\nsource=%q\n' "$mode" "$(date +%s)" "$source" > "$STATE"
rm -f "$before"
dc up -d
wait_healthy
log "done: staging runs a $mode copy of $source"
[[ "$mode" == "raw" ]] && log "the raw copy is pseudonymised in place after ${RAW_DAYS} days (crontab: import-copy.sh --expire)"
log "sign in: ./seed.sh <an address that is not a production account>"
