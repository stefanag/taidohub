#!/usr/bin/env bash
# Dump the Taidohub database and the uploaded files, and send them offsite
# with restic.
# The systemd timer runs it as root (offsite needs root's restic key);
# deploy.sh runs it as the deploy user with --local-only.
#
#   backup.sh               dump + restic backup + retention
#   backup.sh --local-only  dump only (before a deploy)
set -euo pipefail

cd /opt/taidohub
set -a; source ./.env; set +a

# A raw production copy on staging (import-copy.sh) is never backed up: the
# dumps and restic snapshots would outlive the copy's seven days.
if [[ -f .copy-state ]] && grep -qx 'mode=raw' .copy-state; then
  echo "skipping: this database holds a raw production copy"
  exit 0
fi

dir=/var/backups/taidohub
mkdir -p "$dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$dir/taidohub-$stamp.dump"
docker compose --env-file .env --env-file .image.env exec -T db \
  pg_dump -U taidohub -d taidohub --format=custom --no-owner > "$file.partial"
mv "$file.partial" "$file"
echo "dump: $file ($(du -h "$file" | cut -f1))"

# The uploaded files (the compose volume `uploads`), beside the dump with the
# same timestamp: restore.sh restores the pair. Read through a throwaway app
# container, which mounts the volume whether or not the app is running.
# Skipped until the volume exists (the first deploy with uploads creates it
# from the new image, so the old one must not create it first).
files=""
if docker volume inspect taidohub_uploads >/dev/null 2>&1; then
  files="$dir/taidohub-$stamp.files.tar"
  docker compose --env-file .env --env-file .image.env run --rm --no-deps -T --entrypoint tar \
    app -C /uploads -cf - . > "$files.partial"
  mv "$files.partial" "$files"
  echo "files: $files ($(du -h "$files" | cut -f1))"
fi

# Keep three days of dumps on the server.
find "$dir" \( -name 'taidohub-*.dump' -o -name 'taidohub-*.files.tar' \) -mtime +3 -delete

[[ "${1:-}" == "--local-only" ]] && exit 0

restic backup --tag db --host "$(hostname)" "$file" ${files:+"$files"}
restic forget --tag db --host "$(hostname)" \
  --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune
