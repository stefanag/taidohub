#!/usr/bin/env bash
# Restore the database from a dump, and the uploaded files from the
# taidohub-<ts>.files.tar beside it (backup.sh writes the pair). Run as root.
# Stops the app meanwhile.
#
#   restore.sh /var/backups/taidohub/taidohub-<ts>.dump   a local dump
#   restore.sh --latest-offsite                             newest restic snapshot
#
# Replaces every object in the database and every uploaded file. Take a
# fresh backup first if unsure. A dump from before uploads were backed up has
# no files beside it: the files on the server are then left as they are.
set -euo pipefail

cd /opt/taidohub
set -a; source ./.env; set +a
dc() { docker compose --env-file .env --env-file .image.env "$@"; }

src="${1:?usage: restore.sh <dump-file> | --latest-offsite}"
if [[ "$src" == "--latest-offsite" ]]; then
  tmp="$(mktemp -d)"
  restic restore latest --tag db --host "$(hostname)" --target "$tmp"
  src="$(find "$tmp" -name 'taidohub-*.dump' | sort | tail -1)"
fi
[[ -f "$src" ]] || { echo "no such dump: $src" >&2; exit 1; }
files="${src%.dump}.files.tar"
[[ -f "$files" ]] || { echo "note: no $files; the uploaded files are left as they are" >&2; files=""; }

read -r -p "Restore $src into $SITE_DOMAIN? Type the domain to confirm: " answer
[[ "$answer" == "$SITE_DOMAIN" ]] || { echo "aborted"; exit 1; }

dc stop app web
dc exec -T db pg_restore -U taidohub -d taidohub --clean --if-exists --no-owner < "$src"
if [[ -n "$files" ]]; then
  dc run --rm --no-deps -T --entrypoint sh app \
    -c 'find /uploads -mindepth 1 -delete && tar -C /uploads -xf -' < "$files"
fi
dc up -d
echo "Restored $src${files:+ and $files}."
