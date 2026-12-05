#!/usr/bin/env bash
# Installs MattisMat as a service. If Pantry Log is installed, copies its data and replaces its service.
set -euo pipefail
if [ "$(id -u)" -eq 0 ]; then echo "Run this as your normal user, without sudo."; exit 1; fi
DIR="$(cd "$(dirname "$0")" && pwd)"
OLD="$HOME/pantry-log"

if systemctl cat pantry-log.service >/dev/null 2>&1; then
  sudo systemctl disable --now pantry-log
fi
if [ -d "$OLD/data" ] && [ ! -e "$DIR/data" ]; then
  cp -a "$OLD/data" "$DIR/data"
  echo "Copied your data from $OLD/data"
fi

sudo tee /etc/systemd/system/mattismat.service >/dev/null <<UNIT
[Unit]
Description=MattisMat
After=network.target

[Service]
User=$USER
ExecStart=/usr/bin/python3 "$DIR/server.py"
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT
sudo rm -f /etc/systemd/system/pantry-log.service
sudo systemctl daemon-reload
sudo systemctl enable mattismat
sudo systemctl restart mattismat
sleep 1
systemctl is-active mattismat && echo "MattisMat is running."
