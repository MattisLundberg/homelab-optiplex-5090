#!/usr/bin/env bash
# Installs MattisMat as a systemd service.
set -euo pipefail
if [ "$(id -u)" -eq 0 ]; then echo "Run this as your normal user, without sudo."; exit 1; fi
DIR="$(cd "$(dirname "$0")" && pwd)"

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
sudo systemctl daemon-reload
sudo systemctl enable mattismat
sudo systemctl restart mattismat
sleep 1
systemctl is-active mattismat && echo "MattisMat is running."
