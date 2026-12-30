# MattisMat cheatsheet

The commands you use most, on the server as your normal user. Details and explanations are in [operations.md](operations.md).

```bash
cd ~/homelab-optiplex-5090/apps/mattismat
```

## Update the app

After you have pushed a change from your computer ([Updating](operations.md#updating)):

```bash
cd ~/homelab-optiplex-5090 && git pull
cd apps/mattismat
bash backup.sh
sudo docker compose up -d --build
```

## Is it running?

```bash
sudo docker compose ps                                 # STATUS should say Up
journalctl -t mattismat -n 50                          # latest events
curl -si http://127.0.0.1:8080/api/data | head -n 1    # 401 means running
sudo docker compose restart                            # also: stop, start
```

More in [Troubleshooting](operations.md#troubleshooting) and [Reading the logs](operations.md#reading-the-logs).

## Accounts

Put `sudo docker compose exec mattismat python3 manage_users.py` in front of each (see [Accounts](operations.md#accounts)):

| Command | Does |
|---|---|
| `add NAME` | new account, asks for a PIN |
| `set-pin NAME` | new PIN, logs them out everywhere |
| `unlock NAME` | clears a lockout after wrong PINs |
| `remove NAME` | removes the login, keeps their data folder |
| `list` | accounts and failed logins |
| `usage` | who actually uses the app, without reading food data |
| `shared list` | Shared meals with their ids |
| `shared remove ID` | take a Shared meal down |

## Backups

- Nightly at 03:15 to `/mnt/storage/backups/mattismat/`, kept 30 days. Run one now with `bash backup.sh`.
- Check the latest: `ls -lh /mnt/storage/backups/mattismat` and `journalctl -t mattismat-backup`.
- Restore steps: [Backups and restore](operations.md#backups-and-restore).

## Roll back a bad update

```bash
cd ~/homelab-optiplex-5090
git revert <commit>    # find it with git log --oneline, then push
cd apps/mattismat
sudo docker compose up -d --build
```

## Good to know

- The data lives in `~/mattismat/data`, outside the repo and the container, so rebuilding never touches it.
- The repo is public: never commit data, PINs, `.env` or the tailnet name.
- Update the app version and the changelog with every change ([notes for changes](../CLAUDE.md)).
- Run `python3 tests/test_app.py` before pushing. It tests in Chromium only, so check iPhone and Samsung on the devices.
- After an update, reload the app. An installed phone app updates the next time it opens with a connection.
- Shared meals are copies, and the list is not kept offline.
- Updating the server itself: `sudo apt update && sudo apt upgrade -y` (`up` if you added that alias).
- Tailscale: `tailscale serve status` shows what is published and where.
- Minecraft commands have their own page: [mattisminecraft](../../mattisminecraft/README.md).
