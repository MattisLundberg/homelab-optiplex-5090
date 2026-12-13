#!/usr/bin/env bash
# Backs up ~/mattismat/data to the second drive and deletes backups older than 30 days.
# Run by hand before an update, and every night by cron (see docs/operations.md).
set -euo pipefail
STORAGE=/mnt/storage
DEST="$STORAGE/backups/mattismat"
SRC="${MATTISMAT_DATA:-$HOME/mattismat/data}"
KEEP_DAYS=30

trap 'logger -t mattismat-backup "FAILED"; echo "Backup failed." >&2' ERR
# Never write into the empty mount point on the main drive when the second drive is missing.
mountpoint -q "$STORAGE" || { echo "$STORAGE is not mounted." >&2; logger -t mattismat-backup "FAILED: $STORAGE not mounted"; exit 1; }
[ -d "$SRC" ] || { echo "No data folder at $SRC" >&2; exit 1; }

umask 077   # the data holds PIN hashes and everyone's food log
mkdir -p "$DEST"
file="$DEST/mattismat-$(date +%F-%H%M).tar.gz"
tar -czf "$file.part" -C "$(dirname "$SRC")" "$(basename "$SRC")"
mv "$file.part" "$file"
# Only after a successful backup, remove old ones (a failure above keeps everything).
find "$DEST" -name 'mattismat-*.tar.gz' -mtime +"$KEEP_DAYS" -delete

logger -t mattismat-backup "OK $(basename "$file") ($(du -h "$file" | cut -f1)), $(ls "$DEST" | wc -l) kept"
echo "Backup saved: $file"
