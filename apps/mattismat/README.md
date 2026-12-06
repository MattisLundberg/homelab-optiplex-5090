# MattisMat

A small self-hosted calorie and macro tracker, built mainly for the phone. *Mat* is Norwegian for food.

## Features

- Daily calorie goal and protein goal, with carbs and fat totals.
- Week and month views: green border at or under goal, red over. Goals are not stored per day, so past days are judged against the current goal.
- Log into Breakfast, Lunch, Dinner or Snacks on any day.
- **Favourites**: star a meal or ingredient to list it first when adding food.
- Tap a logged entry to change its amount or, for a saved meal, its number of servings. Any entry can be saved as an ingredient or a meal.
- Saved **ingredients**: values per 100 g, per 100 ml (drinks) or per serving, with an optional unit such as a slice or a can.
- Saved **meals**: built from saved ingredients, typed-in lines, or both.
- One-off entries, either as totals or from per-100 g or per-100 ml values plus the amount eaten (the amount can be a sum such as `350/2`). Saved meals can be logged with a number of servings. Copy from the day before, remove with undo.
- Accounts with a name and PIN; each user has separate data.
- Sync between devices through your own server.
- CSV import and export in the Simple Calories layout, plus full JSON backup.
- Light and dark theme, wider layout on computers.

## Using it

| Tab | Purpose |
|---|---|
| Today | View a day and log food. This is the only tab that adds entries. |
| Meals | Create, edit and delete saved meals. |
| Ingredients | Create, edit and delete saved ingredients, or turn one into a meal. |
| Settings | Goals, export, backup and import. |

When the meal section is not chosen by you, it follows the device clock: Breakfast before 11:00, Lunch before 15:00, Dinner before 21:00, then Snacks.

## Where things live

| What | Location |
|---|---|
| Source of truth for the code | this folder, `apps/mattismat/` |
| Running copy on the server | `~/mattismat/` |
| Food data | `~/mattismat/data/users/<name>/data.json` (never commit this) |
| Accounts, sessions, lockouts | `users.json`, `sessions.json`, `attempts.json` in `~/mattismat/data/` |
| Service | `mattismat.service` (systemd) |
| Address | shown by `tailscale serve status` |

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
- The journal records logins, failed attempts and PIN changes, but not IP addresses. See [docs/public-access.md](docs/public-access.md).
- Log out in Settings. This removes that account's cached data from the device.
- The server owner can read everyone's data. Tell the people you invite.

## Access from outside the tailnet

See [docs/public-access.md](docs/public-access.md).

## First-time setup from this repository

On the server:

```bash
git clone https://github.com/MattisLundberg/homelab-optiplex-5090.git ~/homelab-optiplex-5090
bash ~/homelab-optiplex-5090/apps/mattismat/deploy.sh
```

An existing `~/mattismat/data` folder is kept. Then create accounts (above). On a brand new server, also publish it to your tailnet:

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

Reload the app on each device. This is for the systemd setup. For Docker, see [docs/docker.md](docs/docker.md).

## Rolling back

```bash
cd ~/homelab-optiplex-5090
git log --oneline
git revert <commit>      # then push, or just redeploy locally
bash apps/mattismat/deploy.sh
```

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

## Simple Calories compatibility

Export: **Settings, Export for Simple Calories**. Import: **Settings, Import a CSV or backup file**.

- Columns: `type,id,date,title,calories,protein,carbohydrates,fat,weight,settingKey,settingValue`
- Dates are UTC; macros use decimal commas.
- Importing adds new entries, skips known ones and sets the daily goal from the file.
- Weight records are not imported or exported. Saved meals and ingredients are not exported.
- Settings other than the daily goal are exported as fixed values.
- Deletions and edits do not carry over between the apps.
- Importing a MattisMat export **into Simple Calories has not been tested**. Back up Simple Calories first.

## Troubleshooting

```bash
systemctl status mattismat
journalctl -u mattismat -n 50          # see docs/public-access.md for what the lines mean
curl -si http://127.0.0.1:8080/api/data | head -n 1   # 401 means running
python3 ~/mattismat/manage_users.py list
tailscale serve status
```

If the address stops answering after months, check whether the server's Tailscale key has expired in the admin console.

## Security

PIN login with lockouts is meant for a handful of known people. It is not hardened like a commercial service. Details and limits are in [docs/public-access.md](docs/public-access.md).
