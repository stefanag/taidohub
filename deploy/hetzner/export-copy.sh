#!/usr/bin/env bash
# Write a cleaned copy of the production database, and its uploaded files,
# to stdout, for import-copy.sh on staging. The copy-production-to-staging workflow runs it
# over SSH with keys locked to one mode each in ~deploy/.ssh/authorized_keys:
#
#   restrict,command="/opt/taidohub/export-copy.sh pseudonymised" ssh-ed25519 AAAA… copy-pseudonymised
#   restrict,command="/opt/taidohub/export-copy.sh raw" ssh-ed25519 AAAA… copy-raw
#
# The production database is only read. The copy lives in a throwaway
# Postgres container whose data is in memory (tmpfs), is cleaned there by
# the production app image (copy-clean.cli.js, see copy-policy.ts), streamed
# out and removed with the container. Nothing is written to disk.
#
# Uploaded files: a pseudonymised copy carries the public ones only (belt
# pictures, public anyway); a raw copy carries the private ones too. They
# are packed in the same in-memory container before streaming.
#
# stdout: one header line,
#   "TAIDOHUB-COPY 2 <mode> <source domain> <UTC time> <dump bytes> <files bytes>",
# then a pg_dump in custom format of <dump bytes>, then a tar of the files of
# <files bytes> (public/ and, raw only, private/). Everything else goes to
# stderr.
set -Eeuo pipefail

mode="${1:?usage: export-copy.sh pseudonymised|raw}"
[[ "$mode" == "pseudonymised" || "$mode" == "raw" ]] || { echo "unknown mode: $mode" >&2; exit 1; }

cd "$(dirname "$0")"
set -a; source ./.env; set +a
dc() { docker compose --env-file .env --env-file .image.env "$@"; }
log() { echo "[export-copy] $*" >&2; }

[[ "$SITE_DOMAIN" == "www.taidohub.se" ]] || { log "refusing: copies are exported from production only"; exit 1; }

name="taidohub-copy-$$"
password="$(openssl rand -hex 16)"
network="$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{end}}' "$(dc ps -q db)")"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

log "throwaway database $name on $network ($mode)"
docker run -d --rm --name "$name" --network "$network" --tmpfs /var/lib/postgresql \
  -e POSTGRES_USER=copy -e POSTGRES_PASSWORD="$password" -e POSTGRES_DB=taidohub_copy \
  postgres:18-alpine >/dev/null
# Over TCP: the image's first, initialising server listens on the socket only.
for _ in $(seq 1 60); do
  docker exec "$name" pg_isready -q -h 127.0.0.1 -U copy -d taidohub_copy && break
  sleep 1
done
docker exec "$name" pg_isready -q -h 127.0.0.1 -U copy -d taidohub_copy

log "copying production into it"
dc exec -T db pg_dump -U taidohub -d taidohub --format=custom --no-owner --no-privileges \
  | docker exec -i "$name" pg_restore -U copy -d taidohub_copy --no-owner --no-privileges --exit-on-error

log "cleaning"
dc run --rm --no-deps -T \
  -e COPY_TARGET=export -e COPY_MODE="$mode" \
  -e COPY_DATABASE_URL="postgres://copy:${password}@${name}:5432/taidohub_copy" \
  app node dist/src/infrastructure/database/copy/copy-clean.cli.js >&2

log "packing the copy and the files"
mem=/var/lib/postgresql
docker exec "$name" sh -c "pg_dump -U copy -d taidohub_copy --format=custom --no-owner --no-privileges > $mem/copy.dump"
folders=(public)
[[ "$mode" == "raw" ]] && folders=(public private)
dc run --rm --no-deps -T --entrypoint tar app -C /uploads -cf - "${folders[@]}" \
  | docker exec -i "$name" sh -c "cat > $mem/files.tar"
dump_bytes="$(docker exec "$name" sh -c "wc -c < $mem/copy.dump")"
files_bytes="$(docker exec "$name" sh -c "wc -c < $mem/files.tar")"

log "streaming the copy"
printf 'TAIDOHUB-COPY 2 %s %s %s %s %s\n' "$mode" "$SITE_DOMAIN" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  "$dump_bytes" "$files_bytes"
docker exec "$name" cat "$mem/copy.dump"
docker exec "$name" cat "$mem/files.tar"
log "done"
