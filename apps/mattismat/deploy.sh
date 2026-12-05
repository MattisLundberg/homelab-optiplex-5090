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
    echo "The mattismat service is disabled. If you moved to Docker, see docs/docker.md."; exit 1
  fi
fi

mkdir -p "$DEST"
if [ -f "$DEST/data/data.json" ]; then
  cp "$DEST/data/data.json" "$DEST/data/pre-deploy-$(date +%Y%m%d-%H%M%S).json"
fi
cp "$SRC/index.html" "$SRC/server.py" "$SRC/install.sh" "$DEST/"

if [ "$installed" = yes ]; then
  sudo systemctl restart mattismat
  sleep 1
  systemctl is-active mattismat && echo "MattisMat is updated and running."
else
  bash "$DEST/install.sh"
fi
