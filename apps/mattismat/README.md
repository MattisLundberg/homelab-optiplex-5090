# MattisMat

A small self-hosted calorie and macro tracker, built mainly for the phone. *Mat* is Norwegian for food.

## Features

- Daily calorie goal and protein goal, with carbs and fat totals.
- Week and month views: green border at or under goal, red over. Goals are not stored per day, so past days are judged against the current goal.
- Log into Breakfast, Lunch, Dinner or Snacks on any day.
- Saved **ingredients**: values per 100 g or per serving, with an optional unit such as a slice.
- Saved **meals**: built from saved ingredients, typed-in lines, or both.
- One-off entries, copying from the day before, remove with undo.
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
| Food data | `~/mattismat/data/data.json` (never commit this) |
| Service | `mattismat.service` (systemd) |
| Address | shown by `tailscale serve status` |

## First-time setup from this repository

On the server:

```bash
git clone https://github.com/MattisLundberg/homelab-optiplex-5090.git ~/homelab-optiplex-5090
bash ~/homelab-optiplex-5090/apps/mattismat/deploy.sh
```

An existing `~/mattismat/data` folder is kept. On a brand new server, also publish it to your tailnet:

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
- Restore: in **Settings**, import **Back up everything** files or one of the server's backup files. For a server file, first extract its `data` object:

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
journalctl -u mattismat -n 50
curl -s http://127.0.0.1:8080/api/data | head -c 200
tailscale serve status
```

If the address stops answering after months, check whether the server's Tailscale key has expired in the admin console.

## Security

**The app has no login.** Anyone who can reach it can read and change all data. Keep it on Tailscale Serve and do not enable Funnel until the work in [docs/public-access-plan.md](docs/public-access-plan.md) is done.
