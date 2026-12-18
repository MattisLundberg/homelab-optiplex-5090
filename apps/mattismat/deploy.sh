#!/usr/bin/env bash
# Copies the app from this repository to ~/mattismat and restarts it. Your data stays in ~/mattismat/data.
set -euo pipefail
if [ "$(id -u)" -eq 0 ]; then echo "Run this as your normal user, without sudo."; exit 1; fi
SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/mattismat"

installed=no
if systemctl cat mattismat.service >/dev/null 2>&1; then
  installed=yes
  if ! systemctl is-enabled --quiet mattismat; then
    echo "The mattismat service is disabled. If you moved to Docker, see docs/operations.md."; exit 1
  fi
fi

mkdir -p "$DEST"
stamp="$(date +%Y%m%d-%H%M%S)"
for file in "$DEST"/data/data.json "$DEST"/data/users/*/data.json; do
  if [ -f "$file" ]; then cp "$file" "$(dirname "$file")/pre-deploy-$stamp.json"; fi
done
cp "$SRC/index.html" "$SRC/style.css" "$SRC/app.js" "$SRC/sw.js" "$SRC/manifest.webmanifest" "$SRC/icon.svg" "$SRC/icon-192.png" "$SRC/icon-512.png" "$SRC/apple-touch-icon.png" "$SRC/server.py" "$SRC/auth.py" "$SRC/manage_users.py" "$SRC/install.sh" "$DEST/"
mkdir -p "$DEST/splash" && cp "$SRC"/splash/*.png "$DEST/splash/"

if [ "$installed" = yes ]; then
  sudo systemctl restart mattismat
  sleep 1
  systemctl is-active mattismat && echo "MattisMat is updated and running."
else
  bash "$DEST/install.sh"
fi

if [ ! -f "$DEST/data/users.json" ]; then
  echo
  echo "No accounts yet. Create yours (keeping existing data) with:"
  echo "  python3 $DEST/manage_users.py add mattis --adopt-existing"
  echo "On a server without earlier data, leave out --adopt-existing."
fi
