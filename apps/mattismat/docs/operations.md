# Running MattisMat

Everything about installing, updating and looking after the server. For what the app does, see the [README](../README.md); for exposing it publicly, see [security.md](security.md).

## Where things live

| What | Location |
|---|---|
| Source of truth for the code | this repository, `apps/mattismat/` |
| Running copy on the server | `~/mattismat/` |
| Food data | `~/mattismat/data/users/<name>/data.json` (never commit this) |
| Accounts, sessions, lockouts | `users.json`, `sessions.json`, `attempts.json` in `~/mattismat/data/` |
| Service | `mattismat.service` (systemd) |
| Address | shown by `tailscale serve status` |

## First-time setup

On the server:

```bash
git clone https://github.com/MattisLundberg/homelab-optiplex-5090.git ~/homelab-optiplex-5090
bash ~/homelab-optiplex-5090/apps/mattismat/deploy.sh
```

An existing `~/mattismat/data` folder is kept. Then create accounts (below). On a brand new server, also publish it to your tailnet:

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
bash apps/mattismat/deploy.sh
```

Reload the app on each device (an installed phone app picks up the update the next time it is opened with a connection). This is for the systemd setup; for Docker see [Docker](#docker-not-yet-tested).

## Rolling back

```bash
cd ~/homelab-optiplex-5090
git log --oneline
git revert <commit>      # then push, or just redeploy locally
bash apps/mattismat/deploy.sh
```

## Accounts

Run on the server, as your normal user:

```bash
cd ~/mattismat
python3 manage_users.py add mattis --adopt-existing   # first account, keeps existing data
python3 manage_users.py add kari                      # more accounts, starting empty
python3 manage_users.py set-pin kari                  # also logs that user out everywhere
python3 manage_users.py unlock kari
python3 manage_users.py remove kari                   # their data folder is kept
python3 manage_users.py list
```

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

- The server keeps `backup-YYYY-MM-DD.json` (state before that day's first change) and `deploy.sh` keeps `pre-deploy-*.json`. Neither is pruned.
- Both are on the same disk. From your laptop, copy them elsewhere now and then:
  `scp -r mattis@optiplex-5090:mattismat/data ~/mattismat-backup`
- Server backups are per user, in `data/users/<name>/`. A full copy of `data/` includes PIN hashes and sessions, so keep it private.
- Restore: log in as that user and, in **Settings**, import a **Back up everything** file or a server backup. For a server file, first extract its `data` object:

```bash
python3 -c 'import json,sys;print(json.dumps(json.load(open(sys.argv[1]))["data"]))' backup-YYYY-MM-DD.json > restore-backup.json
```

Importing a full backup replaces the current data.

## Troubleshooting

```bash
systemctl status mattismat
journalctl -u mattismat -n 50
curl -si http://127.0.0.1:8080/api/data | head -n 1   # 401 means running
python3 ~/mattismat/manage_users.py list
tailscale serve status
```

If the address stops answering after months, check whether the server's Tailscale key has expired in the admin console.

## Reading the logs

The server writes one line per event to the system journal. PINs are never logged, and ordinary page loads are not logged.

```bash
journalctl -u mattismat -n 100                 # latest events
journalctl -u mattismat --since today
journalctl -u mattismat --since yesterday | grep -E "Login ok|Logout|PIN changed"
journalctl -u mattismat | grep "Failed"        # wrong PINs and locked accounts
journalctl -u mattismat -f                     # follow live; Ctrl+C to stop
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

## Docker (not yet tested)

The `Dockerfile`, `compose.yaml` and `.env.example` in this folder are ready, but **the image has not been built or run yet**. The systemd setup above is the one in use.

### 1. Install Docker

Follow [Install Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) (26.04 LTS is supported). At the time of writing:

```bash
sudo apt update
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
```

### 2. Configure

```bash
cd ~/homelab-optiplex-5090
git pull
cd apps/mattismat
cp .env.example .env
id            # put your uid and gid in .env
nano .env     # check MATTISMAT_DATA points at your data folder
ls ~/mattismat/data
```

On a server with no data yet, create the folder first with `mkdir -p ~/mattismat/data`.

### 3. Switch over

```bash
cp -a ~/mattismat/data ~/mattismat-data-before-docker
sudo docker compose build
sudo systemctl disable --now mattismat
sudo docker compose up -d
sudo docker compose ps
curl -si http://127.0.0.1:8080/api/data | head -n 1   # 401 means running
```

Tailscale Serve already points at port 8080, so the address stays the same.

### Day to day

```bash
cd ~/homelab-optiplex-5090/apps/mattismat
sudo docker compose exec mattismat python3 manage_users.py list      # accounts
sudo docker compose logs --tail 100 mattismat                        # logs
cd ~/homelab-optiplex-5090 && git pull
cd apps/mattismat && sudo docker compose up -d --build               # update
```

### Going back to systemd

```bash
sudo docker compose down
sudo systemctl enable --now mattismat
```

Both setups use the same data folder. Never run both at once.
