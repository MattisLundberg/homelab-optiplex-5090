# Running MattisMat

Everything about installing, updating and looking after the server. For what the app does, see the [README](../README.md); for exposing it publicly, see [security.md](security.md).

## Where things live

| What | Location |
|---|---|
| Source of truth for the code | this repository, `apps/mattismat/` |
| Food data | `~/mattismat/data/users/<name>/data.json` (never commit this) |
| Accounts, sessions, lockouts | `users.json`, `sessions.json`, `attempts.json` in `~/mattismat/data/` |
| Server | Docker container `mattismat`, built from `Dockerfile` and started by `compose.yaml`, on 127.0.0.1:8080 |
| Backups | `/mnt/storage/backups/mattismat/`, on the second drive; nightly by `backup.sh`, kept 30 days |
| Container settings | `.env` in this folder (not committed; copy `.env.example`) |
| Address | shown by `tailscale serve status` |

The data folder is plugged into the container, so deleting or rebuilding the container never touches your data. `~/mattismat/` may also hold the old systemd copy of the app (see [Going back to systemd](#going-back-to-systemd)); it is unused while the container runs.

## Installing Docker

Use Docker's own package source, not Ubuntu's `docker.io` or the snap. Follow [Install Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/); at the time of writing:

```bash
sudo apt update && sudo apt upgrade
sudo apt install ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources <<REPO
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
REPO

sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo docker run hello-world
sudo systemctl is-enabled docker     # should say: enabled
```

Docker keeps container logs forever by default. To cap them, put this in `/etc/docker/daemon.json` and run `sudo systemctl restart docker`:

```json
{
  "log-driver": "local",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
```

Commands here use `sudo docker`. Adding yourself to the `docker` group would skip `sudo`, but that group is effectively root access, so it is not done.

## First-time setup

On the server, after installing Docker:

```bash
git clone https://github.com/MattisLundberg/homelab-optiplex-5090.git ~/homelab-optiplex-5090
cd ~/homelab-optiplex-5090/apps/mattismat
cp .env.example .env
id                       # your uid and gid
nano .env                # uid, gid and the path of the data folder
mkdir -p ~/mattismat/data
sudo docker compose up -d --build
sudo docker compose ps   # STATUS should say Up
```

An existing data folder is kept. The uid and gid in `.env` must match the owner of the data folder (`ls -ln ~/mattismat/data`), because the container runs as that user. Then create accounts (below). On a brand new server, also publish it to your tailnet:

```bash
sudo tailscale serve --bg 8080
tailscale serve status
```

On iPhone, open the address in Safari and choose Share, then Add to Home Screen.

## Updating

Commit and push your change, then on the server:

```bash
cd ~/homelab-optiplex-5090
git pull
cd apps/mattismat
bash backup.sh                                   # safety copy of the data
sudo docker compose up -d --build
```

Reload the app on each device (an installed phone app picks up the update the next time it is opened with a connection). The backup goes to the second drive and old ones are removed automatically (see [Backups and restore](#backups-and-restore)).

## Rolling back

```bash
cd ~/homelab-optiplex-5090
git log --oneline
git revert <commit>      # then push, or just redeploy locally
cd apps/mattismat
sudo docker compose up -d --build
```

## Accounts

Run on the server, as your normal user. The server runs inside the container, so the commands go through it:

```bash
cd ~/homelab-optiplex-5090/apps/mattismat
sudo docker compose exec mattismat python3 manage_users.py add mattis --adopt-existing   # first account, keeps existing data
sudo docker compose exec mattismat python3 manage_users.py add kari                      # more accounts, starting empty
sudo docker compose exec mattismat python3 manage_users.py set-pin kari                  # also logs that user out everywhere
sudo docker compose exec mattismat python3 manage_users.py unlock kari
sudo docker compose exec mattismat python3 manage_users.py remove kari                   # their data folder is kept
sudo docker compose exec mattismat python3 manage_users.py list
sudo docker compose exec mattismat python3 manage_users.py usage                        # who actually uses the app
sudo docker compose exec mattismat python3 manage_users.py shared list                  # Shared meals, with ids
sudo docker compose exec mattismat python3 manage_users.py shared remove ID             # take one down
```

- `usage` shows for each account when something was last saved, on how many of the last 30 days something was saved, how many devices are logged in and the latest login among them. It uses file dates and sessions only and reads nothing from anyone's food data, weight or numbers. Opening the app to look without logging anything is not counted, and a login older than 90 days has expired and does not show.
- `shared list` and `shared remove` manage the Shared meals list (see [architecture.md](architecture.md#shared-meals)). Users can remove their own entries in the app.
- PINs are 4 to 8 digits. Obvious ones are rejected. Use 6 for anything public.
- Users change their own PIN under **Settings, Change PIN**, using the current one. This logs their other devices out. Wrong current PINs count toward the lockout.
- Give new users a temporary PIN and ask them to change it. A forgotten PIN is reset with `set-pin`.
- Wrong PINs lock the account for 15 minutes after 5 tries, 1 hour after 10, 24 hours after 15, and until `unlock` after 20. A successful login resets the count.
- After 30 wrong tries across all names within 15 minutes, all new logins pause. `unlock <name>` clears this too.
- A login lasts 90 days on that device. Locks do not affect devices already logged in.
- On iPhone, the home screen app asks for its own login, separate from Safari.
- Log out in Settings. This removes that account's cached data from the device.
- The server owner can read everyone's data. Tell the people you invite.

## Backups and restore

- `backup.sh` saves the whole data folder as `mattismat-YYYY-MM-DD-HHMM.tar.gz` in `/mnt/storage/backups/mattismat/` (the second drive, see [storage](../../../infrastructure/storage.md)) and deletes the ones older than 30 days. It refuses to run if the second drive is not mounted, and it only deletes old files after the new one is saved. Run it by hand before an update (it is part of [Updating](#updating)) or any time.
- Every night at 03:15 cron runs it. Set it up once, as your normal user:

```bash
mkdir -p /mnt/storage/backups/mattismat
chmod +x ~/homelab-optiplex-5090/apps/mattismat/backup.sh
crontab -e     # pick nano if asked, add this line at the end, save and exit
```

```
15 3 * * * /home/mattis/homelab-optiplex-5090/apps/mattismat/backup.sh
```

  Check that it works: `bash backup.sh` once, then `ls -lh /mnt/storage/backups/mattismat` and `journalctl -t mattismat-backup`. A `FAILED` line there means a night was missed.
- The server also keeps its own `backup-YYYY-MM-DD.json` (state before that day's first change) next to each user's data, not pruned.
- Both are on the same machine. From your laptop, copy them elsewhere now and then:
  `scp -r mattis@optiplex-5090:/mnt/storage/backups/mattismat ~/mattismat-backup`
- Server backups are per user, in `data/users/<name>/`. A full copy of `data/` includes PIN hashes and sessions, so keep it private.
- Restore a whole backup: stop the container (`sudo docker compose stop`), unpack it into a temporary folder (`mkdir /tmp/restore && tar -xzf <file> -C /tmp/restore`), copy it over the live data (`rsync -a --delete /tmp/restore/data/ ~/mattismat/data/`), and start it again.
- Restore one user's food data: log in as that user and, in **Settings**, import a **Back up everything** file or a server backup. For a server file, first extract its `data` object:

```bash
python3 -c 'import json,sys;print(json.dumps(json.load(open(sys.argv[1]))["data"]))' backup-YYYY-MM-DD.json > restore-backup.json
```

Importing a full backup replaces the current data.

## Troubleshooting

```bash
cd ~/homelab-optiplex-5090/apps/mattismat
sudo docker compose ps                                 # STATUS should say Up
journalctl -t mattismat -n 50
curl -si http://127.0.0.1:8080/api/data | head -n 1    # 401 means running
sudo docker compose exec mattismat python3 manage_users.py list
tailscale serve status
```

Common causes when something is wrong after a change to `.env`: a typo in `MATTISMAT_DATA` (the container starts with an empty folder and the app says "No accounts yet"), or a uid in `.env` that does not match the owner of the data folder (permission errors in the logs). To restart, stop or start the container: `sudo docker compose restart`, `stop`, `start`.

If the address stops answering after months, check whether the server's Tailscale key has expired in the admin console.

## Reading the logs

The server writes one line per event. The container sends its output to the system journal (`logging` in `compose.yaml`), so the lines survive updates and restarts. PINs are never logged, and ordinary page loads are not logged.

```bash
journalctl -t mattismat -n 100                 # latest events
journalctl -t mattismat --since today
journalctl -t mattismat --since yesterday | grep -E "Login ok|Logout|PIN changed"
journalctl -t mattismat | grep "Failed"        # wrong PINs and locked accounts
journalctl -t mattismat -f                     # follow live; Ctrl+C to stop
```

| Line | Meaning |
|---|---|
| `Login ok 'name'` | someone logged in |
| `Failed login (401) for 'name'` | wrong PIN |
| `Failed login (429) for 'name'` | refused because the account or all logins are locked |
| `Failed PIN change (403) for 'name'` | wrong current PIN when changing it |
| `Logout 'name'`, `PIN changed 'name'` | as written |

Each line has a time. The log does not record IP addresses: Funnel passes requests to the server from the machine itself, so the server cannot see who is visiting. To see when someone last used the app, look for their last `Login ok`; a device that stays logged in does not produce one.

If the journal keeps nothing after a reboot, run `sudo mkdir -p /var/log/journal && sudo systemctl restart systemd-journald`. Use `journalctl --disk-usage` to check its size.

## Moving from systemd

MattisMat first ran as a systemd service (`mattismat.service`, installed by `deploy.sh` and `install.sh`). It moved to Docker in December 2026 with the same data folder and the same port, so the address, the accounts and the installed phone apps did not change. The steps, for reference or for repeating on another server:

```bash
cd ~/homelab-optiplex-5090/apps/mattismat
bash backup.sh                                          # safety copy
sudo docker compose build                               # the old service keeps running
sudo systemctl disable --now mattismat                  # stop it and keep it off at boot
sudo docker compose up -d
sudo docker compose ps
curl -si http://127.0.0.1:8080/api/data | head -n 1     # 401 means running
```

Never run the service and the container at the same time. Port 8080 allows only one of them, and `deploy.sh` refuses to run while the service is disabled.

## Going back to systemd

Both setups use the same data folder, so nothing is lost:

```bash
cd ~/homelab-optiplex-5090/apps/mattismat
sudo docker compose down
sudo systemctl enable --now mattismat
bash deploy.sh      # the service runs the copy in ~/mattismat/, which is out of date after months in Docker
```

`deploy.sh` and `install.sh` are the systemd way of updating and installing and are kept for this. With the service, the commands in the sections above change: update with `bash apps/mattismat/deploy.sh` (it keeps `pre-deploy-*.json` copies of the data), accounts with `python3 ~/mattismat/manage_users.py`, and logs with `journalctl -u mattismat`.
